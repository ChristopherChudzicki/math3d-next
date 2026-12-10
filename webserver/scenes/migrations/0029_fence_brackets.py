from django.db import migrations

from scenes.migrations._0029_brackets import fence_properties

BATCH = 500


def _migrate(item):
    return {**item, "properties": fence_properties(item["properties"])}


def forwards(apps, schema_editor):
    # MathLive can't pair a retyped `[` with a plain `]`. Legacy rows are
    # fenced by the translator when they are re-translated.
    Scene = apps.get_model("scenes", "Scene")
    changed = []
    scenes = Scene.objects.filter(is_legacy=False).only("id", "items")
    for scene in scenes.iterator(chunk_size=BATCH):
        items = [_migrate(item) for item in scene.items]
        if items != scene.items:
            scene.items = items
            changed.append(scene)
        if len(changed) == BATCH:
            Scene.objects.bulk_update(changed, ["items"])
            changed = []
    Scene.objects.bulk_update(changed, ["items"])


class Migration(migrations.Migration):
    dependencies = [("scenes", "0028_item_function_shape")]
    # The parser reads both forms alike, so there's nothing to undo.
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
