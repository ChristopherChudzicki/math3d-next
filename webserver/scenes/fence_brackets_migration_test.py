from importlib import import_module

import pytest
from django.apps import apps

from scenes.factories import SceneFactory
from scenes.models import Scene

migration = import_module("scenes.migrations.0029_fence_brackets")


def _point(coords: str) -> dict:
    return {
        "id": "p",
        "type": "POINT",
        "properties": {"coords": coords, "description": "[1,2,3]"},
    }


def _stored(items: list, is_legacy=False) -> Scene:
    scene = SceneFactory.create()
    # Bypasses the items validator, which wants every point property.
    Scene.objects.filter(pk=scene.pk).update(items=items, is_legacy=is_legacy)
    return scene


@pytest.mark.django_db
def test_forwards_fences_native_scenes_only():
    native = _stored([_point("[1,2,3]")])
    legacy = _stored([_point("[1,2,3]")], is_legacy=True)

    migration.forwards(apps, None)

    assert Scene.objects.get(pk=native.pk).items == [_point("\\left[1,2,3\\right]")]
    assert Scene.objects.get(pk=legacy.pk).items == [_point("[1,2,3]")]


@pytest.mark.django_db
def test_forwards_saves_every_batch(monkeypatch):
    monkeypatch.setattr(migration, "BATCH", 1)
    scenes = [_stored([_point("[1,2,3]")]) for _ in range(2)]

    migration.forwards(apps, None)

    for scene in scenes:
        assert Scene.objects.get(pk=scene.pk).items == [_point("\\left[1,2,3\\right]")]


@pytest.mark.django_db
def test_forwards_fences_each_kind_of_stored_value_and_keeps_a_row_gap():
    piecewise = "\\begin{cases}[t,t]&t<0\\\\[4pt][0,0]&t>0\\end{cases}"
    properties = {
        "coords": "[1,2,3]",
        "value": {"type": "assignment", "lhs": "a", "rhs": "[1,2]"},
        "expr": {"type": "function", "params": ["t"], "rhs": piecewise},
        "domain": {"type": "array", "items": [{"type": "expr", "expr": "[0,1]"}]},
        "range": {"type": "array", "items": ["[0,1]"]},
    }
    scene = _stored([{"id": "i", "type": "VARIABLE", "properties": properties}])

    migration.forwards(apps, None)

    fenced = (
        "\\begin{cases}\\left[t,t\\right]&t<0\\\\[4pt]\\left[0,0\\right]&t>0"
        "\\end{cases}"
    )
    assert Scene.objects.get(pk=scene.pk).items[0]["properties"] == {
        "coords": "\\left[1,2,3\\right]",
        "value": {"type": "assignment", "lhs": "a", "rhs": "\\left[1,2\\right]"},
        "expr": {"type": "function", "params": ["t"], "rhs": fenced},
        "domain": {
            "type": "array",
            "items": [{"type": "expr", "expr": "\\left[0,1\\right]"}],
        },
        "range": {"type": "array", "items": ["\\left[0,1\\right]"]},
    }
