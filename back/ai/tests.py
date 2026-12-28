# Testes de regressão: dados isolados e dependências simuladas verificam permissões, validações e preservação de estado nas falhas.
# Dependência: simulações de dependências e asserções dos testes.
from unittest.mock import patch, Mock
# Dependência: usuários, validação de senha e autenticação do Django.
from django.contrib.auth.models import User
# Dependência: fixtures, isolamento de banco e verificações de regressão Django.
from django.test import TestCase, override_settings
# Dependência: serialização, respostas, permissões e contratos HTTP da API REST.
from rest_framework.test import APIClient
# Dependência: contratos e funções do módulo guides.models reutilizados neste fluxo.
from guides.models import Guide, Step
# Dependência: contratos e funções do módulo .tasks reutilizados neste fluxo.
from .tasks import get_step_prompt, call_gemini_vision
from .credentials import protect
from .gateway import candidates, provider_options
from .models import AIProviderKey
from .usage import usage_scope, AIControlError, PUBLIC_AI_UNAVAILABLE
from .tasks import ProviderResponseError
from .models import AIPolicy, AIPrice
from django.core.management import call_command
from decimal import Decimal
from manuals.services import navigation_labels_match


@override_settings(
    OCTOR_AI_ENCRYPTION_KEY='MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA=',
    GEMINI_API_KEY='', OPENAI_API_KEY='', GEMINI_MODEL='gemini-test', OPENAI_MODEL='openai-test',
)
class ProviderPoolTests(TestCase):
    def add_key(self, label, provider, secret, priority, backup=False, model=''):
        return AIProviderKey.objects.create(
            label=label, provider=provider, project_ref=label, purpose='manual',
            encrypted_secret=protect(secret), priority=priority,
            backup_authorized=backup, model=model,
        )

    def test_pool_keeps_priority_and_requires_authorized_cross_provider_backup(self):
        self.add_key('Gemini principal','gemini','gemini-primary',10)
        self.add_key('OpenAI não autorizada','openai','openai-disabled',20,False)
        self.add_key('OpenAI reserva','openai','openai-backup',30,True,'gpt-test')

        options=provider_options('manual')

        self.assertEqual([(item[0],item[1],item[2]) for item in options], [
            ('gemini','gemini-primary','gemini-test'),
            ('openai','openai-backup','gpt-test'),
        ])

    def test_same_provider_pool_contains_only_primary_and_authorized_reserves(self):
        self.add_key('Gemini principal','gemini','first',10)
        self.add_key('Gemini bloqueada','gemini','blocked',20,False)
        self.add_key('Gemini reserva','gemini','backup',30,True)

        with usage_scope(None,operation='manual',credential_source='server'):
            self.assertEqual([secret for secret,_item in candidates('fallback','gemini')], ['first','backup'])

    def test_environment_credentials_are_used_when_database_pool_is_empty(self):
        with self.settings(GEMINI_API_KEY='env-gemini',OPENAI_API_KEY='env-openai'):
            self.assertEqual([item[:3] for item in provider_options('manual')], [
                ('gemini','env-gemini','gemini-test'),
                ('openai','env-openai','openai-test'),
            ])


class ManualNavigationLabelTests(TestCase):
    def test_accepts_accessible_description_after_visible_button_name(self):
        self.assertTrue(navigation_labels_match(
            'Criar quadro',
            'Criar quadro Um quadro é feito de cartões ordenados em listas.',
        ))

    def test_rejects_different_or_overly_short_labels(self):
        self.assertFalse(navigation_labels_match('Criar','Criar quadro'))
        self.assertFalse(navigation_labels_match('Criar cartão','Criar quadro'))

