from .training_consent import TrainingConsentView
from .notifications import NotificationListView, NotificationReadView
from .onboarding import OnboardingView
# Rotas do módulo: relacionam os caminhos HTTP às views; os prefixos são compostos pelas URLs centrais da aplicação.
# Dependência: contratos e funções do módulo .account_settings reutilizados neste fluxo.
from .account_settings import AvatarView, ProfileView, SecurityView, RevokeOtherSessionsView
# Dependência: contratos e funções do módulo .sessions reutilizados neste fluxo.
from .sessions import AccountRefreshView, ExtensionSessionView, LogoutView
# Dependência: contratos e funções do módulo .google_auth reutilizados neste fluxo.
from .google_auth import GoogleConfigView, GoogleChallengeView, GoogleLoginView, GoogleLinkView
# Dependência: registro e composição das rotas HTTP.
from django.urls import path
from .support import SupportReportView
from .password_reset import PasswordResetRequestView, PasswordResetConfirmView
# Dependência: validação, emissão e renovação dos tokens JWT.
from rest_framework_simplejwt.views import TokenRefreshView
# Dependência: contratos e funções do módulo .views reutilizados neste fluxo.
from .views import CustomLoginView, RegisterView, MeView, UserSettingsView

# list: contratos de caminhos HTTP; mudar sua ordem pode alterar a resolução de rotas.
urlpatterns = [
    path("support/reports/", SupportReportView.as_view()),
    path("training-consent/", TrainingConsentView.as_view()),
    path('onboarding/',OnboardingView.as_view()),
    path("notifications/", NotificationListView.as_view()),
    path("notifications/read-all/", NotificationReadView.as_view()),
    path("notifications/<int:pk>/read/", NotificationReadView.as_view()),
    path("profile/avatar/", AvatarView.as_view()),
    path("profile/", ProfileView.as_view()),
    path("password/", SecurityView.as_view()),
    path("password/reset/", PasswordResetRequestView.as_view(), name="password_reset"),
    path("password/reset/confirm/", PasswordResetConfirmView.as_view(), name="password_reset_confirm"),
    path("sessions/revoke/", RevokeOtherSessionsView.as_view()),
    path("google/config/", GoogleConfigView.as_view()),
    path("google/challenge/", GoogleChallengeView.as_view()),
    path("google/login/", GoogleLoginView.as_view()),
    path("google/link/", GoogleLinkView.as_view()),
    path("login/", CustomLoginView.as_view(), name="token_obtain_pair"),
    path("extension-session/", ExtensionSessionView.as_view()),
    path("logout/", LogoutView.as_view()),
    path("refresh/", AccountRefreshView.as_view(), name="token_refresh"),
    path("register/", RegisterView.as_view(), name="auth_register"),
    path("me/", MeView.as_view(), name="auth_me"),
    path("settings/", UserSettingsView.as_view(), name="user_settings"),
]
