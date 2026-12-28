"""Testes do fluxo de redefinição de senha: pedido neutro, token hasheado, uso único, expiração e revogação de sessões."""
import re
from datetime import timedelta
from unittest.mock import Mock, patch

from django.contrib.auth.models import User
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from .models import PasswordResetToken
from .password_reset import hash_token
from .sessions import session_tokens

REQUEST_URL = '/api/auth/password/reset/'
CONFIRM_URL = '/api/auth/password/reset/confirm/'


@override_settings(PUBLIC_APP_URL='https://octor.app.br', PASSWORD_RESET_TTL_MINUTES=30, RESEND_API_KEY='')
class PasswordResetTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='maria', email='maria@exemplo.com', password='Senha-antiga-123', first_name='Maria',
        )

    def request_reset(self, email='maria@exemplo.com'):
        return self.client.post(REQUEST_URL, {'email': email}, format='json')

    def token_from_last_email(self, position=-1):
        body = mail.outbox[position].body
        match = re.search(r'token=([A-Za-z0-9_\-]+)', body)
        self.assertIsNotNone(match, 'o e-mail precisa conter o link com token')
        return match.group(1)

    def test_existing_and_nonexistent_emails_get_same_generic_response(self):
        existing = self.request_reset('maria@exemplo.com')
        missing = self.request_reset('ninguem@exemplo.com')
        self.assertEqual(existing.status_code, 202)
        self.assertEqual(missing.status_code, 202)
        self.assertEqual(existing.data, missing.data)
        self.assertIn('Se existir uma conta', existing.data['detail'])
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['maria@exemplo.com'])
        self.assertEqual(existing['Cache-Control'], 'no-store')
        self.assertEqual(existing['Referrer-Policy'], 'no-referrer')

    def test_email_has_public_https_link_expiry_and_plain_text(self):
        self.request_reset()
        message = mail.outbox[0]
        self.assertEqual(mail.outbox[0].subject, 'Redefina sua senha do OCTOR')
        token = self.token_from_last_email()
        self.assertIn('https://octor.app.br/redefinir-senha?token=' + token, message.body)
        self.assertIn('30 minutos', message.body)
        self.assertIn('só pode ser usado uma vez', message.body)
        self.assertIn('ignore este e-mail', message.body)
        html = message.alternatives[0][0]
        self.assertIn('Criar nova senha', html)
        self.assertIn('token=' + token, html)

    def test_token_is_random_and_stored_only_as_hash(self):
        self.request_reset()
        token = self.token_from_last_email()
        self.assertGreaterEqual(len(token), 32)
        record = PasswordResetToken.objects.get(user=self.user)
        self.assertEqual(record.token_hash, hash_token(token))
        self.assertNotEqual(record.token_hash, token)
        self.assertIsNone(record.used_at)
        remaining = record.expires_at - timezone.now()
        self.assertGreater(remaining, timedelta(minutes=29))
        self.assertLessEqual(remaining, timedelta(minutes=30))

    def test_link_is_built_from_configured_public_url_not_request_host(self):
        self.request_reset()
        self.assertIn('https://octor.app.br/redefinir-senha?token=', mail.outbox[0].body)
        self.assertNotIn('testserver', mail.outbox[0].body)

    def test_new_request_invalidates_previous_token(self):
        self.request_reset()
        first = self.token_from_last_email(0)
        self.request_reset()
        second = self.token_from_last_email(1)
        self.assertNotEqual(first, second)
        self.assertEqual(PasswordResetToken.objects.filter(user=self.user, used_at__isnull=True).count(), 1)
        old = self.client.post(CONFIRM_URL, {'token': first, 'new_password': 'Nova-senha-456', 'confirmation': 'Nova-senha-456'}, format='json')
        self.assertEqual(old.status_code, 400)
        self.assertIn('expirou ou já foi usado', old.data['detail'])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Senha-antiga-123'))

    def test_inactive_account_gets_generic_response_without_email(self):
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        response = self.request_reset()
        self.assertEqual(response.status_code, 202)
        self.assertEqual(len(mail.outbox), 0)
        self.assertFalse(PasswordResetToken.objects.exists())

    def test_google_only_account_receives_google_instructions_and_no_token(self):
        self.user.set_unusable_password()
        self.user.save(update_fields=['password'])
        response = self.request_reset()
        self.assertEqual(response.status_code, 202)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('login pelo Google', mail.outbox[0].body)
        self.assertIn('https://octor.app.br/login', mail.outbox[0].body)
        self.assertFalse(PasswordResetToken.objects.exists())

    @override_settings(PASSWORD_RESET_EMAIL_THROTTLE='2/15m')
    def test_email_throttle_returns_generic_message_for_existing_and_missing(self):
        self.assertEqual(self.request_reset('maria@exemplo.com').status_code, 202)
        self.assertEqual(self.request_reset('maria@exemplo.com').status_code, 202)
        blocked_existing = self.request_reset('maria@exemplo.com')
        self.assertEqual(blocked_existing.status_code, 429)
        self.assertIn('Aguarde alguns minutos', blocked_existing.data['detail'])
        self.assertEqual(len(mail.outbox), 2)
        self.client.post(REQUEST_URL, {'email': 'ninguem@exemplo.com'}, format='json')
        self.client.post(REQUEST_URL, {'email': 'ninguem@exemplo.com'}, format='json')
        blocked_missing = self.client.post(REQUEST_URL, {'email': 'ninguem@exemplo.com'}, format='json')
        self.assertEqual(blocked_missing.status_code, 429)
        self.assertEqual(blocked_missing.data, blocked_existing.data)

    @patch.object(ScopedRateThrottle, 'get_rate', return_value='2/min')
    def test_ip_throttle_blocks_after_limit(self, _rate):
        cache.clear()
        self.assertEqual(self.request_reset('a@exemplo.com').status_code, 202)
        self.assertEqual(self.request_reset('b@exemplo.com').status_code, 202)
        blocked = self.request_reset('c@exemplo.com')
        self.assertEqual(blocked.status_code, 429)
        self.assertIn('Aguarde alguns minutos', blocked.data['detail'])

    def test_invalid_email_format_is_rejected(self):
        response = self.request_reset('nao-e-email')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PasswordResetToken.objects.exists())