@override_settings(LLM_PROVIDER='gemini', LLM_API_KEY='server-test-secret', LLM_MODEL='test-vision')
class StepGenerationTests(TestCase):
    # Cria usuários e registros isolados necessários aos cenários desta classe de testes.
    # Retorno: None; o efeito está nas operações do corpo.
    def setUp(self):
        self.user = User.objects.create_user(username='author')
        self.guide = Guide.objects.create(owner=self.user, title='Cadastrar cliente')
        self.step = Step.objects.create(guide=self.guide, order=1, text='Texto original', element_text='Salvar', url='https://example.com/profile?token=private', selector='#save')
        self.other = Step.objects.create(guide=self.guide, order=2, text='Segundo passo')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = f'/api/guides/{self.guide.id}/steps/{self.step.id}/generate-text/'

    # Regressão de StepGenerationTests: cenário `generates_only_requested_step_with_server_key_and_custom_prompt`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.call_gemini_vision', return_value=('Clique em Salvar. Confira o nome do botão antes de continuar. Esta ação envia o formulário.', None))
    def test_generates_only_requested_step_with_server_key_and_custom_prompt(self, provider):
        self.user.settings.llm_api_key = 'obsolete-user-key'
        self.user.settings.save()
        response = self.client.post(self.url, {'prompt':'Explique para iniciantes.'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['generation_prompt'], 'Explique para iniciantes.')
        args = provider.call_args.args
        self.assertEqual(args[0], 'server-test-secret')
        self.assertIn('Explique para iniciantes.', args[1])
        self.assertIn('Salvar', args[1])
        self.assertNotIn('token=private', args[1])
        self.other.refresh_from_db()
        self.assertEqual(self.other.text, 'Segundo passo')
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, response.data['text'])

    @patch('ai.tasks.call_gemini_vision')
    def test_generation_preserves_edit_made_during_provider_call(self, provider):
        def provider_reply(*args, **kwargs):
            Step.objects.filter(pk=self.step.pk).update(text='Editado durante a geração')
            return 'Texto sugerido pela IA', None

        provider.side_effect = provider_reply
        result = self.client.post(self.url, {}, format='json')
        self.assertEqual(result.status_code, 409)
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Editado durante a geração')

    @override_settings(CACHES={'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'step-throttle-regression',
    }})
    @patch('ai.views.StepGenerationThrottle.rate', '1/min')
    @patch('ai.tasks.call_gemini_vision', return_value=('Clique em Salvar.', None))
    def test_generation_limit_stops_second_provider_call(self, provider):
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 200)
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 429)
        self.assertEqual(provider.call_count, 1)

    # Regressão de StepGenerationTests: cenário `failure_keeps_existing_text_and_hides_provider_details`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.call_gemini_vision', side_effect=Exception('secret provider diagnostic'))
    def test_failure_keeps_existing_text_and_hides_provider_details(self, provider):
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('secret', str(response.data))
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Texto original')

    # Regressão de StepGenerationTests: cenário `unconfigured_server_preserves_text`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @override_settings(LLM_API_KEY='')
    @patch('ai.tasks.call_gemini_vision')
    def test_unconfigured_server_preserves_text(self, provider):
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 503)
        provider.assert_not_called()
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Texto original')

    # Regressão de StepGenerationTests: cenário `empty_response_is_not_saved`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.call_gemini_vision', return_value=('', None))
    def test_empty_response_is_not_saved(self, provider):
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 503)
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Texto original')

    # Regressão de StepGenerationTests: cenário `other_users_cannot_generate_or_access_foreign_steps`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.call_gemini_vision')
    def test_other_users_cannot_generate_or_access_foreign_steps(self, provider):
        stranger = User.objects.create_user(username='stranger')
        foreign = Guide.objects.create(owner=stranger)
        foreign_step = Step.objects.create(guide=foreign)
        self.assertEqual(self.client.post(f'/api/guides/{foreign.id}/steps/{foreign_step.id}/generate-text/', {}, format='json').status_code, 404)
        self.assertEqual(self.client.post(f'/api/guides/{self.guide.id}/steps/{foreign_step.id}/generate-text/', {}, format='json').status_code, 404)
        provider.assert_not_called()

    # Regressão de StepGenerationTests: cenário `invalid_prompt_is_rejected_before_generation`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — provider: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.call_gemini_vision')
    def test_invalid_prompt_is_rejected_before_generation(self, provider):
        self.assertEqual(self.client.post(self.url, {'prompt':'a'*3001}, format='json').status_code, 400)
        self.assertEqual(self.client.post(self.url, {'prompt':{}}, format='json').status_code, 400)
        provider.assert_not_called()

    # P0-d: cada passo concluído é gravado antes do próximo; a falha preserva apenas os passos não concluídos.
    @patch('ai.tasks.call_gemini_vision', side_effect=[('New first', None), (None, 'Failure')])
    def test_bulk_failure_keeps_completed_step_and_reports_preserved(self, provider):
        response = self.client.post(f'/api/guides/{self.guide.id}/generate-text/', {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['updated_steps'], 1)
        self.assertEqual(response.data['preserved_steps'], 1)
        self.assertEqual(response.data['total_steps'], 2)
        self.assertIn('1 de 2 passos', response.data['detail'])
        self.step.refresh_from_db()
        self.other.refresh_from_db()
        self.assertEqual(self.step.text, 'New first')
        self.assertEqual(self.other.text, 'Segundo passo')
        self.assertEqual(provider.call_count, 2)

    # Regressão de StepGenerationTests: cenário `account_api_does_not_expose_or_accept_keys`; as asserções abaixo delimitam o comportamento esperado.
    # Retorno: None; o efeito está nas operações do corpo.
    def test_account_api_does_not_expose_or_accept_keys(self):
        self.user.settings.llm_api_key = 'private-key-test'
        self.user.settings.save()
        response = self.client.get('/api/auth/me/')
        self.assertNotIn('api_key', str(response.data))
        self.assertNotIn('private-key', str(response.data))
        self.assertEqual(self.client.patch('/api/auth/settings/', {'llm_api_key':'new-key'}, format='json').status_code, 400)
        self.user.settings.refresh_from_db()
        self.assertEqual(self.user.settings.llm_api_key, 'private-key-test')

    # Regressão de StepGenerationTests: cenário `gemini_sends_key_only_in_header_and_image_with_prompt`; as asserções abaixo delimitam o comportamento esperado.
    # Parâmetros — post: argumento fornecido pelo chamador no contrato desta função.
    # Retorno: None; o efeito está nas operações do corpo.
    @patch('ai.tasks.requests.post')
    def test_gemini_sends_key_only_in_header_and_image_with_prompt(self, post):
        post.return_value = Mock(ok=True, status_code=200)
        post.return_value.json.return_value = {'candidates':[{'content':{'parts':[{'text':'Passo detalhado'}]}}]}
        result = call_gemini_vision('private-key', get_step_prompt(self.step), b'image-data')
        self.assertEqual(result[0], 'Passo detalhado')
        args, kwargs = post.call_args
        self.assertNotIn('private-key', args[0])
        self.assertEqual(kwargs['headers']['x-goog-api-key'], 'private-key')
        self.assertEqual(len(kwargs['json']['contents'][0]['parts']), 2)

    # P0-d/D10: timeout preserva o texto e devolve mensagem neutra, sem detalhe técnico do provedor.
    @patch('ai.tasks.call_gemini_vision')
    def test_timeout_keeps_existing_text_without_leaking_details(self, provider):
        import requests
        provider.side_effect = requests.exceptions.ReadTimeout('sensitive diagnostic')
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('sensitive', response.data['detail'])
        self.assertNotIn('demorou', response.data['detail'])
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Texto original')

    # P0-d/D10: sobrecarga não repete a chamada e não expõe corpo de resposta do provedor.
    @patch('ai.tasks.call_gemini_vision')
    def test_provider_overload_is_not_retried_and_hides_response_body(self, provider):
        from .tasks import ProviderResponseError
        provider.return_value = (None, ProviderResponseError('provider secret', 503))
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('secret', str(response.data))
        self.assertNotIn('sobrecarregado', str(response.data))
        self.assertEqual(provider.call_count, 1)
        self.step.refresh_from_db()
        self.assertEqual(self.step.text, 'Texto original')

    def test_http_failures_have_neutral_message_without_provider_details(self):
        from .tasks import provider_error
        messages = [provider_error(code) for code in (401, 402, 403, 404, 429, 503)]
        self.assertEqual(set(messages), {PUBLIC_AI_UNAVAILABLE})
        for word in ('credencial', 'permissão', 'modelo', 'limite', 'sobrecarregado', 'HTTP', '429', '503'):
            self.assertNotIn(word, messages[0])

    @patch('ai.tasks.time.sleep')
    @patch('requests.post')
    def test_overload_is_not_retried_by_gateway(self, post, sleep):
        # Sem política cadastrada não há countTokens; generateContent responde 503 e não é repetido.
        failed = Mock(ok=False, status_code=503)
        failed.json.side_effect = ValueError('no json')
        post.side_effect = [failed]
        text, error = call_gemini_vision('server-key', 'Escreva um passo.', None)
        self.assertIsNone(text)
        self.assertEqual(getattr(error, 'status_code', None), 503)
        urls = [call.args[0] for call in post.call_args_list]
        self.assertEqual(sum('generateContent' in url for url in urls), 1)
        self.assertEqual(len(urls), 1)
        sleep.assert_not_called()


@override_settings(LLM_PROVIDER='gemini', LLM_API_KEY='server-test-secret', LLM_MODEL='test-vision',
                   GEMINI_API_KEY='', OPENAI_API_KEY='')
class ResilientBatchTests(TestCase):
    """P0-d: lote para no primeiro erro, grava cada passo e informa o que foi preservado."""

    def setUp(self):
        self.user = User.objects.create_user(username='batch-author')
        self.guide = Guide.objects.create(owner=self.user, title='Cinco passos')
        self.steps = [
            Step.objects.create(guide=self.guide, order=index, text=f'Texto antigo {index}', element_text=f'Botão {index}')
            for index in range(1, 6)
        ]
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = f'/api/guides/{self.guide.id}/generate-text/'

    def texts(self):
        return list(self.guide.steps.order_by('order').values_list('text', flat=True))

    @patch('ai.tasks.call_gemini_vision')
    def test_429_on_third_step_saves_first_two_and_stops(self, provider):
        provider.side_effect = [('Novo 1', None), ('Novo 2', None), (None, ProviderResponseError(PUBLIC_AI_UNAVAILABLE, 429))]
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['updated_steps'], 2)
        self.assertEqual(response.data['preserved_steps'], 3)
        self.assertEqual(response.data['total_steps'], 5)
        self.assertIn('2 de 5 passos', response.data['detail'])
        self.assertEqual(self.texts(), ['Novo 1', 'Novo 2', 'Texto antigo 3', 'Texto antigo 4', 'Texto antigo 5'])
        self.assertEqual(provider.call_count, 3)

    def test_503_at_first_middle_and_last_step_stops_without_retry(self):
        for failing_index, expected_updated in ((0, 0), (2, 2), (4, 4)):
            with self.subTest(failing_index=failing_index):
                Step.objects.filter(guide=self.guide).update(text='Texto antigo')
                replies = []
                for position in range(5):
                    if position == failing_index:
                        replies.append((None, ProviderResponseError(PUBLIC_AI_UNAVAILABLE, 503)))
                    else:
                        replies.append((f'Novo {position + 1}', None))
                with patch('ai.tasks.call_gemini_vision', side_effect=replies) as provider:
                    response = self.client.post(self.url, {}, format='json')
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.data['updated_steps'], expected_updated)
                self.assertEqual(response.data['preserved_steps'], 5 - expected_updated)
                self.assertEqual(provider.call_count, failing_index + 1)
                texts = self.texts()
                for index in range(5):
                    expected = f'Novo {index + 1}' if index < failing_index else 'Texto antigo'
                    self.assertEqual(texts[index], expected)

    def test_401_402_403_stop_the_batch_and_preserve_remaining_steps(self):
        for code in (401, 402, 403):
            with self.subTest(code=code):
                Step.objects.filter(guide=self.guide).update(text='Texto antigo')
                with patch('ai.tasks.call_gemini_vision', side_effect=[
                    ('Novo 1', None), (None, ProviderResponseError(PUBLIC_AI_UNAVAILABLE, code)),
                ]) as provider:
                    response = self.client.post(self.url, {}, format='json')
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.data['updated_steps'], 1)
                self.assertEqual(provider.call_count, 2)
                self.assertEqual(self.texts(), ['Novo 1', 'Texto antigo', 'Texto antigo', 'Texto antigo', 'Texto antigo'])

    @patch('ai.tasks.call_gemini_vision')
    def test_budget_error_stops_batch_with_limit_status_and_counts(self, provider):
        provider.side_effect = [('Novo 1', None), AIControlError('O orçamento mensal de IA não comporta esta geração. Contate o responsável.')]
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.data['updated_steps'], 1)
        self.assertEqual(response.data['preserved_steps'], 4)
        self.assertIn('orçamento', response.data['detail'])
        self.assertEqual(provider.call_count, 2)
        self.assertEqual(self.texts()[0], 'Novo 1')
        self.assertEqual(self.texts()[1:], ['Texto antigo 2', 'Texto antigo 3', 'Texto antigo 4', 'Texto antigo 5'])

    @patch('ai.tasks.call_gemini_vision')
    def test_conflict_on_second_step_keeps_first_written_step(self, provider):
        def reply(key, prompt, image, mime, **kwargs):
            if provider.call_count == 1:
                Step.objects.filter(pk=self.steps[1].pk).update(text='Editado em outra aba')
                return 'Novo 1', None
            return 'Novo 2', None
        provider.side_effect = reply
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['updated_steps'], 1)
        self.assertEqual(response.data['preserved_steps'], 4)
        texts = self.texts()
        self.assertEqual(texts[0], 'Novo 1')
        self.assertEqual(texts[1], 'Editado em outra aba')
        self.assertEqual(texts[2:], ['Texto antigo 3', 'Texto antigo 4', 'Texto antigo 5'])
        self.assertEqual(provider.call_count, 2)

    @patch('ai.tasks.call_gemini_vision', return_value=('Novo 1', None))
    def test_saved_step_is_committed_before_next_provider_call(self, provider):
        seen = []
        def reply(*args, **kwargs):
            seen.append(list(self.guide.steps.order_by('order').values_list('text', flat=True)))
            return f'Novo {len(seen)}', None
        provider.side_effect = reply
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(seen[0], ['Texto antigo 1', 'Texto antigo 2', 'Texto antigo 3', 'Texto antigo 4', 'Texto antigo 5'])
        self.assertEqual(seen[1][0], 'Novo 1')
        self.assertEqual(seen[2][:2], ['Novo 1', 'Novo 2'])
        self.assertEqual(provider.call_count, 5)


