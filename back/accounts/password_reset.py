"""Redefinição de senha por e-mail: token aleatório de uso único (armazenado como hash), prazo e envio via Resend.

O envio usa a API HTTP da Resend quando RESEND_API_KEY está definida; caso contrário usa o
backend de e-mail do Django (SMTP em produção, console no desenvolvimento local). Nenhuma chave
real fica no repositório: tudo é lido do ambiente.
"""
import hashlib
import logging
import re
import secrets
import time
from datetime import timedelta

import requests
from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import Throttled
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import PasswordResetToken, UserSettings

logger = logging.getLogger('octor.email')

# Resposta idêntica para e-mail existente, inexistente ou conta só com Google.
RESET_REQUESTED_MESSAGE = (
    'Se existir uma conta com este e-mail, o link de recuperação chegará em alguns minutos. '
    'Confira também a caixa de spam.'
)
INVALID_TOKEN_MESSAGE = 'Este link expirou ou já foi usado. Peça um novo link.'
THROTTLED_MESSAGE = 'Você pediu vários links seguidos. Aguarde alguns minutos e tente novamente.'
RESET_SUCCESS_MESSAGE = 'Senha alterada. Entre com sua nova senha.'
NO_STORE_HEADERS = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Pragma': 'no-cache'}


def hash_token(raw):
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()


def parse_rate(value):
    """Converte '3/15m' em (limite, janela_em_segundos)."""
    match = re.fullmatch(r'\s*(\d+)\s*/\s*(\d+)\s*([smhd])\s*', value or '')
    if not match:
        return 3, 15 * 60
    limit, amount, unit = int(match.group(1)), int(match.group(2)), match.group(3)
    factor = {'s': 1, 'm': 60, 'h': 3600, 'd': 86400}[unit]
    return max(1, limit), max(1, amount * factor)


def email_throttled(email):
    """Limite por e-mail sem gravar o endereço em claro na chave de cache."""
    limit, window = parse_rate(getattr(settings, 'PASSWORD_RESET_EMAIL_THROTTLE', '3/15m'))
    key = 'octor:pwreset:' + hashlib.sha256(email.strip().lower().encode('utf-8')).hexdigest()
    now = time.time()
    history = [stamp for stamp in (cache.get(key) or []) if now - stamp < window]
    if len(history) >= limit:
        cache.set(key, history, window)
        return True
    history.append(now)
    cache.set(key, history, window)
    return False


def issue_reset_token(user):
    """Invalida tokens anteriores e emite um novo token aleatório (32 bytes)."""
    raw = secrets.token_urlsafe(32)
    now = timezone.now()
    with transaction.atomic():
        PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=now)
        PasswordResetToken.objects.create(
            user=user,
            token_hash=hash_token(raw),
            expires_at=now + timedelta(minutes=settings.PASSWORD_RESET_TTL_MINUTES),
        )
    return raw


def _first_name(user):
    return (user.first_name or '').strip() or 'Olá'


def _html_escape(value):
    return (value.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            .replace('"', '&quot;').replace("'", '&#39;'))


def build_reset_email(user, raw_token):
    minutes = settings.PASSWORD_RESET_TTL_MINUTES
    link = f'{settings.PUBLIC_APP_URL}/redefinir-senha?token={raw_token}'
    greeting = f'Olá, {_first_name(user)}.' if (user.first_name or '').strip() else 'Olá.'
    subject = 'Redefina sua senha do OCTOR'
    text = (
        f'{greeting}\n\n'
        'Recebemos um pedido para criar uma nova senha da sua conta OCTOR.\n\n'
        f'Crie nova senha: {link}\n\n'
        f'O link vale por {minutes} minutos e só pode ser usado uma vez.\n'
        'Se não foi você, ignore este e-mail: sua senha continua a mesma.\n'
    )
    safe_link = _html_escape(link)
    html = (
        '<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#14181f;line-height:1.6">'
        f'<p>{_html_escape(greeting)}</p>'
        '<p>Recebemos um pedido para criar uma nova senha da sua conta OCTOR.</p>'
        f'<p><a href="{safe_link}" style="display:inline-block;padding:12px 20px;background:#0b5cab;color:#fff;'
        'border-radius:8px;text-decoration:none;font-weight:bold">Criar nova senha</a></p>'
        f'<p>Se o botão não funcionar, copie e cole este endereço no navegador:<br>{safe_link}</p>'
        f'<p>O link vale por {minutes} minutos e só pode ser usado uma vez.</p>'
        '<p>Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>'
        '</div>'
    )
    return subject, text, html, link


