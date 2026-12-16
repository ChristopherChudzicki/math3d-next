import pytest

from scenes.legacy_scene_utils.primes import rewrite
from scenes.legacy_scene_utils.translate import ItemMigrator


@pytest.mark.parametrize(
    ("latex", "coordinates", "expected"),
    [
        ("1'", False, "1"),
        ("\\frac{z}{3'}", False, "\\frac{z}{3}"),
        ("\\cdot3'", False, "\\cdot3"),
        ("1.5'", False, "1.5"),
        # After a cases row break.
        ("1\\\\3'", False, "1\\\\3"),
        # A name's digit.
        ("x_1'", False, "x_1'"),
        ("\\alpha2'", False, "\\alpha2'"),
        ("\\alpha2'\\left(t\\right)", False, "\\alpha2'\\left(t\\right)"),
        # Minutes, not a prime.
        ("49\\degree12'52.2\"N", False, "49\\degree12'52.2\"N"),
        ("\\sin\\left(z'\\right)", True, "\\sin\\left(z\\right)"),
        ("xz'", True, "xz'"),
        ("z'\\left(t\\right)", True, "z'\\left(t\\right)"),
        ("\\left(z\\right)'", True, "\\left(z\\right)'"),
    ],
)
def test_rewrite(latex, coordinates, expected):
    assert rewrite(latex, coordinates=coordinates) == expected


@pytest.mark.parametrize(
    ("item_type", "key", "legacy", "expected"),
    [
        (
            "IMPLICIT_SURFACE",
            "lhs",
            "_f(x,y,z)=\\sin\\left(z'\\right)",
            "\\sin\\left(z\\right)",
        ),
        (
            "IMPLICIT_SURFACE",
            "rhs",
            "_f(x,y,z)=\\sin\\left(z'\\right)",
            "\\sin\\left(z\\right)",
        ),
        (
            "EXPLICIT_SURFACE",
            "expr",
            "_f(x,y)=\\sin\\left(y'\\right)",
            "\\sin\\left(y'\\right)",
        ),
    ],
)
def test_coordinates_only_in_an_implicit_surface(item_type, key, legacy, expected):
    translated = ItemMigrator().translate_item({"type": item_type, key: legacy}, "id")
    assert getattr(translated.properties, key).rhs == expected
