# Rotas do mÃ³dulo: relacionam os caminhos HTTP Ã s views; os prefixos sÃ£o compostos pelas URLs centrais da aplicaÃ§Ã£o.
# DependÃªncia: infraestrutura do framework para inicializar ou administrar a aplicaÃ§Ã£o.
from django.contrib import admin
# DependÃªncia: registro e composiÃ§Ã£o das rotas HTTP.
from django.urls import path, include
# DependÃªncia: acesso Ã s configuraÃ§Ãµes carregadas no servidor.
from django.conf import settings
# DependÃªncia: acesso Ã s configuraÃ§Ãµes carregadas no servidor.
from .release import ReleaseInfoView
from guides.public_demo import PublicDemoView, PublicPlanView
from guides.playback_consent import PlaybackConsentCreateView, PlaybackConsentValidateView, PlaybackConsentRevokeView, PlaybackConsentListRevokeView, PlaybackConsentTokenRevokeView, PlaybackConsentOriginRevokeView

# list: contratos de caminhos HTTP; mudar sua ordem pode alterar a resoluÃ§Ã£o de rotas.
urlpatterns = [
    path('api/system/version/',ReleaseInfoView.as_view()),
    path('api/public/demo/', PublicDemoView.as_view(), name='public_demo'),
    path('api/public/plan/', PublicPlanView.as_view(), name='public_plan'),
    path('api/guides/<int:guide_id>/playback-consents/', PlaybackConsentCreateView.as_view(), name='playback-consent-create'),
    path('api/playback-consents/validate/', PlaybackConsentValidateView.as_view(), name='playback-consent-validate'),
    path('api/playback-consents/revoke/', PlaybackConsentTokenRevokeView.as_view(), name='playback-consent-token-revoke'),
    path('api/playback-consents/revoke-origin/', PlaybackConsentOriginRevokeView.as_view(), name='playback-consent-origin-revoke'),
    path('api/playback-consents/', PlaybackConsentListRevokeView.as_view(), name='playback-consent-list-revoke'),
    path('api/playback-consents/<int:consent_id>/revoke/', PlaybackConsentRevokeView.as_view(), name='playback-consent-revoke'),
    path("admin/", admin.site.urls),
    path("api/manuals/", include("manuals.urls")),
    path("api/auth/", include("accounts.urls")),
    path("api/trainings/", include("trainings.urls")),
    path("api/guides/", include("guides.urls")),
    path("api/workspaces/", include("guides.workspace_urls")),
    path("api/", include("ai.urls")),
]
