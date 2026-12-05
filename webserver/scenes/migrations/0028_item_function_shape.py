from django.db import migrations

from scenes.legacy_scene_utils.definitions import rewrite_properties

BATCH = 500


def _map_item_functions(value, convert):
    """``value``, a stored property, with ``convert`` applied to each item
    function in it, alone or in an array."""
    if isinstance(value, dict) and value.get("type") == "array":
        return {
            **value,
            "items": [_map_item_functions(v, convert) for v in value["items"]],
        }
    if isinstance(value, dict):
        return convert(value)
    return value


def _to_function(value: dict) -> dict:
    """Stored as ``{type: "function", params, rhs}``. The app never read the
    name."""
    if value.get("type") != "function-assignment":
        return value
    return {"type": "function", "params": value["params"], "rhs": value["rhs"]}


def _to_function_assignment(value: dict) -> dict:
    if value.get("type") != "function":
        return value
    return {
        "type": "function-assignment",
        "name": "_f",
        "params": value["params"],
        "rhs": value["rhs"],
    }


def _migrate(item):
    properties = {
        k: _map_item_functions(v, _to_function) for k, v in item["properties"].items()
    }
    # The parser rejects a definition in a value; translated legacy scenes
    # hold some, such as a surface body `z=x^2`.
    properties, _ = rewrite_properties(properties)
    return {**item, "properties": properties}


def _unmigrate(item):
    properties = {
        k: _map_item_functions(v, _to_function_assignment)
        for k, v in item["properties"].items()
    }
    return {**item, "properties": properties}


def _apply(apps, migrate_item):
    Scene = apps.get_model("scenes", "Scene")
    changed = []
    for scene in Scene.objects.only("id", "items").iterator(chunk_size=BATCH):
        items = [migrate_item(item) for item in scene.items]
        if items != scene.items:
            scene.items = items
            changed.append(scene)
        if len(changed) == BATCH:
            Scene.objects.bulk_update(changed, ["items"])
            changed = []
    Scene.objects.bulk_update(changed, ["items"])


def forwards(apps, schema_editor):
    _apply(apps, _migrate)


def backwards(apps, schema_editor):
    # The definitions forwards removed stay removed.
    _apply(apps, _unmigrate)


class Migration(migrations.Migration):
    dependencies = [("scenes", "0027_mark_legacy_translations")]
    operations = [migrations.RunPython(forwards, backwards)]
