"""Cria ou atualiza a política de sistema e os preços de IA a partir das variáveis de ambiente.

Valores padrão ficam em `config/settings.py` e podem ser sobrescritos por:
AI_SYSTEM_DAILY_TOKENS, AI_SYSTEM_MONTHLY_TOKENS, AI_SYSTEM_MONTHLY_BUDGET_BRL,
AI_SYSTEM_ALERT_PERCENT, AI_PRICE_<PROVEDOR>_INPUT_BRL_PER_MILLION,
AI_PRICE_<PROVEDOR>_OUTPUT_BRL_PER_MILLION e, para voz,
AI_PRICE_GEMINI_SPEECH_INPUT_BRL_PER_MILLION / OUTPUT.
"""
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from ai.models import AIPolicy, AIPrice


def _decimal(label, value):
    try:
        number = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        raise CommandError(f'{label} precisa ser um número decimal válido.') from None
    if not number.is_finite() or number < 0:
        raise CommandError(f'{label} não pode ser negativo.')
    return number


class Command(BaseCommand):
    help = 'Semeia (idempotente) a AIPolicy de escopo system e os AIPrice dos modelos configurados, usando variáveis de ambiente.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Mostra o que seria criado/atualizado sem gravar.')

    @transaction.atomic
    def handle(self, *args, **options):
        budget = _decimal('AI_SYSTEM_MONTHLY_BUDGET_BRL', settings.AI_SYSTEM_MONTHLY_BUDGET_BRL)
        alert = int(settings.AI_SYSTEM_ALERT_PERCENT)
        if not 1 <= alert <= 100:
            raise CommandError('AI_SYSTEM_ALERT_PERCENT precisa ficar entre 1 e 100.')
        policy_values = {
            'scope': 'system',
            'daily_tokens': int(settings.AI_SYSTEM_DAILY_TOKENS),
            'monthly_tokens': int(settings.AI_SYSTEM_MONTHLY_TOKENS),
            'monthly_budget_brl': budget,
            'alert_percent': alert,
            'enabled': True,
        }
        gemini_in = _decimal('AI_PRICE_GEMINI_INPUT_BRL_PER_MILLION', settings.AI_PRICE_GEMINI_INPUT_BRL_PER_MILLION)
        gemini_out = _decimal('AI_PRICE_GEMINI_OUTPUT_BRL_PER_MILLION', settings.AI_PRICE_GEMINI_OUTPUT_BRL_PER_MILLION)
        openai_in = _decimal('AI_PRICE_OPENAI_INPUT_BRL_PER_MILLION', settings.AI_PRICE_OPENAI_INPUT_BRL_PER_MILLION)
        openai_out = _decimal('AI_PRICE_OPENAI_OUTPUT_BRL_PER_MILLION', settings.AI_PRICE_OPENAI_OUTPUT_BRL_PER_MILLION)
        speech_in = _decimal('AI_PRICE_GEMINI_SPEECH_INPUT_BRL_PER_MILLION', settings.AI_PRICE_GEMINI_SPEECH_INPUT_BRL_PER_MILLION)
        speech_out = _decimal('AI_PRICE_GEMINI_SPEECH_OUTPUT_BRL_PER_MILLION', settings.AI_PRICE_GEMINI_SPEECH_OUTPUT_BRL_PER_MILLION)

        prices = {}
        def add(provider, model, operation, input_rate, output_rate):
            if not model:
                return
            prices[(provider, model, operation)] = (input_rate, output_rate)

        gemini_models = {settings.GEMINI_MODEL}
        if settings.LLM_PROVIDER == 'gemini' and settings.LLM_MODEL:
            gemini_models.add(settings.LLM_MODEL)
        for model in sorted(gemini_models):
            add('gemini', model, 'text', gemini_in, gemini_out)
        add('openai', settings.OPENAI_MODEL, 'text', openai_in, openai_out)
        add('gemini', settings.GEMINI_TTS_MODEL, 'speech', speech_in, speech_out)

        summary = {'policy': 'system', 'prices': sorted(f'{p}/{m}/{o}' for p, m, o in prices)}
        if options['dry_run']:
            self.stdout.write('Simulação (dry-run): ' + repr(summary))
            return

        AIPolicy.objects.update_or_create(scope_key='system', defaults=policy_values)
        for (provider, model, operation), (input_rate, output_rate) in prices.items():
            AIPrice.objects.update_or_create(
                provider=provider, model=model, operation=operation,
                defaults={'input_brl_per_million': input_rate, 'output_brl_per_million': output_rate},
            )
        self.stdout.write(
            f'Política system: diário={policy_values["daily_tokens"]}, mensal={policy_values["monthly_tokens"]}, '
            f'teto=R$ {budget}, alerta={alert}%. Preços atualizados: {len(prices)}.'
        )
