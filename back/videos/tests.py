"""Geração de vídeo é simulada e fica oculta na v1 pública."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from guides.models import Guide
from .models import VideoJob


class VideoFeatureFlagTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="video-flag", password="x")
        self.guide = Guide.objects.create(title="Guia de teste", owner=self.user)
        self.job = VideoJob.objects.create(guide=self.guide)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    @override_settings(VIDEO_GENERATION_ENABLED=False)
    def test_create_and_detail_are_hidden_by_default(self):
        with patch("videos.tasks.generate_video_pipeline_task.delay") as delay:
            created = self.client.post(f"/api/guides/{self.guide.id}/video/", {"voice": "default"}, format="json")
        self.assertEqual(created.status_code, 404)
        self.assertEqual(delay.call_count, 0)
        self.assertEqual(self.client.get(f"/api/video-jobs/{self.job.id}/").status_code, 404)

    @override_settings(VIDEO_GENERATION_ENABLED=True)
    def test_routes_work_when_flag_is_enabled(self):
        with patch("videos.tasks.generate_video_pipeline_task.delay") as delay:
            created = self.client.post(f"/api/guides/{self.guide.id}/video/", {"voice": "default"}, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(delay.call_count, 1)
        self.assertEqual(self.client.get(f"/api/video-jobs/{self.job.id}/").status_code, 200)
