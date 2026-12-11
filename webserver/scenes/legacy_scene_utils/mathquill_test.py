import pytest

from scenes.legacy_scene_utils.mathquill import rewrite


@pytest.mark.parametrize(
    ("legacy", "expected"),
    [
        # A letter or digit after a word rejoins it, called or not.
        (
            "\\operatorname{norm}alize\\left(v\\right)",
            "normalize\\left(v\\right)",
        ),
        ("\\operatorname{div}2", "div2"),
        # `re` and `im` after a letter rejoin it, even when called.
        ("squa\\operatorname{re}\\left(x\\right)", "square\\left(x\\right)"),
        ("\\operatorname{re}\\left(p\\right)", "\\operatorname{re}\\left(p\\right)"),
        # Any word after a letter is part of a name, unless it's called.
        ("planeU\\operatorname{norm}", "planeUnorm"),
        (
            "x\\operatorname{abs}\\left(y\\right)",
            "x\\operatorname{abs}\\left(y\\right)",
        ),
        # A command's last letter isn't part of the word.
        ("\\cdot\\operatorname{re}c", "\\cdot rec"),
        ("\\cdot\\operatorname{norm}", "\\cdot\\operatorname{norm}"),
        # A name that runs on after its subscript keeps running on.
        ("d_1f\\left(x\\right)", "d_{1f}\\left(x\\right)"),
        ("x_{1}y", "x_{1y}"),
        ("x_1+y_{12}", "x_1+y_{12}"),
        # Joining `y` to `\alpha` would make `\alphay`.
        ("x_{\\alpha}y", "x_{\\alpha}y"),
        (
            "\\cos\\left(\\overline{\\alpha}\\right)",
            "\\cos\\left(\\bar{\\alpha}\\right)",
        ),
    ],
)
def test_rewrite(legacy, expected):
    assert rewrite(legacy) == expected
