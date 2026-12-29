"""Server-issued, revocable consent receipts for extension playback."""
import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Guide
from .permissions import accessible_guides
from .authorization import assigned_training


class PlaybackConsent(models.Model):
    guide = models.ForeignKey(Guide, on_delete=models.CASCADE, related_name="playback_consents")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="playback_consents")
    token_hash = models.CharField(max_length=64, unique=True)
    origins = models.JSONField(default=list)
    text_version = models.PositiveSmallIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


def _token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _origin_from_url(value):
    from urllib.parse import urlsplit
    if not isinstance(value, str):
        raise ValueError("invalid URL")
    parsed = urlsplit(value)
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("invalid port") from exc
    host = (parsed.hostname or "").lower()
    if not host or parsed.username or parsed.password or parsed.scheme not in ("https", "http"):
        raise ValueError("invalid origin")
    local = host in {"localhost", "127.0.0.1", "::1"} and parsed.scheme == "http"
    if parsed.scheme != "https" and not local:
        raise ValueError("HTTPS required")
    if ":" in host:
        host = f"[{host}]"
    default_port = (parsed.scheme == "https" and port == 443) or (parsed.scheme == "http" and port == 80)
    return f"{parsed.scheme}://{host}{(':' + str(port)) if port and not default_port else ''}"


def _normalize_origins(raw):
    if not isinstance(raw, list) or not raw or len(raw) > 64:
        raise serializers.ValidationError({"origins": "Informe uma lista válida de domínios."})
    result = set()
    for value in raw:
        if not isinstance(value, str):
            raise serializers.ValidationError({"origins": "Domínio inválido."})
        try:
            parsed_origin = _origin_from_url(value)
            from urllib.parse import urlsplit
            parsed = urlsplit(value)
        except ValueError:
            raise serializers.ValidationError({"origins": "Domínio inválido."})
        if parsed.path not in ("", "/") or parsed.query or parsed.fragment:
            raise serializers.ValidationError({"origins": "Informe somente a origem, sem caminho."})
        result.add(parsed_origin)
    return sorted(result)


class PlaybackConsentCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, guide_id):
        guide = accessible_guides(request.user).filter(pk=guide_id, trashed_at__isnull=True).first()
        if guide is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        from .authorization import is_test_authorized
        if not is_test_authorized(guide):
            return Response(status=status.HTTP_403_FORBIDDEN)
        if guide.owner_id != request.user.id and assigned_training(guide, request.user) is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        origins = _normalize_origins(request.data.get("origins"))
        from .models import Step
        expected = set()
        step_urls = list(Step.objects.filter(guide=guide).order_by("order", "id").values_list("url", flat=True))
        if not step_urls or any(not url for url in step_urls):
            raise serializers.ValidationError({"origins": "Todos os passos precisam ter uma origem HTTPS válida."})
        for step_url in step_urls:
            try:
                expected.add(_origin_from_url(step_url or ""))
            except ValueError:
                return Response({"detail": "Um passo contém uma origem inválida."}, status=status.HTTP_400_BAD_REQUEST)
        if set(origins) != expected:
            raise serializers.ValidationError({"origins": "As origens precisam corresponder exatamente aos passos atuais do guia."})
        token = secrets.token_urlsafe(32)
        record = PlaybackConsent.objects.create(
            guide=guide, user=request.user, token_hash=_token_hash(token), origins=origins,
            expires_at=timezone.now() + timedelta(hours=2),
        )
        return Response({"id": record.pk, "token": token, "origins": record.origins, "expires_at": record.expires_at}, status=status.HTTP_201_CREATED)


class PlaybackConsentValidateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        token = request.data.get("token")
        if not isinstance(token, str) or not token:
            return Response({"valid": False}, status=status.HTTP_404_NOT_FOUND)
        record = PlaybackConsent.objects.filter(token_hash=_token_hash(token), user=request.user).first()
        if record is None or record.revoked_at or record.expires_at <= timezone.now():
            return Response({"valid": False}, status=status.HTTP_404_NOT_FOUND)
        from .authorization import is_test_authorized
        if not is_test_authorized(record.guide):
            return Response({"valid": False}, status=status.HTTP_403_FORBIDDEN)
        if record.guide.owner_id != request.user.id and assigned_training(record.guide, request.user) is None:
            return Response({"valid": False}, status=status.HTTP_403_FORBIDDEN)
        from .models import Step
        step_urls = list(Step.objects.filter(guide=record.guide).order_by("order", "id").values_list("url", flat=True))
        try:
            current_origins = sorted({_origin_from_url(url or "") for url in step_urls})
        except ValueError:
            current_origins = []
        if not current_origins or current_origins != sorted(record.origins):
            return Response({"valid": False}, status=status.HTTP_403_FORBIDDEN)
        return Response({"valid": True, "origins": record.origins, "guide_id": record.guide_id})


class PlaybackConsentTokenRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        token = request.data.get("token")
        if not isinstance(token, str) or not token:
            return Response(status=status.HTTP_404_NOT_FOUND)
        record = PlaybackConsent.objects.filter(token_hash=_token_hash(token), user=request.user, revoked_at__isnull=True).first()
        if record is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        record.revoked_at = timezone.now()
        record.save(update_fields=["revoked_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlaybackConsentOriginRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        origin = request.data.get("origin")
        if not isinstance(origin, str):
            raise serializers.ValidationError({"origin": "Informe a origem a revogar."})
        normalized = _normalize_origins([origin])
        now = timezone.now()
        records = PlaybackConsent.objects.filter(user=request.user, revoked_at__isnull=True)
        count = 0
        for record in records.iterator():
            if normalized[0] in record.origins:
                record.revoked_at = now
                record.save(update_fields=["revoked_at"])
                count += 1
        return Response({"revoked": count}, status=status.HTTP_200_OK)


class PlaybackConsentRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, consent_id):
        record = PlaybackConsent.objects.filter(pk=consent_id, user=request.user, revoked_at__isnull=True).first()
        if record is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        record.revoked_at = timezone.now()
        record.save(update_fields=["revoked_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlaybackConsentListRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        records = PlaybackConsent.objects.filter(user=request.user).select_related("guide")
        return Response([{
            "id": row.pk, "guide_id": row.guide_id, "guide_title": row.guide.title,
            "origins": row.origins, "created_at": row.created_at, "expires_at": row.expires_at,
            "revoked_at": row.revoked_at,
        } for row in records])

    def delete(self, request):
        now = timezone.now()
        PlaybackConsent.objects.filter(user=request.user, revoked_at__isnull=True).update(revoked_at=now)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def post(self, request):
        consent_id = request.data.get("id")
        record = PlaybackConsent.objects.filter(pk=consent_id, user=request.user, revoked_at__isnull=True).first()
        if record is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        record.revoked_at = timezone.now()
        record.save(update_fields=["revoked_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)
