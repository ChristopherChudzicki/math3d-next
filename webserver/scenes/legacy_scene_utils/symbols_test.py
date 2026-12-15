"""Tests of ``subscript_names.json``, the translator's copy of the commands the
parser reads as names in a subscript, and of the rule that reads them.

``packages/parser/src/rules/subscriptNames.spec.ts`` pins the parser's lists in
an inline snapshot. Rewrite the copy, from ``webserver/``, with::

    uv run python -c "from scenes.legacy_scene_utils.symbols_test import write_json; write_json()"
"""

import json
import os
import re
from pathlib import Path

import pytest

from scenes.legacy_scene_utils.symbols import MAX_DEPTH, is_subscript_name, symbol_text

_HERE = Path(__file__).parent
_SPEC = (
    _HERE.parents[2]
    / "packages"
    / "parser"
    / "src"
    / "rules"
    / "subscriptNames.spec.ts"
)


def parser_names() -> dict[str, list[str]]:
    """The lists pinned in the parser's inline snapshot."""
    snapshot = _SPEC.read_text().split("toMatchInlineSnapshot(`")[1].split("`")[0]
    return {
        key: re.findall(r'"([^"]+)"', names)
        for key, names in re.findall(r'"(\w+)": \[([^\]]*)\]', snapshot)
    }


def write_json() -> None:
    text = json.dumps(parser_names(), indent=2) + "\n"
    (_HERE / "subscript_names.json").write_text(text)


# The webserver container mounts webserver/ alone; CI checks out the whole repo.
@pytest.mark.skipif(
    not _SPEC.exists() and not os.environ.get("CI"),
    reason="the parser's spec isn't mounted here",
)
def test_the_subscript_names_are_the_parsers():
    copy = json.loads((_HERE / "subscript_names.json").read_text())
    assert copy == parser_names(), (
        "subscript_names.json is stale; rewrite it with the command in this "
        "module's docstring"
    )


@pytest.mark.parametrize(
    ("group", "expected"),
    [
        ("a_\\theta", True),
        # A bare subscript takes a Greek letter only.
        ("a_\\cos", False),
        ("a_", False),
        ("{a_{b}}", True),
        ("\\hat{\\imath}", True),
        # An accent goes over one letter.
        ("\\hat{ab}", False),
        ("\\sum", False),
        # The depth cap, a limit, not a goal: the parser reads both as names.
        ("a_{" * MAX_DEPTH + "b" + "}" * MAX_DEPTH, True),
        ("a_{" * (MAX_DEPTH + 1) + "b" + "}" * (MAX_DEPTH + 1), False),
    ],
)
def test_is_subscript_name(group, expected):
    assert is_subscript_name(group) == expected


def test_symbol_text_keeps_the_rest_after_an_unclosed_subscript():
    # Reading on would scan to the end again at each later `_{`.
    assert symbol_text("x_{1}+y_{x_{2}") == "x_1+y_{x_{2}"