def build_google_only_email(user):
    login_url = f'{settings.PUBLIC_APP_URL}/login'
    subject = 'Como entrar na sua conta OCTOR'
    text = (
        'Olá.\n\n'
        'Sua conta OCTOR usa o login pelo Google. Não é possível definir uma senha local por este fluxo.\n'
        f'Entre pelo Google: {login_url}\n\n'
        'Se não foi você, ignore este e-mail.\n'
    )
    html = (
        '<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#14181f;line-height:1.6">'
        '<p>Olá.</p>'
        '<p>Sua conta OCTOR usa o login pelo Google. Não é possível definir uma senha local por este fluxo.</p>'
        f'<p><a href="{_html_escape(login_url)}" style="display:inline-block;padding:12px 20px;background:#0b5cab;'
        'color:#fff;border-radius:8px;text-decoration:none;font-weight:bold">Entrar com o Google</a></p>'
        '<p>Se não foi você, ignore este e-mail.</p></div>'
    )
    return subject, text, html


def deliver_email(email, subject, text, html):
    """Envia por Resend quando há chave; senão pelo backend Django configurado."""
    from_email = settings.RESEND_FROM_EMAIL or settings.DEFAULT_FROM_EMAIL or 'OCTOR <nao-responda@octor.app.br>'
    api_key = (getattr(settings, 'RESEND_API_KEY', '') or '').strip()
    if api_key:
        response = requests.post(
            settings.RESEND_API_URL,
            headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'},
            json={
                'from': from_email, 'to': [email], 'subject': subject,
                'html': html, 'text': text, 'reply_to': settings.RESEND_REPLY_TO,
            },
            timeout=8,
        )
        if not response.ok:
            raise RuntimeError(f'Resend respondeu HTTP {response.status_code}')
        return
    message = mail.EmailMultiAlternatives(
        subject, text, from_email, [email], reply_to=[settings.RESEND_REPLY_TO] if settings.RESEND_REPLY_TO else None,
    )
    message.attach_alternative(html, 'text/html')
    message.send(fail_silently=False)


def send_password_reset_email(email, subject, text, html):
    """Falha do provedor é registrada (sem token nem corpo) e nunca vira erro visível ao visitante."""
    try:
        deliver_email(email, subject, text, html)
    except Exception as exc:  # noqa: BLE001 - qualquer falha do provedor tem o mesmo tratamento
        logger.error('Falha ao enviar e-mail transacional: %s', type(exc).__name__)


class PasswordResetThrottle(ScopedRateThrottle):
    """Limite por IP com a mesma mensagem genérica, sem revelar existência da conta."""

    def throttled(self, request, wait):
        raise Throttled(detail=THROTTLED_MESSAGE)


