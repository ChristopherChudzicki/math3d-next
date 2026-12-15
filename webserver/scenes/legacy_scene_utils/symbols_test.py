"""Tests of the translator's copy of the parser's subscript rule.

``subscript_names.json`` copies the commands the parser reads as names in a
subscript: ``GREEK_LETTERS`` in ``packages/parser/src/rules/util.ts`` and the
function names in ``functionNames.ts``. Rewrite it, from ``webserver/``, with::

    uv run python -c "from scenes.legacy_scene_utils.symbols_test import write_json; write_json()"
"""

import json
import os
import re
from pathlib import Path

import pytest

_HERE = Path(__file__).parent
_RULES = _HERE.parents[2] / "packages" / "parser" / "src" / "rules"
# How functionNames.ts builds its trig family from `trig`.
_TRIG_FAMILY = """const trigFamily = [
  ...trig,
  ...trig.map((n) => `arc${n}`),
  ...trig.map((n) => `${n}h`),
  ...trig.map((n) => `arc${n}h`),
];"""


def parser_names() -> dict[str, list[str]]:
    """The parser's Greek letters and function names, less ``div`` (÷)."""
    util = (_RULES / "util.ts").read_text()
    greek = re.search(r'const GREEK_LETTERS =\s*"([^"]+)"', util)
    functions = (_RULES / "functionNames.ts").read_text()
    trig_list = re.search(r"const trig = \[([^\]]*)\]", functions)
    assert greek and trig_list and _TRIG_FAMILY in functions, (
        "the parser's lists moved; update parser_names"
    )
    trig = re.findall(r'"(\w+)"', trig_list[1])
    family = [*trig, *(f"arc{n}" for n in trig), *(f"{n}h" for n in trig)]
    family += [f"arc{n}h" for n in trig]
    arity = functions.split("FUNCTION_ARITY", 1)[1].split("};", 1)[0]
    named = re.findall(r'^\s*(\w+): "(?:one|many)"', arity, re.MULTILINE)
    return {
        "greek": greek[1].split("|"),
        "functions": sorted(n for n in family + named if n != "div"),
    }


def write_json() -> None:
    text = json.dumps(parser_names(), indent=2) + "\n"
    (_HERE / "subscript_names.json").write_text(text)


# The webserver container mounts webserver/ alone; CI checks out the whole repo.
@pytest.mark.skipif(
    not _RULES.exists() and not os.environ.get("CI"),
    reason="the parser's source isn't mounted here",
)
def test_the_subscript_names_are_the_parsers():
    copy = json.loads((_HERE / "subscript_names.json").read_text())
    assert copy == parser_names(), (
        "subscript_names.json is stale; rewrite it with the command in this "
        "module's docstring"
    )
