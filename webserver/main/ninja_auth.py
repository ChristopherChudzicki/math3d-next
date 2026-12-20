from allauth.idp.oidc.contrib.ninja.security import TokenAuth
from django.conf import settings
from django.http import HttpRequest
from ninja.security import SessionAuth

from authentication.oauth_server import SCENES_WRITE_SCOPE

# django-ninja's cookie auth runs its own CSRF check, instantiating
# CsrfViewMiddleware directly (ninja/security/apikey.py) rather than reading
# MIDDLEWARE, so settings.py dropping the middleware never reaches these views.
session_auth = SessionAuth(csrf=not settings.DISABLE_CSRF)


class InvalidApiToken(Exception):
    """A request presented a bearer token that isn't valid for it."""


class ApiTokenAuth(TokenAuth):
    """
    A bearer token from this app's OAuth server (ADR-0013); sets request.user.

    A request with no bearer token is not this auth's to judge, so it gets
    None. A token that is unknown, expired or lacks the scope raises: allauth's
    None would send ninja on to the next auth, or let an `auth=None` handler
    run anonymously, and an expired login must not save a scene with no author.
    """

    openapi_type = "http"
    openapi_scheme = "bearer"

    def __call__(self, request: HttpRequest):
        scheme = request.headers.get("Authorization", "").partition(" ")[0]
        if scheme.lower() != "bearer":
            return None
        token = super().__call__(request)
        if token is None:
            raise InvalidApiToken
        return token


scenes_token_auth = ApiTokenAuth(scope=SCENES_WRITE_SCOPE)
