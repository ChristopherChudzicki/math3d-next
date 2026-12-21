"""
Lets the CLI's OAuth client also ask for `scenes:read`, which lists the
user's scenes (ADR-0013).
"""

from django.db import migrations

CLIENT_ID = "math3d-cli"
WRITE = "scenes:write"
READ = "scenes:read"


def set_scopes(*scopes):
    def forwards(apps, schema_editor):
        Client = apps.get_model("allauth_idp_oidc", "Client")
        # allauth stores a client's scopes one to a line.
        Client.objects.filter(id=CLIENT_ID).update(scopes="\n".join(scopes))

    return forwards


class Migration(migrations.Migration):
    dependencies = [
        ("authentication", "0010_cli_oauth_client"),
    ]

    operations = [
        migrations.RunPython(set_scopes(WRITE, READ), set_scopes(WRITE)),
    ]
