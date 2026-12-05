from importlib import import_module

import pytest
from django.apps import apps

from scenes.factories import SceneFactory
from scenes.models import Scene

migration = import_module("scenes.migrations.0028_item_function_shape")


def _old(rhs: str, params=("x", "y")) -> dict:
    return {
        "type": "function-assignment",
        "name": "_f",
        "params": list(params),
        "rhs": rhs,
    }


def _new(rhs: str, params=("x", "y")) -> dict:
    return {"type": "function", "params": list(params), "rhs": rhs}


def _surface(expr, domain) -> dict:
    return {
        "id": "s",
        "type": "EXPLICIT_SURFACE",
        "properties": {"expr": expr, "domain": domain},
    }


_POINT = {
    "id": "p",
    "type": "POINT",
    "properties": {"coords": "A=\\left[1,2,3\\right]"},
}


def _stored(items: list) -> Scene:
    scene = SceneFactory.create()
    # Bypasses the items validator, which rejects `function-assignment`.
    Scene.objects.filter(pk=scene.pk).update(items=items)
    return scene


@pytest.mark.django_db
def test_forwards_drops_item_function_names_and_definitions_in_values():
    domain = {"type": "array", "items": [_old("[-5,5]", ["y"])]}
    scene = _stored([_surface(_old("z=x^2"), domain), _POINT])

    migration.forwards(apps, None)

    new_domain = {"type": "array", "items": [_new("[-5,5]", ["y"])]}
    point = {**_POINT, "properties": {"coords": "\\left[1,2,3\\right]"}}
    assert Scene.objects.get(pk=scene.pk).items == [
        _surface(_new("x^2"), new_domain),
        point,
    ]


@pytest.mark.django_db
def test_forwards_saves_every_batch(monkeypatch):
    monkeypatch.setattr(migration, "BATCH", 1)
    scenes = [
        _stored([_surface(_old("x^2"), {"type": "array", "items": []})])
        for _ in range(2)
    ]

    migration.forwards(apps, None)

    for scene in scenes:
        assert Scene.objects.get(pk=scene.pk).items[0]["properties"]["expr"] == _new(
            "x^2"
        )


@pytest.mark.django_db
def test_backwards_stores_function_assignment_named_f():
    domain = {"type": "array", "items": [_new("[-5,5]", ["y"])]}
    scene = _stored([_surface(_new("x^2"), domain)])

    migration.backwards(apps, None)

    properties = Scene.objects.get(pk=scene.pk).items[0]["properties"]
    assert properties["expr"] == _old("x^2")
    assert properties["domain"]["items"] == [_old("[-5,5]", ["y"])]
