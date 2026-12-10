import json
from pathlib import Path

import pytest

from scenes.legacy_scene_utils.migrate_scene import translate_legacy_scene
from scenes.legacy_scene_utils.migrate_scene_test import _dehydrated, _items
from scenes.legacy_scene_utils.non_ascii import convert, convert_items


@pytest.mark.parametrize(
    ("latex", "expected"),
    [
        # MathLive's own form.
        ("ℝ", "\\mathbb{R}"),
        ("φ+ϕ+ε+ϵ", "\\varphi+\\phi+\\varepsilon+\\epsilon"),
        ("a\u200bb", "ab"),
        # A space MathLive drops stays a space.
        ("a\xa0b", "a b"),
        # A command is spaced off a letter after it.
        ("x·y", "x\\cdot y"),
        # Folded: mathematical alphanumerics, Greek variants to their own form,
        # and full-width ASCII without MathLive.
        ("𝜙+𝜛+𝜖", "\\phi+\\varpi+\\epsilon"),
        ("｛x｝+x＾2＝１", "{x}+x^2=1"),
        # A letter inside a longer name is written as letters.
        ("Δx", "Deltax"),
        ("eθ_x", "etheta_x"),
        ("\\pi𝑡𝑥", "\\pi tx"),
        ("x_{α}+\\frac{θ}{2}", "x_{alpha}+\\frac{\\theta}{2}"),
        # A run after a subscript is part of it, as `mathquill.rewrite` reads
        # it, unless the subscript ends in a command.
        ("x_{a}θ+x_{\\beta}θ", "x_{a}theta+x_{\\beta}\\theta"),
        # An unbraced subscript or exponent run is braced.
        ("v_β", "v_{beta}"),
        ("v_βx", "v_{betax}"),
        ("x^θa", "x^{thetaa}"),
        # Digits beside one letter don't make a longer name.
        ("θ1", "\\theta1"),
        # Roots and subscript digits, by context.
        ("√2+√t", "\\sqrt{2}+\\sqrt{t}"),
        ("x₁₂", "x_{12}"),
    ],
)
def test_converts(latex, expected):
    assert convert(latex) == expected


@pytest.mark.parametrize(
    "latex",
    [
        # No form as letters (`ê` has none; `ℝ` is `\\mathbb{R}`), so the whole
        # name stays, Greek included.
        "êφ",
        "ℝx",
        # NFKC folds only mathematical alphanumerics and full-width ASCII. A
        # limit, not a goal.
        "ℯ^x",
        # Their ASCII form could read differently, or (superscripts) isn't
        # converted.
        "x²+2½+x＃y",
        # Not a clear operand, or no letter before it.
        "√xy",
        "√2.5x",
        "₁",
    ],
)
def test_leaves(latex):
    assert convert(latex) == latex


def _scene(*texts):
    return {f"v{i}": {"type": "VARIABLE", "value": t} for i, t in enumerate(texts)}


def _values(items):
    return [item["value"] for item in items.values()]


def test_an_ascii_scene_is_unchanged():
    scene = _scene("phi1=1", "\\phi1+\\varphi+\\epsilon")
    assert convert_items(scene) == scene


def test_converts_math_keys_only():
    scene = {"v": {"type": "VARIABLE", "name": "θ", "value": "θ", "description": "θ"}}
    converted = {"type": "VARIABLE", "name": "\\theta", "value": "\\theta"}
    assert convert_items(scene) == {"v": {**converted, "description": "θ"}}


@pytest.mark.parametrize(
    "texts",
    [
        ("φ=1", "\\varphi+1", "1−x"),
        # A command, or a subscript ending in one, ends the name before it.
        ("\\theta=1", "y=2\\cdotθ"),
        ("\\theta=1", "y=x_{\\beta}θ"),
        # Through a subscript, which the translator reads as the whole run.
        ("v_βx=1", "v_{betax}=2"),
    ],
)
def test_a_rename_onto_another_name_leaves_the_scene_unconverted(texts):
    scene = _scene(*texts)
    assert convert_items(scene) == scene


def test_a_unicode_axis_scale_is_read_as_its_number():
    def translated(scale):
        dehydrated = _dehydrated(graphics={"axis-x": {"type": "AXIS", "scale": scale}})
        return _items(translate_legacy_scene(dehydrated))

    assert translated("−0") == translated("-0")


def test_the_table_maps_single_characters_to_ascii():
    table = json.loads((Path(__file__).parent / "mathlive_symbols.json").read_text())[
        "symbols"
    ]
    assert all(len(char) == 1 and not char.isascii() for char in table)
    assert all(latex.isascii() for latex in table.values())
