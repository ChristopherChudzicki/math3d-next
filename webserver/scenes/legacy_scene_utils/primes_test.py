import pytest

from scenes.legacy_scene_utils.primes import rewrite
from scenes.legacy_scene_utils.translate import ItemMigrator

XYZ = ("x", "y", "z")


@pytest.mark.parametrize(
    ("latex", "params", "expected"),
    [
        ("1'", (), "1"),
        ("\\frac{z}{3'}", (), "\\frac{z}{3}"),
        ("\\cdot3'", (), "\\cdot3"),
        ("1.5'", (), "1.5"),
        # After a cases row break.
        ("1\\\\3'", (), "1\\\\3"),
        # A name's digit.
        ("x_1'", (), "x_1'"),
        ("\\alpha2'", (), "\\alpha2'"),
        # Dropping it would join the digits.
        ("1'2", (), "1'2"),
        ("\\sin\\left(z'\\right)", XYZ, "\\sin\\left(z\\right)"),
        ("\\theta'", ("\\theta",), "\\theta"),
        ("xz'", XYZ, "xz'"),
        ("z'\\left(t\\right)", XYZ, "z'\\left(t\\right)"),
        ("\\left(z\\right)'", XYZ, "\\left(z\\right)'"),
    ],
)
def test_rewrite(latex, params, expected):
    assert rewrite(latex, params) == expected


@pytest.mark.parametrize(
    ("item", "key", "expected"),
    [
        (
            {"type": "EXPLICIT_SURFACE", "expr": "_f(x,y)=\\sin\\left(y'\\right)"},
            "expr",
            "\\sin\\left(y\\right)",
        ),
        # A definition's parameter could be a matrix.
        ({"type": "VARIABLE", "name": "f(x)", "value": "x'"}, "value", "x'"),
    ],
)
def test_only_an_item_functions_params(item, key, expected):
    translated = ItemMigrator().translate_item(item, "id")
    assert getattr(translated.properties, key).rhs == expected
