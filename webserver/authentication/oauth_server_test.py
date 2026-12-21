from urllib.parse import urlencode

import pytest
from django.test import Client

from authentication.factories import CustomUserFactory
from authentication.oauth_server import (
    CLI_CLIENT_ID,
    SCENES_READ_SCOPE,
    SCENES_WRITE_SCOPE,
)
from scenes.tests.data import default_scene

DEVICE_CODE_URL = "/identity/o/api/device/code"
TOKEN_URL = "/identity/o/api/token"
REVOKE_URL = "/identity/o/api/revoke"
APPROVAL_URL = "/identity/o/device"
SCENES_URL = "/v1/scenes/"
MY_SCENES_URL = "/v1/me/scenes/"
DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code"
THIRTY_DAYS = 30 * 24 * 60 * 60
# What the CLI asks for.
CLI_SCOPES = {SCENES_WRITE_SCOPE, SCENES_READ_SCOPE}


@pytest.fixture(autouse=True)
def _no_poll_interval(settings):
    """allauth answers `slow_down` to a poll sooner than this after the last."""
    settings.IDP_OIDC_DEVICE_CODE_INTERVAL = 0


def _post_form(client: Client, url: str, data: dict):
    """As a browser form or an OAuth client posts; the test client's default
    is multipart, which the device-code endpoint refuses."""
    return client.post(
        url, urlencode(data), content_type="application/x-www-form-urlencoded"
    )


def _browser(user) -> Client:
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(user)
    return browser


def _cli_user():
    return CustomUserFactory.create(is_staff=True)


def _cli() -> Client:
    """The CLI's side of the flow: no cookies, so no CSRF token to send."""
    return Client(enforce_csrf_checks=True)


def _start_device_flow() -> dict:
    response = _post_form(
        _cli(),
        DEVICE_CODE_URL,
        {"client_id": CLI_CLIENT_ID, "scope": " ".join(CLI_SCOPES)},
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
    me = _cli_user()
    device = _start_device_flow()
    browser = _browser(me)

    assert _poll(device["device_code"]).json()["error"] == "authorization_pending"
    assert _answer(browser, device["user_code"], "confirm").status_code == 200

    tokens = _poll(device["device_code"]).json()
    assert set(tokens["scope"].split()) == CLI_SCOPES
    assert _create_scene(tokens["access_token"]).json()["author"] == me.id
    # allauth reads a missing or zero lifetime as "never expires", and then
    # leaves this field out.
    assert THIRTY_DAYS - 60 < tokens["refresh_expires_in"] <= THIRTY_DAYS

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
    # A refreshed token keeps both scopes; `scene list` needs the read one.
    listed = _cli().get(
        MY_SCENES_URL,
        headers={"Authorization": f"Bearer {refreshed['access_token']}"},
    )
    assert listed.status_code == 200
    # The CLI stores the new refresh token, taking the old one to be retired.
    assert refreshed["refresh_token"] != tokens["refresh_token"]


@pytest.mark.django_db
def test_approval_page_names_the_account_that_would_approve():
    me = _cli_user()
    device = _start_device_flow()
    page = _browser(me).get(f"{APPROVAL_URL}?code={device['user_code']}")
    assert me.email in page.text


@pytest.mark.django_db
def test_denying_the_code_issues_no_token():
    device = _start_device_flow()
    _answer(_browser(_cli_user()), device["user_code"], "deny")
    assert _poll(device["device_code"]).json()["error"] == "access_denied"


@pytest.mark.django_db
def test_approval_without_a_csrf_token_is_refused():
    device = _start_device_flow()
    response = _post_form(
        _browser(_cli_user()),
        f"{APPROVAL_URL}?code={device['user_code']}",
        {"action": "confirm"},
    )
    assert response.status_code == 403
    assert _poll(device["device_code"]).json()["error"] == "authorization_pending"


@pytest.mark.django_db
def test_approval_page_refuses_a_user_who_is_not_staff():
    device = _start_device_flow()
    # No CSRF check, which would refuse the POST before the staff check.
    browser = Client()
    browser.force_login(CustomUserFactory.create())
    url = f"{APPROVAL_URL}?code={device['user_code']}"

    assert browser.get(url).status_code == 403
    assert _post_form(browser, url, {"action": "confirm"}).status_code == 403
    assert _poll(device["device_code"]).json()["error"] == "authorization_pending"


def test_approval_page_sends_a_signed_out_visitor_to_sign_in(settings):
    response = Client().get(APPROVAL_URL)
    assert response.status_code == 302
    assert response["Location"].startswith(settings.LOGIN_URL)


@pytest.mark.django_db
def test_revoking_the_refresh_token_ends_the_login():
    """What the CLI's logout does: its access tokens stop working too."""
    device = _start_device_flow()
    _answer(_browser(_cli_user()), device["user_code"], "confirm")
    tokens = _poll(device["device_code"]).json()

    revoked = _post_form(
        _cli(),
        REVOKE_URL,
        {"client_id": CLI_CLIENT_ID, "token": tokens["refresh_token"]},
    )
    assert revoked.status_code == 200
    assert _create_scene(tokens["access_token"]).status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize("url", [DEVICE_CODE_URL, TOKEN_URL])
def test_the_resource_parameter_is_refused(url):
    """allauth answers this one, which is malformed, with a 500."""
    response = _post_form(_cli(), url, {"client_id": CLI_CLIENT_ID, "resource": "x"})
    assert response.status_code == 400


def test_the_authorization_code_flow_is_not_mounted():
    """As `allauth.idp.urls` would mount it, with the rest of its endpoints."""
    assert Client().get("/identity/o/authorize").status_code == 404
