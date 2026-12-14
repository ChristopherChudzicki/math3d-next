import pytest

from scenes.legacy_scene_utils.parens import fence, fence_properties


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("\\sin((a))", "\\sin\\left(\\left(a\\right)\\right)"),
        ("x^(2)", "x^{\\left(2\\right)}"),
        ("x^ (2)", "x^ {\\left(2\\right)}"),
        ("\\left[(a)\\right]", "\\left[\\left(a\\right)\\right]"),
        # Within one cell.
        (
            "\\begin{cases}(a)&x<0\\end{cases}",
            "\\begin{cases}\\left(a\\right)&x<0\\end{cases}",
        ),
        # The unmatched `(` is kept; the pair inside it is fenced.
        ("((a)", "(\\left(a\\right)"),
        # A stored fence pairs as the parser pairs it.
        ("(a\\left(b)\\right)", "\\left(a\\left(b\\right)\\right)"),
        ("x^\\left(2\\right)", "x^{\\left(2\\right)}"),
        # Re-pairing would leave the stored `\left(` unfenced, so it is kept.
        ("\\left(a(b\\right)(c)", "\\left(a(b\\right)\\left(c\\right)"),
    ],
)
def test_fences_plain_parentheses(latex, expected):
    assert fence(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        # Closed by another bracket.
        "(a,b]",
        # Split across braces, a cell or an environment.
        "\\frac{(a}{b)}",
        "(a&b)",
        "\\begin{cases}(a\\end{cases})",
        # In text.
        "\\text{f(x)}",
        "\\textbf{(a)}",
        # Re-pairing would leave the stored `\left(` unfenced.
        "\\left(a(b\\right)",
        # Unbalanced braces or fences, so no pair is fenced.
        "{(a)",
        "\\left[(a)",
    ],
)
def test_keeps_text_as_written(latex):
    assert fence(latex) == latex


def test_fences_values_but_not_a_definitions_left_side():
    properties = {"value": {"type": "assignment", "lhs": "f(x)", "rhs": "(x)"}}
    assert fence_properties(properties) == {
        "value": {"type": "assignment", "lhs": "f(x)", "rhs": "\\left(x\\right)"}
    }