class SeedAIDefaultsTests(TestCase):
    """O seed é idempotente, usa o ambiente e mantém o teto de sistema configurável."""

    @override_settings(
        AI_SYSTEM_DAILY_TOKENS=123456, AI_SYSTEM_MONTHLY_TOKENS=654321,
        AI_SYSTEM_MONTHLY_BUDGET_BRL='250.50', AI_SYSTEM_ALERT_PERCENT=85,
        GEMINI_MODEL='gemini-test', OPENAI_MODEL='openai-test', LLM_MODEL='', GEMINI_TTS_MODEL='tts-test',
        AI_PRICE_GEMINI_INPUT_BRL_PER_MILLION='0.25', AI_PRICE_GEMINI_OUTPUT_BRL_PER_MILLION='1.75',
        AI_PRICE_OPENAI_INPUT_BRL_PER_MILLION='2.00', AI_PRICE_OPENAI_OUTPUT_BRL_PER_MILLION='8.00',
        AI_PRICE_GEMINI_SPEECH_INPUT_BRL_PER_MILLION='0.10', AI_PRICE_GEMINI_SPEECH_OUTPUT_BRL_PER_MILLION='9.90',
    )
    def test_seed_creates_system_policy_and_prices_from_settings(self):
        call_command('seed_ai_defaults', stdout=Mock())
        policy = AIPolicy.objects.get(scope_key='system')
        self.assertEqual(policy.scope, 'system')
        self.assertEqual(policy.daily_tokens, 123456)
        self.assertEqual(policy.monthly_tokens, 654321)
        self.assertEqual(policy.monthly_budget_brl, Decimal('250.50'))
        self.assertEqual(policy.alert_percent, 85)
        self.assertTrue(policy.enabled)

        price = AIPrice.objects.get(provider='gemini', model='gemini-test', operation='text')
        self.assertEqual(price.input_brl_per_million, Decimal('0.25'))
        self.assertEqual(price.output_brl_per_million, Decimal('1.75'))
        self.assertTrue(AIPrice.objects.filter(provider='openai', model='openai-test', operation='text').exists())
        speech = AIPrice.objects.get(provider='gemini', model='tts-test', operation='speech')
        self.assertEqual(speech.output_brl_per_million, Decimal('9.90'))

        # Segunda execução é idempotente e atualiza valores quando o ambiente muda.
        with override_settings(AI_SYSTEM_MONTHLY_BUDGET_BRL='300.00'):
            call_command('seed_ai_defaults', stdout=Mock())
        self.assertEqual(AIPolicy.objects.filter(scope='system').count(), 1)
        self.assertEqual(AIPolicy.objects.get(scope_key='system').monthly_budget_brl, Decimal('300.00'))
        self.assertEqual(AIPrice.objects.count(), 3)

    @override_settings(AI_SYSTEM_MONTHLY_BUDGET_BRL='-1')
    def test_seed_rejects_negative_budget(self):
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            call_command('seed_ai_defaults', stdout=Mock())
        self.assertFalse(AIPolicy.objects.filter(scope_key='system').exists())
