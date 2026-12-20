"""
Creates the table behind settings.CACHES. allauth keeps a device flow's codes
in the cache, so the cache has to be one every worker process shares.
"""

from django.core.management import call_command
from django.db import migrations

TABLE = "django_cache"


def create_cache_table(apps, schema_editor):
    call_command("createcachetable", TABLE, database=schema_editor.connection.alias)


def drop_cache_table(apps, schema_editor):
    schema_editor.execute(f"DROP TABLE IF EXISTS {TABLE}")


class Migration(migrations.Migration):
    dependencies = [
        ("authentication", "0008_remove_customuser_public_nickname"),
    ]

    operations = [
        migrations.RunPython(create_cache_table, drop_cache_table),
    ]
