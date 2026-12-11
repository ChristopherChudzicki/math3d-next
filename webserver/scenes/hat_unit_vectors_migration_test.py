from importlib import import_module

import pytest
from django.apps import apps

from scenes.factories import SceneFactory
from scenes.models import Scene

migration = import_module("scenes.migrations.0030_hat_unit_vectors")


def _vector(components) -> dict:
    return {
        "id": "v",
        "type": "VECTOR",
        "properties": {"components": components, "description": "Vector"},
    }


def _stored(items: list, is_legacy=False) -> Scene:
    scene = SceneFactory.create()
    # Bypasses the items validator, which wants every vector property.
    Scene.objects.filter(pk=scene.pk).update(items=items, is_legacy=is_legacy)
    return scene


@pytest.mark.django_db
def test_forwards_rewrites_native_scenes_only():
    native = _stored([_vector("2\\uniti+\\unitk")])
    legacy = _stored([_vector("2\\uniti+\\unitk")], is_legacy=True)

    migration.forwards(apps, None)

    assert Scene.objects.get(pk=native.pk).items == [_vector("2\\hat{i}+\\hat{k}")]
    assert Scene.objects.get(pk=legacy.pk).items == [_vector("2\\uniti+\\unitk")]


@pytest.mark.django_db
def test_forwards_rewrites_nested_values_and_leaves_bare_names():
    expr = {"type": "function", "params": ["t"], "rhs": "t\\unitz+unitx"}
    scene = _stored([_vector({"type": "array", "items": [expr, "\\unity x"]})])

    migration.forwards(apps, None)

    assert Scene.objects.get(pk=scene.pk).items == [
        _vector(
            {
                "type": "array",
                "items": [
                    {**expr, "rhs": "t\\hat{z}+unitx"},
                    "\\hat{y} x",
                ],
            }
        )
    ]


@pytest.mark.django_db
def test_forwards_saves_every_batch(monkeypatch):
    monkeypatch.setattr(migration, "BATCH", 1)
    scenes = [_stored([_vector("\\unitj")]) for _ in range(2)]

    migration.forwards(apps, None)

    for scene in scenes:
        assert Scene.objects.get(pk=scene.pk).items == [_vector("\\hat{j}")]
