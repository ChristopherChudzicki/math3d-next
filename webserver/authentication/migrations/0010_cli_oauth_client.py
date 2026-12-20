"""
Registers the CLI with this app's OAuth server (ADR-0013): a public client,
since a CLI can't keep a secret, that may use the device flow and refresh its
tokens, for the one scope the scene endpoints accept.
"""

from django.db import migrations

CLIENT_ID = "math3d-cli"
SCOPE = "scenes:write"
GRANT_TYPES = "urn:ietf:params:oauth:grant-type:device_code\nrefresh_token"


def create_client(apps, schema_editor):
    Client = apps.get_model("allauth_idp_oidc", "Client")
    Client.objects.update_or_create(
        id=CLIENT_ID,
        defaults={
            "name": "Math3d CLI",
            "type": "public",
            "grant_types": GRANT_TYPES,
            "scopes": SCOPE,
        },
    )


def delete_client(apps, schema_editor):
    Client = apps.get_model("allauth_idp_oidc", "Client")
    Client.objects.filter(id=CLIENT_ID).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("authentication", "0009_cache_table"),
        ("allauth_idp_oidc", "0003_client_allow_uri_wildcards"),
    ]

    operations = [
        migrations.RunPython(create_client, delete_client),
    ]
