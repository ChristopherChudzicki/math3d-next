import pydantic
import pytest

from scenes.legacy_scene_utils.accented_names import (
    Undecorated,
    decorate_text,
    mark,
    mark_text,
)
from scenes.legacy_scene_utils.migrate_scene import translate_legacy_scene
from scenes.legacy_scene_utils.migrate_scene_test import _dehydrated, _items


def _decorated(latex: str) -> str:
    return decorate_text(mark_text(latex))


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        ("êr", "\\hat{e}_{r}"),
        ("ê", "\\hat{e}"),
        ("ê_{r}", "\\hat{e}_{r}"),
        ("êr_i", "\\hat{e}_{r_{i}}"),
        ("êx_{2_1}", "\\hat{e}_{x_{2_{1}}}"),
        ("êφ", "\\hat{e}_{\\varphi}"),
        ("êθd", "\\hat{e}_{\\theta d}"),
        # An empty subscript stays, and errors, as it does on any name.
        ("êr_{}", "\\hat{e}_{r_{}}"),
        ("ê_{}", "\\hat{e}_{}"),
        ("\\cdotêr", "\\cdot \\hat{e}_{r}"),
        ("0.3êr", "0.3\\hat{e}_{r}"),
    ],
)
def test_decorates(latex, expected):
    assert _decorated(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        # A mark inside a name.
        "xê",
        "x2ê",
        "x_{ê}",
        "êa_{1ê}",
        "ê_ê",
        # A second subscript, which would be left outside the name.
        "êx_1_2",
    ],
)
def test_refuses_a_name_it_cannot_decorate(latex):
    with pytest.raises(Undecorated):
        _decorated(latex)


def test_refuses_a_greek_mark_left_off_its_name():
    with pytest.raises(Undecorated):
        decorate_text("x+EhatgreekthetaEhatend")


def test_a_scene_is_renamed_throughout_and_noted():
    translated = translate_legacy_scene(
        _dehydrated(
            symbols={
                "v": {"type": "VARIABLE", "name": "êθ_i", "value": "[1,0,0]"},
                "w": {"type": "VARIABLE", "name": "w", "value": "2\\cdotêθ_i"},
            }
        )
    )
    items = _items(translated)
    assert items["v"]["value"]["lhs"] == "\\hat{e}_{\\theta_{i}}"
    assert items["w"]["value"]["rhs"] == "2\\cdot \\hat{e}_{\\theta_{i}}"
    assert "scene: Renamed ê\\theta_i to e$hat_theta_i: ê is not ASCII." in [
        issue.message for issue in translated.issues
    ]


@pytest.mark.parametrize(
    ("name", "other"),
    [("êr", "ê_{r}"), ("êθ", "êtheta")],
)
def test_a_scene_with_two_names_for_one_decorated_name_keeps_its_e_hat(name, other):
    scene = _dehydrated(
        symbols={
            "a": {"type": "VARIABLE", "name": name, "value": "1"},
            "b": {"type": "VARIABLE", "name": "b", "value": other},
        }
    )
    with pytest.raises(pydantic.ValidationError, match="ê"):
        translate_legacy_scene(scene)


def test_a_scene_with_a_letter_the_parser_cannot_read_keeps_its_e_hat():
    # A limit, not a goal: accented letters are out of scope for now. `ℓ` has
    # no command the parser reads in a subscript, so it stays non-ASCII.
    scene = _dehydrated(symbols={"a": {"type": "VARIABLE", "name": "êℓ", "value": "1"}})
    with pytest.raises(pydantic.ValidationError, match="ê"):
        translate_legacy_scene(scene)


def test_a_note_quotes_the_e_hat_not_its_mark():
    translated = translate_legacy_scene(
        _dehydrated(
            symbols={
                "v": {
                    "type": "VARIABLE",
                    "name": "v",
                    "value": "\\left[êθ=1,0,0\\right]",
                }
            }
        )
    )
    assert [issue.message for issue in translated.issues] == [
        "v: Removed a definition in value, kept its value: ê\\theta="
    ]


@pytest.mark.parametrize("value", ["ê+Ehatmarkq", "ê+\\hat{x}"])
def test_a_scene_already_holding_a_mark_or_a_hat_is_not_marked(value):
    assert mark({"a": {"type": "VARIABLE", "value": value}}) is None
