import pytest

from scenes.legacy_scene_utils.subscripts import rewrite
from scenes.legacy_scene_utils.symbols import MAX_DEPTH


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        # What follows the name leaves the subscript, as React read it.
        ("r_{2\\left(t\\right)}", "r_{2}\\left(t\\right)"),
        ("\\left[v_{1,v}_2\\right]", "\\left[v_{1},v_2\\right]"),
        ("m_{scalar-0.05}", "m_{scalar}-0.05"),
        # A `}` before only a fence's right side reads the same either way.
        ("r_{2\\left(t^{2}\\right)}", "r_{2}\\left(t^{2}\\right)"),
        # A command keeps its space before a letter.
        ("e_{3\\cdot}U", "e_{3}\\cdot U"),
        # On a Greek letter's subscript too.
        ("\\mu_{0\\cdot}\\rho", "\\mu_{0}\\cdot\\rho"),
        # React's name ended at a space; the parser's reads on.
        ("p_{1\\ F}\\left(x\\right)", "p_{1}\\ F\\left(x\\right)"),
        ("x_{a_{b\\ c}}", "x_{a}_{b}\\ c"),
        # Subscripts in what leaves are rewritten too, and a name runs on
        # after its subscript, as it did in React.
        ("k_{a+k_{b,c}}", "k_{a}+k_{b},c"),
        ("x_{a_{b+1}}", "x_{a}_{b}+1"),
        ("x_{1+y_2z}", "x_{1}+y_{2z}"),
        # Text after a nested subscript joins it.
        ("C_{EM_0sign}", "C_{EM_{0sign}}"),
        ("x_{a_{b}c}+1", "x_{a_{bc}}+1"),
        # React read a fraction as a division.
        ("p_{\\frac{1}{2}}", "p_{1}/2"),
        ("b_{\\frac{1}{l+1}}", "b_{1}/\\left(l+1\\right)"),
        ("p_{\\frac{1}{x_{2+y}}}", "p_{1}/\\left(x_{2}+y\\right)"),
    ],
)
def test_rewrites_a_subscript_the_parser_reads_otherwise(latex, expected):
    assert rewrite(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        "v_{\\theta x}",
        "c_{\\cos t}",
        "t_{\\operatorname{max}}",
        "v_{\\alpha_{\\beta}}",
        "v_{+}",
        "u_{1\\ \\ }",
        "\\sum _{n=1}^{5}n",
        # React read no name, so nothing reads as it did.
        "x_{+1}",
        # React closed the subscript at the first `}`: `x_a^(2+1)`.
        "x_{a^{2}+1}",
        "p_{\\frac{1}{x^{2}+1}}",
        # A fraction with more after it.
        "p_{\\frac{1}{2}x}",
        # Unclosed.
        "x_{1,x",
    ],
)
def test_keeps_a_subscript(latex):
    assert rewrite(latex) == latex


def test_reads_a_run_of_fence_sides_in_linear_time():
    kept = "x_{a{b}" + "\\right\\a" * 300 + "+}"
    assert rewrite(kept) == kept
    sides = "\\right{\\right}" * 8000
    assert rewrite("x_{a{}" + sides + "}") == "x_{a}{}" + sides


@pytest.mark.parametrize(
    "latex",
    ["x_{" + "a_" * 1000 + "a}", "x_{a" + "_{b}" * 1000 + "+1}"],
)
def test_keeps_a_name_with_more_subscripts_than_the_cap(latex):
    # A limit, not a goal: React read the name, as it read a shorter one.
    assert rewrite(latex) == latex


def _nested(depth: int) -> str:
    return "x_{" + "a_{" * depth + "b+1" + "}" * (depth + 1)


def test_keeps_a_subscript_nested_past_the_depth_cap():
    # A limit, not a goal: React read this one as it read the shallower one.
    assert rewrite(_nested(MAX_DEPTH)) == "x" + "_{a}" * MAX_DEPTH + "_{b}+1"
    assert rewrite(_nested(MAX_DEPTH + 1)) == _nested(MAX_DEPTH + 1)
