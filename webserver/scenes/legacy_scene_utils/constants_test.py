import pytest

from scenes.legacy_scene_utils.constants import rewrite, rewrite_scene

BOTH = ("PI", "E")


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("2PI+E", "2\\pi+e"),
        ("\\frac{PI}{9}", "\\frac{\\pi}{9}"),
        # mathjs read `3E` as 3·E unless a digit or sign followed.
        ("3E\\cdot x+2E", "3e\\cdot x+2e"),
        ("PIx+HPI", "PIx+HPI"),
        ("E_1+E_{x}", "E_1+E_{x}"),
        ("E_{P_{x}}", "E_{P_{x}}"),
        ("x_E+x_{E}", "x_E+x_{E}"),
        ("\\Epsilon+\\operatorname{E}", "\\Epsilon+\\operatorname{E}"),
        # mathjs refused to call or index a number.
        ("PI\\left(x\\right)", "PI\\left(x\\right)"),
        ("E\\left[1\\right]", "E\\left[1\\right]"),
        ("1.5E-3", "1.5E-3"),
    ],
)
def test_rewrite(latex, expected):
    assert rewrite(latex, BOTH) == expected


def test_rewrites_only_the_names_given():
    assert rewrite("PI+E", ("PI",)) == "\\pi+E"


def _variable(lhs: str, rhs: str) -> dict:
    return {
        "id": lhs,
        "type": "VARIABLE",
        "properties": {"value": {"type": "assignment", "lhs": lhs, "rhs": rhs}},
    }


def test_a_scene_that_defines_a_name_keeps_it():
    items = [_variable("E\\left(x\\right)", "x"), _variable("a", "2E+PI")]
    assert rewrite_scene(items)[1] == _variable("a", "2E+\\pi")


def test_a_definition_that_takes_a_name_keeps_it():
    items = [_variable("f\\left(E\\right)", "E+1"), _variable("a", "E")]
    assert rewrite_scene(items) == [items[0], _variable("a", "e")]


# Written as e, E would read the scene's e instead.
def test_a_scene_that_defines_e_keeps_E():
    items = [_variable("e", "0.5"), _variable("b", "E+PI")]
    assert rewrite_scene(items)[1] == _variable("b", "E+\\pi")


def test_a_definition_that_takes_e_keeps_E():
    items = [_variable("f\\left(e\\right)", "E^e"), _variable("a", "E")]
    assert rewrite_scene(items) == [items[0], _variable("a", "e")]