class PasswordResetPublicView(APIView):
    """Base pública: ignora sessão antiga e nunca guarda respostas com token em cache."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def throttled(self, request, wait):
        raise Throttled(detail=THROTTLED_MESSAGE)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        for header, value in NO_STORE_HEADERS.items():
            response[header] = value
        return response


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200, trim_whitespace=True)
    new_password = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)
    confirmation = serializers.CharField(max_length=256, trim_whitespace=False, write_only=True)


class PasswordResetRequestView(PasswordResetPublicView):
    throttle_scope = 'password_reset'

    def post(self, request):
        payload = PasswordResetRequestSerializer(data=request.data)
        if not payload.is_valid():
            return Response({'detail': 'Informe um e-mail válido.'}, status=status.HTTP_400_BAD_REQUEST,
                            headers=NO_STORE_HEADERS)
        email = payload.validated_data['email'].strip().lower()
        if email_throttled(email):
            return Response({'detail': THROTTLED_MESSAGE}, status=status.HTTP_429_TOO_MANY_REQUESTS,
                            headers=NO_STORE_HEADERS)
        user = User.objects.filter(email__iexact=email, is_active=True).order_by('pk').first()
        if user is not None:
            if user.has_usable_password():
                raw = issue_reset_token(user)
                subject, text, html, _link = build_reset_email(user, raw)
            else:
                subject, text, html = build_google_only_email(user)
            send_password_reset_email(user.email, subject, text, html)
        return Response({'detail': RESET_REQUESTED_MESSAGE}, status=status.HTTP_202_ACCEPTED, headers=NO_STORE_HEADERS)


class PasswordResetConfirmView(PasswordResetPublicView):
    throttle_scope = 'password_reset_confirm'

    def post(self, request):
        payload = PasswordResetConfirmSerializer(data=request.data)
        if not payload.is_valid():
            return Response({'detail': INVALID_TOKEN_MESSAGE}, status=status.HTTP_400_BAD_REQUEST,
                            headers=NO_STORE_HEADERS)
        token = payload.validated_data['token']
        new_password = payload.validated_data['new_password']
        if new_password != payload.validated_data['confirmation']:
            return Response({'confirmation': 'As senhas não são iguais.'}, status=status.HTTP_400_BAD_REQUEST,
                            headers=NO_STORE_HEADERS)
        digest = hash_token(token)
        now = timezone.now()
        candidate = PasswordResetToken.objects.select_related('user').filter(token_hash=digest).first()
        if (candidate is None or candidate.used_at is not None or candidate.expires_at <= now
                or not candidate.user.is_active or not candidate.user.has_usable_password()):
            return Response({'detail': INVALID_TOKEN_MESSAGE}, status=status.HTTP_400_BAD_REQUEST,
                            headers=NO_STORE_HEADERS)
        try:
            validate_password(new_password, candidate.user)
        except ValidationError as error:
            return Response({'new_password': error.messages}, status=status.HTTP_400_BAD_REQUEST,
                            headers=NO_STORE_HEADERS)
        with transaction.atomic():
            record = PasswordResetToken.objects.select_for_update().filter(token_hash=digest).first()
            if record is None or record.used_at is not None or record.expires_at <= timezone.now():
                return Response({'detail': INVALID_TOKEN_MESSAGE}, status=status.HTTP_400_BAD_REQUEST,
                                headers=NO_STORE_HEADERS)
            user = User.objects.select_for_update().get(pk=record.user_id)
            if not user.is_active or not user.has_usable_password():
                return Response({'detail': INVALID_TOKEN_MESSAGE}, status=status.HTTP_400_BAD_REQUEST,
                                headers=NO_STORE_HEADERS)
            user.set_password(new_password)
            user.save(update_fields=['password'])
            record.used_at = timezone.now()
            record.save(update_fields=['used_at'])
            # Qualquer outro link pendente perde a validade e todas as sessões (web e extensão) são revogadas.
            PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
            account_settings, _ = UserSettings.objects.select_for_update().get_or_create(user=user)
            account_settings.session_version += 1
            account_settings.save(update_fields=['session_version', 'updated_at'])
        # O e-mail só é devolvido a quem apresentou o token válido; a tela de login usa para pré-preencher o campo.
        return Response({'detail': RESET_SUCCESS_MESSAGE, 'email': user.email},
                        status=status.HTTP_200_OK, headers=NO_STORE_HEADERS)
