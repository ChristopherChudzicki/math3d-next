from urllib.parse import urlencode

import pytest
from django.test import Client

from authentication.factories import CustomUserFactory
from authentication.oauth_server import CLI_CLIENT_ID, SCENES_WRITE_SCOPE
from scenes.tests.data import default_scene

DEVICE_CODE_URL = "/identity/o/api/device/code"
TOKEN_URL = "/identity/o/api/token"
REVOKE_URL = "/identity/o/api/revoke"
APPROVAL_URL = "/identity/o/device"
SCENES_URL = "/v1/scenes/"
DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code"


@pytest.fixture(autouse=True)
def _no_poll_interval(settings):
    """allauth answers `slow_down` to a poll sooner than this after the last."""
    settings.IDP_OIDC_DEVICE_CODE_INTERVAL = 0


def _post_form(client: Client, url: str, data: dict):
    """As a browser form or an OAuth client posts; the test client's default
    is multipart, which the OAuth endpoints refuse."""
    return client.post(
        url, urlencode(data), content_type="application/x-www-form-urlencoded"
    )


def _cli() -> Client:
    """The CLI's side of the flow: no cookies, so no CSRF token to send."""
    return Client(enforce_csrf_checks=True)


def _start_device_flow() -> dict:
    response = _post_form(
        _cli(),
        DEVICE_CODE_URL,
        {"client_id": CLI_CLIENT_ID, "scope": SCENES_WRITE_SCOPE},
    )
    assert response.status_code == 200
    return response.json()


def _answer(browser: Client, user_code: str, action: str):
    """Load the approval page as a browser would, then submit its form."""
    url = f"{APPROVAL_URL}?code={user_code}"
    page = browser.get(url)
    assert page.status_code == 200
    return _post_form(
        browser,
        url,
        {"action": action, "csrfmiddlewaretoken": page.context["csrf_token"]},
    )


def _poll(device_code: str):
    return _post_form(
        _cli(),
        TOKEN_URL,
        {
            "grant_type": DEVICE_GRANT,
            "client_id": CLI_CLIENT_ID,
            "device_code": device_code,
        },
    )


def _create_scene(access_token: str):
    data = default_scene()
    return _cli().post(
        SCENES_URL,
        data={"items": data["items"], "itemOrder": data["itemOrder"]},
        content_type="application/json",
        headers={"Authorization": f"Bearer {access_token}"},
    )


@pytest.mark.django_db
def test_device_flow_issues_tokens_that_act_as_the_approver():
    me = CustomUserFactory.create()
    device = _start_device_flow()
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(me)

    assert _poll(device["device_code"]).json()["error"] == "authorization_pending"
    assert _answer(browser, device["user_code"], "confirm").status_code == 200

    tokens = _poll(device["device_code"]).json()
    assert tokens["scope"] == SCENES_WRITE_SCOPE
    assert _create_scene(tokens["access_token"]).json()["author"] == me.id

    refreshed = _post_form(
        _cli(),
        TOKEN_URL,
        {
            "grant_type": "refresh_token",
            "client_id": CLI_CLIENT_ID,
            "refresh_token": tokens["refresh_token"],
        },
    ).json()
    assert _create_scene(refreshed["access_token"]).json()["author"] == me.id


@pytest.mark.django_db
def test_denying_the_code_issues_no_token():
    device = _start_device_flow()
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(CustomUserFactory.create())
    _answer(browser, device["user_code"], "deny")
    assert _poll(device["device_code"]).json()["error"] == "access_denied"


@pytest.mark.django_db
def test_approval_without_a_csrf_token_is_refused():
    device = _start_device_flow()
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(CustomUserFactory.create())
    response = _post_form(
        browser, f"{APPROVAL_URL}?code={device['user_code']}", {"action": "confirm"}
    )
    assert response.status_code == 403
    assert _poll(device["device_code"]).json()["error"] == "authorization_pending"


@pytest.mark.django_db
def test_approval_page_sends_a_signed_out_visitor_to_sign_in(settings):
    device = _start_device_flow()
    response = Client().get(APPROVAL_URL, {"code": device["user_code"]})
    assert response.status_code == 302
    assert response["Location"].startswith(settings.LOGIN_URL)


@pytest.mark.django_db
def test_revoking_the_refresh_token_ends_the_login():
    """What the CLI's logout does: its access tokens stop working too."""
    me = CustomUserFactory.create()
    device = _start_device_flow()
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(me)
    _answer(browser, device["user_code"], "confirm")
    tokens = _poll(device["device_code"]).json()

    revoked = _post_form(
        _cli(),
        REVOKE_URL,
        {"client_id": CLI_CLIENT_ID, "token": tokens["refresh_token"]},
    )
    assert revoked.status_code == 200
    assert _create_scene(tokens["access_token"]).status_code == 401


@pytest.mark.parametrize(
    "path",
    [
        "/identity/o/authorize",
        "/identity/o/api/clients",
        "/identity/o/api/userinfo",
        "/.well-known/openid-configuration",
    ],
)
def test_only_the_device_flow_is_mounted(path):
    assert Client().get(path).status_code == 404