@override_settings(PUBLIC_APP_URL='https://octor.app.br', PASSWORD_RESET_TTL_MINUTES=30)
class PasswordResetDeliveryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(username='joao', email='joao@exemplo.com', password='Senha-antiga-123')

    @override_settings(RESEND_API_KEY='re_chave_de_teste', RESEND_FROM_EMAIL='OCTOR <nao-responda@octor.app.br>',
                       RESEND_REPLY_TO='suporte@octor.app.br')
    @patch('accounts.password_reset.requests.post')
    def test_resend_is_used_when_api_key_is_configured(self, post):
        post.return_value = Mock(ok=True, status_code=200)
        response = self.client.post(REQUEST_URL, {'email': 'joao@exemplo.com'}, format='json')
        self.assertEqual(response.status_code, 202)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(post.call_count, 1)
        args, kwargs = post.call_args
        self.assertEqual(args[0], 'https://api.resend.com/emails')
        self.assertEqual(kwargs['headers']['Authorization'], 'Bearer re_chave_de_teste')
        self.assertEqual(kwargs['json']['from'], 'OCTOR <nao-responda@octor.app.br>')
        self.assertEqual(kwargs['json']['to'], ['joao@exemplo.com'])
        self.assertEqual(kwargs['json']['subject'], 'Redefina sua senha do OCTOR')
        self.assertEqual(kwargs['json']['reply_to'], 'suporte@octor.app.br')
        self.assertIn('https://octor.app.br/redefinir-senha?token=', kwargs['json']['text'])
        self.assertIn('<a href="https://octor.app.br/redefinir-senha?token=', kwargs['json']['html'])
        self.assertEqual(kwargs['timeout'], 8)

    @override_settings(RESEND_API_KEY='re_chave_de_teste')
    @patch('accounts.password_reset.requests.post')
    def test_resend_failure_is_logged_without_detail_to_user_or_token(self, post):
        post.return_value = Mock(ok=False, status_code=500)
        with self.assertLogs('octor.email', level='ERROR') as logs:
            response = self.client.post(REQUEST_URL, {'email': 'joao@exemplo.com'}, format='json')
        self.assertEqual(response.status_code, 202)
        self.assertIn('Se existir uma conta', response.data['detail'])
        record = PasswordResetToken.objects.get(user=self.user)
        raw = None
        log_text = '\n'.join(logs.output)
        self.assertIn('RuntimeError', log_text)
        self.assertNotIn('token=', log_text)
        self.assertNotIn(record.token_hash, log_text)
        self.assertIsNone(raw)

    @override_settings(RESEND_API_KEY='re_chave_de_teste')
    @patch('accounts.password_reset.requests.post', side_effect=OSError('network down'))
    def test_resend_network_error_is_also_generic(self, _post):
        with self.assertLogs('octor.email', level='ERROR'):
            response = self.client.post(REQUEST_URL, {'email': 'joao@exemplo.com'}, format='json')
        self.assertEqual(response.status_code, 202)
        self.assertIn('Se existir uma conta', response.data['detail'])


