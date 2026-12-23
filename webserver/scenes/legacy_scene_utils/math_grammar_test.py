import pytest

from scenes.legacy_scene_utils.math_grammar import (
    dot_stars,
    fence_pairs,
    rewrite_scene,
    strip_spaces,
)


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        # Beside an operator or a bracket, and before a command.
        ("a + b= \\left( c \\right) \\cdot d", "a+b=\\left(c\\right)\\cdot d"),
        # At either end of the text, a tab or line break too.
        (" 2\\pi \t\n", "2\\pi"),
        # `e` alone is a name, not a number's exponent.
        ("e - x", "e-x"),
        # One space is enough before a letter.
        ("\\pi  r", "\\pi r"),
        (
            "\\text{a, b}+\\max\\left(c, d\\right)",
            "\\text{a, b}+\\max\\left(c,d\\right)",
        ),
        # An escaped brace doesn't end the text.
        ("\\text{a\\{b, c\\}}+\\pi +1", "\\text{a\\{b, c\\}}+\\pi+1"),
    ],
)
def test_strips_spaces(latex, expected):
    assert strip_spaces(latex) == expected


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        # A letter after `\cdot` would join its name without the space.
        ("2*x", "2\\cdot x"),
        ("x*2", "x\\cdot2"),
        ("\\pi*\\theta", "\\pi\\cdot\\theta"),
        (
            "\\left(a\\right)*\\left(b\\right)",
            "\\left(a\\right)\\cdot\\left(b\\right)",
        ),
        ("\\text{a*b}*c", "\\text{a*b}\\cdot c"),
    ],
)
def test_writes_each_star_as_cdot(latex, expected):
    assert dot_stars(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        # After a command, a letter would join its name and a digit, `.` or
        # script could read differently.
        "\\pi r",
        "\\pi 2",
        "\\pi .5",
        "\\alpha _1",
        "\\alpha ^2",
        # A script after a comma.
        "\\left[a, _b\\right]",
        # Between two names or numbers, where it separates them.
        "x y",
        "2 x",
        # An escaped space, and a space after one.
        "a\\ +b",
        "a\\  b",
        # Joined, this would be the one name `x_\pi` and the exponent `\hat`.
        "x_ \\pi^ \\hat{y}",
        # Joined, this would read as the number `2e-3`.
        "2e - 3",
        # Joined, this would read as the elementwise `2 ./ x`.
        "2. /x",
        # A `cases` cell, as MathLive writes it.
        "\\begin{cases}\\pi & x>0\\\\ 2 & \\text{otherwise}\\end{cases}",
    ],
)
def test_keeps_spaces(latex):
    assert strip_spaces(latex) == latex


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("f(x)", "f\\left(x\\right)"),
        ("g((a)b)", "g\\left(\\left(a\\right)b\\right)"),
        # A group that opens and closes inside the pair.
        ("(a^{2}\\left[b\\right])", "\\left(a^{2}\\left[b\\right]\\right)"),
        # Within one brace group, fence or cell.
        ("\\frac{(a)}{b}", "\\frac{\\left(a\\right)}{b}"),
        (
            "\\begin{cases}(a)&x<0\\\\(b)&x>0\\end{cases}",
            "\\begin{cases}\\left(a\\right)&x<0\\\\\\left(b\\right)&x>0\\end{cases}",
        ),
        # The unmatched `(` is kept; the pair inside it is fenced.
        ("((a)", "(\\left(a\\right)"),
        # Unbalanced braces, which the paren fence leaves alone.
        ("{(a)", "{\\left(a\\right)"),
        ("}(a)", "}\\left(a\\right)"),
        # An escaped brace as a fence's delimiter opens no brace group.
        ("(\\left\\{a\\right.)", "\\left(\\left\\{a\\right.\\right)"),
    ],
)
def test_fences_plain_pairs(latex, expected):
    assert fence_pairs(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        "f\\left(x\\right)",
        # Split across braces, a fence, a cell or an environment.
        "\\frac{(a}{b)}",
        "(a\\left[b)\\right]",
        "(a&b)",
        "(a\\\\b)",
        "\\begin{cases}(a\\end{cases})",
        # An arrow is a command, not a fence that would end the brace group.
        "(a{\\rightarrow b)}",
        # Escaped.
        "\\(a\\)",
        "\\text{if (a)}",
        ")a(",
    ],
)
def test_leaves_other_parentheses(latex):
    assert fence_pairs(latex) == latex


def test_rewrites_left_sides_and_parameters_and_no_plain_text():
    properties = {
        "description": "f(a, b)",
        "value": {"type": "assignment", "lhs": "f(a, b)", "rhs": "g(a, b)"},
        "expr": {"type": "function", "params": ["\\theta ", "t"], "rhs": "h(t, t)"},
    }
    [item] = rewrite_scene([{"id": "id", "type": "POINT", "properties": properties}])
    assert item["properties"] == {
        "description": "f(a, b)",
        "value": {
            "type": "assignment",
            "lhs": "f\\left(a,b\\right)",
            "rhs": "g\\left(a,b\\right)",
        },
        "expr": {
            "type": "function",
            "params": ["\\theta", "t"],
            "rhs": "h\\left(t,t\\right)",
        },
    }
