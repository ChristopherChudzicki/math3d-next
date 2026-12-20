"""This app as an OAuth server, for the CLI (ADR-0013).

Only the device flow is mounted: the CLI asks for a code, a signed-in person
approves it in a browser, and the CLI polls for its tokens. `allauth.idp.urls`
would also mount the authorization-code flow, client registration and OpenID
discovery, none of which the CLI uses.
"""

from allauth.idp.oidc import views
from django.urls import include, path

CLI_CLIENT_ID = "math3d-cli"
# The one scope: create scenes as the user, and update the user's scenes.
SCENES_WRITE_SCOPE = "scenes:write"

# allauth reverses these names under the `idp:oidc` namespace.
_oidc_urlpatterns = [
    path("identity/o/device", views.device_authorization, name="device_authorization"),
    path("identity/o/api/device/code", views.device_code, name="device_code"),
    path("identity/o/api/token", views.token, name="token"),
    path("identity/o/api/revoke", views.revoke, name="revoke"),
]

urlpatterns = [
    path("", include((_oidc_urlpatterns, "oidc"))),
]
