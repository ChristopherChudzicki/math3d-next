import pytest

from scenes.legacy_audit.normalize import equivalence, rewritten


@pytest.mark.parametrize(
    ("expected", "actual", "kind"),
    [
        ("x^2", "x^2", "exact"),
        ("\\left[-2,\\ 2\\right]", "\\left[-2, 2\\right]", "latex_whitespace"),
        ("1", 1, "number_vs_string"),
        ("[0.5, -2.0, 0.5]", "[0.5000000000001, -2, 0.5]", "numeric_tolerance"),
        (["x", "y"], ["x", "y"], "exact"),
    ],
)
def test_equivalent_values(expected, actual, kind):
    assert equivalence(expected, actual) == kind


@pytest.mark.parametrize(
    ("expected", "actual"),
    [
        ("x^2", "x^3"),
        ("[0, -2, 0.5]", "[0.5, -2, 0.5]"),
        ("xy", "yz"),
        (True, "true"),
        (False, 0),
        (["u", "v"], ["v", "u"]),
    ],
)
def test_different_values(expected, actual):
    assert equivalence(expected, actual) is None


def test_rewritten_removes_a_parameters_definition_read_elsewhere():
    body = "e\\left(t=0\\right)+t"
    assert rewritten(body) == (body, [])
    assert rewritten(body, ("t",)) == ("e\\left(0\\right)+t", ["definition_rewrite"])


def test_rewritten_applies_the_mathjs3_rewrite_and_the_bracket_fence():
    assert rewritten("[w.re,1]") == (
        "\\left[\\operatorname{re}\\left(w\\right),1\\right]",
        ["mathjs3_rewrite", "bracket_fence"],
    )
