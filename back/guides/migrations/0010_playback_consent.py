from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("guides", "0009_guide_valido_para_teste"),
    ]

    operations = [
        migrations.CreateModel(
            name="PlaybackConsent",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("token_hash", models.CharField(max_length=64, unique=True)),
                ("origins", models.JSONField(default=list)),
                ("text_version", models.PositiveSmallIntegerField(default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("expires_at", models.DateTimeField()),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("guide", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playback_consents", to="guides.guide")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playback_consents", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-created_at"]},
        ),
    ]
