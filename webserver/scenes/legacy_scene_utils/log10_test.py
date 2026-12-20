import pytest

from scenes.legacy_scene_utils.log10 import rewrite
from scenes.legacy_scene_utils.translate import ItemMigrator


# The quotient can differ from mathjs's log10 in the last bit: ln(1000)/ln(10)
# is 2.9999999999999996, not 3. The owner accepted that (2026-12-19).
@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        (
            "-6\\log10\\left(y+1\\right)",
            "-6\\frac{\\ln\\left(y+1\\right)}{\\ln\\left(10\\right)}",
        ),
        (
            "\\log10\\left(\\left(x+1\\right)^2\\right)",
            "\\frac{\\ln\\left(\\left(x+1\\right)^2\\right)}{\\ln\\left(10\\right)}",
        ),
        (
            "\\log10(x)+\\log10\\ \\left(y\\right)",
            (
                "\\frac{\\ln(x)}{\\ln\\left(10\\right)}"
                "+\\frac{\\ln\\left(y\\right)}{\\ln\\left(10\\right)}"
            ),
        ),
        ("\\log10x", "\\log10x"),
    ],
)
def test_rewrite(latex, expected):
    assert rewrite(latex) == expected


def test_the_translator_rewrites_it():
    item = {"type": "VARIABLE", "name": "a", "value": "\\log10\\left(2.7\\right)"}
    translated = ItemMigrator().translate_item(item, "id").properties.model_dump()
    assert translated["value"]["rhs"] == (
        "\\frac{\\ln\\left(2.7\\right)}{\\ln\\left(10\\right)}"
    )
