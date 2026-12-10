import pytest

from scenes.legacy_scene_utils.brackets import fence, fence_properties


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        (
            "[[a,b],[c,d]]",
            "\\left[\\left[a,b\\right],\\left[c,d\\right]\\right]",
        ),
        ("\\left[[1,2],3\\right]", "\\left[\\left[1,2\\right],3\\right]"),
        # After a name, or a command other than `\sqrt`.
        ("v[1]", "v\\left[1\\right]"),
        ("2\\cdot[x,y]", "2\\cdot\\left[x,y\\right]"),
    ],
)
def test_fences_plain_brackets(latex, expected):
    assert fence(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        "\\sqrt[3]{x}",
        "\\sqrt [3]{x}",
        # Closed by another bracket, or by a `\right`.
        "[a)",
        "[a\\right]",
        "[a\\right\\]",
        # Unbalanced, so no pair is fenced.
        "[[1,2],3",
    ],
)
def test_keeps_text_as_written(latex):
    assert fence(latex) == latex


def test_fences_each_kind_of_stored_value():
    properties = {
        "coords": "[1,2,3]",
        "value": {"type": "assignment", "lhs": "a", "rhs": "[1,2]"},
        "expr": {"type": "function", "params": ["t"], "rhs": "[t,t]"},
        "domain": {
            "type": "array",
            "items": [{"type": "expr", "expr": "[0,1]"}],
        },
        "range": {"type": "array", "items": ["[0,1]"]},
    }
    assert fence_properties(properties) == {
        "coords": "\\left[1,2,3\\right]",
        "value": {"type": "assignment", "lhs": "a", "rhs": "\\left[1,2\\right]"},
        "expr": {"type": "function", "params": ["t"], "rhs": "\\left[t,t\\right]"},
        "domain": {
            "type": "array",
            "items": [{"type": "expr", "expr": "\\left[0,1\\right]"}],
        },
        "range": {"type": "array", "items": ["\\left[0,1\\right]"]},
    }
