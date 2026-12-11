import re

from django.db import migrations

BATCH = 500

UNIT_VECTOR = re.compile(r"\\unit([ijkxyz])(?![A-Za-z])")


def _rewrite(value):
    """``value`` with each ``\\uniti`` … ``\\unitz`` as ``\\hat{i}`` … ``\\hat{z}``."""
    if isinstance(value, str):
        return UNIT_VECTOR.sub(r"\\hat{\1}", value)
    if isinstance(value, list):
        return [_rewrite(v) for v in value]
    if isinstance(value, dict):
        return {key: _rewrite(v) for key, v in value.items()}
    return value


def forwards(apps, schema_editor):
    # Legacy rows are re-translated on each GET (api.get_scene), and the
    # translator never writes `\uniti`.
    Scene = apps.get_model("scenes", "Scene")
    changed = []
    scenes = Scene.objects.filter(is_legacy=False).only("id", "items")
    for scene in scenes.iterator(chunk_size=BATCH):
        items = _rewrite(scene.items)
        if items != scene.items:
            scene.items = items
            changed.append(scene)
        if len(changed) == BATCH:
            Scene.objects.bulk_update(changed, ["items"])
            changed = []
    Scene.objects.bulk_update(changed, ["items"])


class Migration(migrations.Migration):
    dependencies = [("scenes", "0029_fence_brackets")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
