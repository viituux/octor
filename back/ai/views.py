# Endpoints autenticados de geração por passo ou guia; os erros esperados são convertidos em respostas sem expor a credencial do servidor.
# Dependência: serialização, respostas, permissões e contratos HTTP da API REST.
from rest_framework.views import APIView
# Dependência: serialização, respostas, permissões e contratos HTTP da API REST.
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
# Dependência: serialização, respostas, permissões e contratos HTTP da API REST.
from rest_framework import permissions, serializers
# Dependência: consulta de objetos com resposta HTTP 404 padronizada.
from django.shortcuts import get_object_or_404
# Dependência: contratos e funções do módulo guides.models reutilizados neste fluxo.
from guides.models import Guide
# Dependência: contratos e funções do módulo guides.serializers reutilizados neste fluxo.
from guides.serializers import GuideDetailSerializer, StepSerializer
# Dependência: contratos e funções do módulo .tasks reutilizados neste fluxo.
from .tasks import generate_steps, GenerationConflict, GenerationError, GenerationLimit


def _batch_error_payload(error):
    """Mensagem neutra + contagem de passos para o cliente informar o que foi preservado."""
    payload = {'detail': str(error)}
    if hasattr(error, 'total'):
        payload.update(updated_steps=error.updated, preserved_steps=error.preserved, total_steps=error.total)
    return payload


class GenerationRequestSerializer(serializers.Serializer):
    prompt = serializers.CharField(required=False, allow_blank=True, max_length=3000, default='')
    prompt_mode = serializers.ChoiceField(choices=['automatic', 'manual'], required=False)


class StepGenerationThrottle(UserRateThrottle):
    scope = 'step_generation'
    rate = '60/min'


class NarrationPreparationThrottle(UserRateThrottle):
    scope = 'narration_preparation'
    rate = '10/min'


class GenerateGuideTextView(APIView):
    throttle_classes = [StepGenerationThrottle]

    # list: permissões verificadas antes da execução da view.
    permission_classes = [permissions.IsAuthenticated]

    # Atende POST em GenerateGuideTextView; valida o escopo da requisição e constrói a resposta do fluxo abaixo.
    # Parâmetros — request: requisição DRF com usuário, corpo e contexto HTTP.
    # Parâmetros — guide_id: identificador do guia.
    # Parâmetros — step_id: identificador do passo.
    # Retorno: resultado de Response(...).
    # Falhas: is_valid(raise_exception=True) interrompe a operação se o serializer rejeitar os dados.
    def post(self, request, guide_id, step_id=None):
        guide = get_object_or_404(Guide, id=guide_id, owner=request.user)
        step = get_object_or_404(guide.steps, id=step_id) if step_id is not None else None
        payload = GenerationRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            generate_steps(guide, payload.validated_data['prompt'], step=step, force_automatic_prompt=payload.validated_data.get('prompt_mode') == 'automatic')
        except GenerationConflict as error:
            return Response(_batch_error_payload(error), status=409)
        except GenerationLimit as error:
            return Response(_batch_error_payload(error), status=429)
        except GenerationError as error:
            return Response(_batch_error_payload(error), status=503)
        serializer = StepSerializer(step, context={'request': request}) if step is not None else GuideDetailSerializer(guide, context={'request': request})
        return Response(serializer.data)


class PrepareNarrationView(APIView):
    throttle_classes = [NarrationPreparationThrottle]
    # list: permissões verificadas antes da execução da view.
    permission_classes = [permissions.IsAuthenticated]

    # Atende POST em PrepareNarrationView; valida o escopo da requisição e constrói a resposta do fluxo abaixo.
    # Parâmetros — request: requisição DRF com usuário, corpo e contexto HTTP.
    # Parâmetros — guide_id: identificador do guia.
    # Retorno: resultado de Response(...).
    # Falhas: is_valid(raise_exception=True) interrompe a operação se o serializer rejeitar os dados.
    def post(self, request, guide_id):
        # Dependência: contratos e funções do módulo .narration reutilizados neste fluxo.
        from .narration import prepare_narration
        guide = get_object_or_404(Guide, pk=guide_id, owner=request.user)
        class Payload(serializers.Serializer):
            step_id = serializers.IntegerField(required=False, min_value=1)
        payload = Payload(data=request.data)
        payload.is_valid(raise_exception=True)
        sid = payload.validated_data.get('step_id')
        step = get_object_or_404(guide.steps, pk=sid) if sid else None
        try:
            count = prepare_narration(guide, step)
            return Response({'prepared':count})
        except GenerationError as error:
            return Response({'detail':str(error)}, status=503)