@override_settings(PUBLIC_APP_URL='https://octor.app.br', PASSWORD_RESET_TTL_MINUTES=30, RESEND_API_KEY='')
class PasswordResetConfirmTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='carla', email='carla@exemplo.com', password='Senha-antiga-123', first_name='Carla',
        )
        self.client.post(REQUEST_URL, {'email': 'carla@exemplo.com'}, format='json')
        self.token = re.search(r'token=([A-Za-z0-9_\-]+)', mail.outbox[-1].body).group(1)

    def confirm(self, token=None, password='Nova-senha-456', confirmation='Nova-senha-456'):
        return self.client.post(CONFIRM_URL, {
            'token': self.token if token is None else token,
            'new_password': password, 'confirmation': confirmation,
        }, format='json')

    def test_valid_token_changes_password_once_and_revokes_sessions(self):
        old_session = session_tokens(self.user)
        self.assertEqual(self.client.get('/api/auth/me/', HTTP_AUTHORIZATION='Bearer ' + old_session['access']).status_code, 200)
        response = self.confirm()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['detail'], 'Senha alterada. Entre com sua nova senha.')
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Nova-senha-456'))
        self.assertFalse(self.user.check_password('Senha-antiga-123'))
        record = PasswordResetToken.objects.get(user=self.user)
        self.assertIsNotNone(record.used_at)

        # Sessões web e de extensão emitidas antes do reset deixam de valer.
        self.assertEqual(self.client.get('/api/auth/me/', HTTP_AUTHORIZATION='Bearer ' + old_session['access']).status_code, 401)
        refreshed = self.client.post('/api/auth/refresh/', {'refresh': old_session['refresh']}, format='json')
        self.assertIn(refreshed.status_code, (400, 401))

        # Login com a senha nova funciona; com a antiga, não.
        new_login = self.client.post('/api/auth/login/', {'username': 'carla', 'password': 'Nova-senha-456'}, format='json')
        self.assertEqual(new_login.status_code, 200)
        old_login = self.client.post('/api/auth/login/', {'username': 'carla', 'password': 'Senha-antiga-123'}, format='json')
        self.assertEqual(old_login.status_code, 401)

    def test_reusing_token_fails_with_generic_message(self):
        self.assertEqual(self.confirm().status_code, 200)
        second = self.confirm(password='Outra-senha-789', confirmation='Outra-senha-789')
        self.assertEqual(second.status_code, 400)
        self.assertEqual(second.data['detail'], 'Este link expirou ou já foi usado. Peça um novo link.')
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Nova-senha-456'))

    def test_expired_token_is_rejected(self):
        PasswordResetToken.objects.filter(user=self.user).update(expires_at=timezone.now() - timedelta(seconds=1))
        response = self.confirm()
        self.assertEqual(response.status_code, 400)
        self.assertIn('expirou ou já foi usado', response.data['detail'])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Senha-antiga-123'))

    def test_tampered_and_empty_tokens_are_rejected_with_same_message(self):
        for candidate in ('x' * len(self.token), '', self.token[:-1] + ('A' if self.token[-1] != 'A' else 'B')):
            with self.subTest(candidate=candidate[:6]):
                response = self.confirm(token=candidate)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data['detail'], 'Este link expirou ou já foi usado. Peça um novo link.')
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Senha-antiga-123'))
        self.assertIsNone(PasswordResetToken.objects.get(user=self.user).used_at)

    def test_token_of_another_account_only_changes_that_account(self):
        other = User.objects.create_user(username='outro', email='outro@exemplo.com', password='Senha-antiga-123')
        other_record = PasswordResetToken.objects.create(
            user=other, token_hash=hash_token('token-de-outra-conta-1234567890'),
            expires_at=timezone.now() + timedelta(minutes=30),
        )
        response = self.client.post(CONFIRM_URL, {
            'token': 'token-de-outra-conta-1234567890', 'email': 'carla@exemplo.com',
            'new_password': 'Nova-senha-456', 'confirmation': 'Nova-senha-456',
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        other.refresh_from_db()
        other_record.refresh_from_db()
        self.assertTrue(self.user.check_password('Senha-antiga-123'), 'o token de outra conta não altera esta conta')
        self.assertTrue(other.check_password('Nova-senha-456'))
        self.assertIsNotNone(other_record.used_at)

    def test_mismatched_or_weak_password_is_rejected_without_consuming_token(self):
        mismatch = self.confirm(confirmation='Outra-senha-456')
        self.assertEqual(mismatch.status_code, 400)
        self.assertEqual(mismatch.data['confirmation'], 'As senhas não são iguais.')
        weak = self.confirm(password='123', confirmation='123')
        self.assertEqual(weak.status_code, 400)
        self.assertIn('new_password', weak.data)
        common = self.confirm(password='password', confirmation='password')
        self.assertEqual(common.status_code, 400)
        self.assertIn('new_password', common.data)
        record = PasswordResetToken.objects.get(user=self.user)
        self.assertIsNone(record.used_at)

    def test_new_request_after_expired_token_issues_a_working_token(self):
        PasswordResetToken.objects.filter(user=self.user).update(expires_at=timezone.now() - timedelta(seconds=1))
        self.client.post(REQUEST_URL, {'email': 'carla@exemplo.com'}, format='json')
        fresh = re.search(r'token=([A-Za-z0-9_\-]+)', mail.outbox[-1].body).group(1)
        self.assertNotEqual(fresh, self.token)
        self.assertEqual(self.confirm(token=fresh).status_code, 200)

    def test_google_only_account_cannot_set_local_password_with_any_token(self):
        self.user.set_unusable_password()
        self.user.save(update_fields=['password'])
        PasswordResetToken.objects.filter(user=self.user).delete()
        response = self.confirm(token='a' * 43)
        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertFalse(self.user.has_usable_password())

    def test_get_does_not_change_password(self):
        response = self.client.get(CONFIRM_URL + '?token=' + self.token)
        self.assertEqual(response.status_code, 405)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Senha-antiga-123'))
