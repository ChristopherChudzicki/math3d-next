import pytest

from scenes.legacy_scene_utils.scripts import rewrite, rewrite_properties


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("x_{a}_b", "x_{a_{b}}"),
        ("x_{a}_{b,c}", "x_{a_{b,c}}"),
        ("x_{a}_b_c", "x_{a_{b_{c}}}"),
        # The first exponent stays braced: the parser reads `e^((-a)^2)`.
        ("e^{-a}^2", "e^{{-a}^{2}}"),
        ("e^{a}^{b}+1", "e^{{a}^{b}}+1"),
        ("e^{a}^{b}^{c}", "e^{{a}^{{b}^{c}}}"),
        ("x^.5", "x^{.5}"),
        ("x^.5e-3", "x^{.5e-3}"),
        ("t^.25e^{-t}", "t^{.25}e^{-t}"),
    ],
)
def test_rewrites_scripts(latex, expected):
    assert rewrite(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        "x_{a}^{b}",
        # A command is not a subscript the parser reads.
        "x_{a}_\\alpha",
        # The parser reads `e^(a^(b^c))`; joining the first two would not.
        "e^{a}^b^c",
        # `!` binds to `b`; after a join it would bind to `a^b`.
        "x^{a}^b!",
        "x^.5e+x",
    ],
)
def test_keeps_text_as_written(latex):
    assert rewrite(latex) == latex


def test_rewrites_a_definitions_left_side():
    properties = {"value": {"type": "assignment", "lhs": "x_{a}_b", "rhs": "x_{a}_b+1"}}
    assert rewrite_properties(properties) == {
        "value": {"type": "assignment", "lhs": "x_{a_{b}}", "rhs": "x_{a_{b}}+1"}
    }
