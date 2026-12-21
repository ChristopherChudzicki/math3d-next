from django.contrib.auth import logout
from django.http import HttpRequest
from django.middleware.csrf import get_token
from ninja import Router, Schema, Status

from main.ninja_auth import any_token_auth, session_auth

router = Router()


class UserSchema(Schema):
    id: int
    email: str


@router.get("/", response={200: UserSchema, 403: None}, auth=None)
def get_me(request: HttpRequest):
    # Seed the csrftoken cookie BEFORE the auth gate. The SPA relies on this GET
    # to obtain a CSRF token, and anonymous visitors need it most (to sign in).
    # With auth=session_auth the handler body never runs for anonymous requests,
    # so we seed here and gate manually (403, which the SPA already handles).
    get_token(request)
    # Sets request.user from a bearer token and raises on a bad one.
    any_token_auth(request)
    if not request.user.is_authenticated:
        return Status(403, None)
    return Status(200, request.user)


@router.delete("/", response={204: None}, auth=session_auth)
def delete_me(request: HttpRequest):
    user = request.user
    logout(request)
    user.delete()
    return Status(204, None)
