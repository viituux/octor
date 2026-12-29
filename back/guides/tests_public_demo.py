"""Testes do guia demo público: leitura sem login, conteúdo fixo, sem dados privados e com limite de taxa."""
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

DEMO_URL = '/api/public/demo/'
PLAN_URL = '/api/public/plan/'


@override_settings(PUBLIC_DEMO_GUIDE_SLUG='como-cadastrar-um-produto', FREE_PLAN_MAX_GUIDES=4,
                   FREE_PLAN_DAILY_AI_TOKENS=150000)
class PublicDemoTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_anonymous_get_returns_demo_without_database_access(self):
        with self.assertNumQueries(0):
            response = self.client.get(DEMO_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'public, max-age=300')
        data = response.data
        self.assertEqual(data['slug'], 'como-cadastrar-um-produto')
        self.assertEqual(data['title'], 'Como cadastrar um produto')
        self.assertTrue(data['read_only'])
        self.assertTrue(data['sample_data'])
        self.assertEqual(len(data['steps']), 6)
        self.assertEqual([step['order'] for step in data['steps']], [1, 2, 3, 4, 5, 6])
        for step in data['steps']:
            self.assertTrue(step['text'].strip())
            self.assertTrue(step['image'].startswith('/demo/'))
            self.assertTrue(step['image_alt'].strip())
        self.assertEqual(data['plan'], {
            'name': 'Free', 'max_guides': 4, 'daily_ai_tokens': 150000, 'price': 'Grátis', 'billing': False,
        })

    def test_response_exposes_no_internal_or_personal_fields(self):
        text = str(self.client.get(DEMO_URL).data).lower()
        for forbidden in ('owner', 'email', 'workspace', 'private', 'user_id', 'guide_id', 'password', 'authorization', 'status'):
            self.assertNotIn(forbidden, text)

    def test_stale_or_invalid_authorization_header_does_not_block_public_demo(self):
        response = self.client.get(DEMO_URL, HTTP_AUTHORIZATION='Bearer token-invalido')
        self.assertEqual(response.status_code, 200)

    def test_demo_is_read_only(self):
        for method in ('post', 'put', 'patch', 'delete'):
            response = getattr(self.client, method)(DEMO_URL, {}, format='json')
            self.assertEqual(response.status_code, 405, method)

    @patch.object(ScopedRateThrottle, 'get_rate', return_value='2/min')
    def test_demo_is_rate_limited(self, _rate):
        cache.clear()
        self.assertEqual(self.client.get(DEMO_URL).status_code, 200)
        self.assertEqual(self.client.get(DEMO_URL).status_code, 200)
        self.assertEqual(self.client.get(DEMO_URL).status_code, 429)

    def test_public_plan_returns_free_limits_without_login(self):
        response = self.client.get(PLAN_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['max_guides'], 4)
        self.assertEqual(response.data['daily_ai_tokens'], 150000)
        self.assertFalse(response.data['billing'])
