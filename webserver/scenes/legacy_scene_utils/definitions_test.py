import pytest

from scenes.legacy_scene_utils.definitions import rewrite, rewrite_properties


@pytest.mark.parametrize(
    ("latex", "expected", "removed"),
    [
        ("z=x^2+y^2", "x^2+y^2", ["z="]),
        ("z\\ =\\ \\frac{x}{5}", "\\frac{x}{5}", ["z\\ ="]),
        ("h\\left(x,y\\right)=x^2", "x^2", ["h\\left(x,y\\right)="]),
        ("e_x\\left(t=0\\right)+1", "e_x\\left(0\\right)+1", ["t="]),
        (
            "\\left[x=1-4t,\\ y=2t,z=-6t\\right]",
            "\\left[1-4t,\\ 2t,-6t\\right]",
            ["x=", "y=", "z="],
        ),
        ("a=b=3", "3", ["a=", "b="]),
        ("x_{min}=3", "3", ["x_{min}="]),
        ("\\theta=\\pi", "\\pi", ["\\theta="]),
        ("eθ=1", "1", ["eθ="]),
    ],
)
def test_removes_a_definition_and_keeps_its_value(latex, expected, removed):
    assert rewrite(latex) == (expected, removed)


@pytest.mark.parametrize(
    "latex",
    [
        "a==b",
        "a<=b",
        # Not a name, so not a definition.
        "2x=3",
        # A subscript's braces are not a bracket.
        "a_{b=1}+2",
        # Unbalanced, so the reading is unclear.
        "f\\left(t=0",
        "t=0)",
    ],
)
def test_keeps_text_without_a_definition(latex):
    assert rewrite(latex) == (latex, [])


def test_rewrites_the_math_in_properties_but_not_a_left_side_or_text():
    properties = {
        "description": "z=1",
        "coords": "A=\\left[1,2,3\\right]",
        "value": {"type": "assignment", "lhs": "a", "rhs": "b=2"},
        "expr": {"type": "function", "params": ["x"], "rhs": "y=x"},
        "domain": {"type": "array", "items": [{"type": "expr", "expr": "t=[0,1]"}]},
    }
    assert rewrite_properties(properties) == (
        {
            "description": "z=1",
            "coords": "\\left[1,2,3\\right]",
            "value": {"type": "assignment", "lhs": "a", "rhs": "2"},
            "expr": {"type": "function", "params": ["x"], "rhs": "x"},
            "domain": {"type": "array", "items": [{"type": "expr", "expr": "[0,1]"}]},
        },
        [("coords", "A="), ("value", "b="), ("expr", "y="), ("domain", "t=")],
    )
