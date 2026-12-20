import pytest

from scenes.legacy_scene_utils.exponents import rewrite
from scenes.legacy_scene_utils.translate import ItemMigrator


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("x^32-x^2", "x^{32}-x^2"),
        ("\\log(n/10+1)^1.6+1", "\\log(n/10+1)^{1.6}+1"),
        ("x^12e-3", "x^{12e-3}"),
        # mathjs rejected `e+` without digits.
        ("x^12e+x", "x^12e+x"),
        # mathjs read a trailing `.` as part of the number.
        ("y^2.x^2", "y^{2.}x^2"),
        ("x^{32}", "x^{32}"),
        # A `.` before `/` is mathjs's element-wise division.
        ("x^12./y", "x^{12}./y"),
    ],
)
def test_rewrite(latex, expected):
    assert rewrite(latex) == expected


def test_rewrites_math_but_not_text():
    item = {"type": "POINT", "coords": "[x^32,0,0]", "label": "10^100"}
    translated = ItemMigrator().translate_item(item, "id").properties.model_dump()
    assert (translated["coords"], translated["label"]) == (
        "\\left[x^{32},0,0\\right]",
        "10^100",
    )
