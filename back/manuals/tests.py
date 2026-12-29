"""Manual por URL fica oculto na v1 pública até aprovação e homologação do PR #1."""
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient


class ManualFeatureFlagTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="manual-flag", password="x")
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    @override_settings(MANUAL_BY_URL_ENABLED=False)
    def test_routes_are_hidden_by_default(self):
        self.assertEqual(self.client.get("/api/manuals/").status_code, 404)
        self.assertEqual(self.client.post("/api/manuals/", {"url": "https://example.com", "objective": "Teste"}, format="json").status_code, 404)

    @override_settings(MANUAL_BY_URL_ENABLED=True)
    def test_routes_work_when_flag_is_enabled(self):
        response = self.client.get("/api/manuals/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    @override_settings(MANUAL_BY_URL_ENABLED=False)
    def test_anonymous_still_receives_authentication_error(self):
        self.client.force_authenticate(None)
        self.assertIn(self.client.get("/api/manuals/").status_code, (401, 403))
