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
        ("\\left[x=1;y=2\\right]", "\\left[1;2\\right]", ["x=", "y="]),
        ("a=b=3", "3", ["a=", "b="]),
        (
            "f\\left(t=0\\right)+g\\left(t=1\\right)",
            "f\\left(0\\right)+g\\left(1\\right)",
            ["t=", "t="],
        ),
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
        # Neither a name nor a name and a parenthesized group.
        "2x=3",
        "f\\left[x\\right]=3",
        # Removing the definition would leave a later read undefined.
        "\\left[a=1,2a\\right]",
        "\\left[x_{1}=2,x_1\\right]",
        "\\left[v_{\\theta}=2,v_\\theta\\right]",
        "\\left[v_{+}=2,v_{+}\\right]",
        # One definition stays, so the other does too.
        "\\left[x=1,y=x\\right]",
        "\\sin\\left(15\\left(r=\\sqrt{x}\\right)\\right)r^8",
        # A subscript's braces are not a bracket.
        "a_{b=1}+2",
        # Unbalanced, so the reading is unclear.
        "f\\left(t=0",
        "t=0)",
    ],
)
def test_keeps_text_without_a_definition(latex):
    assert rewrite(latex) == (latex, [])


def test_rewrites_math_properties_and_leaves_text_alone():
    properties = {
        "description": "z=1",
        "label": "z=1",
        "coords": "A=\\left[1,2,3\\right]",
        "value": {
            "type": "assignment",
            "lhs": "f(s, t)",
            "rhs": "e\\left(t=0\\right)+t",
        },
        "expr": {"type": "function", "params": ["t"], "rhs": "e\\left(t=0\\right)+t"},
        "domain": {"type": "array", "items": [{"type": "expr", "expr": "t=[0,1]"}]},
    }
    assert rewrite_properties(properties) == (
        {
            "description": "z=1",
            "label": "z=1",
            "coords": "\\left[1,2,3\\right]",
            "value": {
                "type": "assignment",
                "lhs": "f(s, t)",
                "rhs": "e\\left(0\\right)+t",
            },
            "expr": {"type": "function", "params": ["t"], "rhs": "e\\left(0\\right)+t"},
            "domain": {"type": "array", "items": [{"type": "expr", "expr": "[0,1]"}]},
        },
        [("coords", "A="), ("value", "t="), ("expr", "t="), ("domain", "t=")],
    )
