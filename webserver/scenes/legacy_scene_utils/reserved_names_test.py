"""Tests of the rename of reserved function names.

``reserved_names.json`` copies the parser's reserved names, which
``packages/parser/src/reservedNames.spec.ts`` pins in an inline snapshot.
Rewrite it, from ``webserver/``, with::

    uv run python -c "from scenes.legacy_scene_utils.reserved_names_test import write_json; write_json()"
"""

import json
import os
import re
from pathlib import Path

import pytest

from scenes.legacy_scene_utils.issue_log import IssueLog, Severity
from scenes.legacy_scene_utils.reserved_names import (
    RESERVED,
    Renames,
    rename_items,
    rename_scene,
    renames,
)

_HERE = Path(__file__).parent
_SPEC = _HERE.parents[2] / "packages" / "parser" / "src" / "reservedNames.spec.ts"


def parser_names() -> list[str]:
    """The names pinned in the parser's inline snapshot."""
    snapshot = _SPEC.read_text().split("toMatchInlineSnapshot(`")[1].split("`")[0]
    return re.findall(r'"([^"]+)"', snapshot)


def write_json() -> None:
    names = {"names": parser_names()}
    (_HERE / "reserved_names.json").write_text(json.dumps(names, indent=2) + "\n")


# The webserver container mounts webserver/ alone; CI checks out the whole repo.
@pytest.mark.skipif(
    not _SPEC.exists() and not os.environ.get("CI"),
    reason="the parser's spec is outside this checkout",
)
def test_the_reserved_names_are_the_parsers():
    assert sorted(RESERVED) == parser_names(), (
        "reserved_names.json is stale; rewrite it with the command in this "
        "module's docstring"
    )


def _item(**properties) -> dict:
    return {"id": "a", "type": "VARIABLE", "properties": properties}


def _assignment(lhs: str, rhs: str) -> dict:
    return {"type": "assignment", "lhs": lhs, "rhs": rhs}


def _renamed(items: list[dict]) -> list[dict]:
    return rename_items(items, renames(items))


def test_renames_a_value_in_every_spelling():
    items = [
        _item(value=_assignment("\\sec", "5")),
        _item(expr={"type": "expr", "expr": "\\sec+\\operatorname{sec}+2sec"}),
        _item(range={"type": "array", "items": ["-\\sec", "sec"]}),
    ]
    sec = "\\operatorname{Sec}"
    assert _renamed(items) == [
        _item(value=_assignment(sec, "5")),
        _item(expr={"type": "expr", "expr": f"{sec}+{sec}+2{sec}"}),
        _item(range={"type": "array", "items": [f"-{sec}", sec]}),
    ]


def test_leaves_longer_and_subscripted_names():
    items = [
        _item(value=_assignment("\\sec", "5")),
        _item(expr={"type": "expr", "expr": "\\sech x+\\sec_{2}+asec"}),
    ]
    assert _renamed(items)[1] == items[1]


def test_leaves_the_division_sign_and_text():
    items = [
        _item(value=_assignment("\\operatorname{div}\\left(F\\right)", "F")),
        _item(expr={"type": "expr", "expr": "6\\div 3+\\text{div}"}),
    ]
    assert _renamed(items)[1] == items[1]


def test_keeps_mod_read_as_an_operator():
    items = [
        _item(value=_assignment("\\operatorname{mod}\\left(a,b\\right)", "a-b")),
        _item(expr={"type": "expr", "expr": "7\\operatorname{mod}3"}),
    ]
    assert renames(items) == Renames(kept=["mod"])


def test_renames_a_function_and_an_item_functions_parameter():
    items = [
        _item(value=_assignment("cross\\left(X,Y\\right)", "X+Y")),
        _item(expr={"type": "function", "params": ["\\theta_H"], "rhs": "\\theta_H"}),
    ]
    assert _renamed(items) == [
        _item(value=_assignment("\\operatorname{Cross}\\left(X,Y\\right)", "X+Y")),
        _item(
            expr={
                "type": "function",
                "params": ["\\operatorname{Theta}_{H}"],
                "rhs": "\\operatorname{Theta}_{H}",
            }
        ),
    ]


def test_renames_a_parameter_in_its_own_definition_only():
    items = [
        _item(value=_assignment("f\\left(\\min\\right)", "\\min+1")),
        _item(value=_assignment("g", "\\min\\left(1,2\\right)")),
    ]
    assert _renamed(items) == [
        _item(
            value=_assignment(
                "f\\left(\\operatorname{Min}\\right)", "\\operatorname{Min}+1"
            )
        ),
        items[1],
    ]


def test_keeps_a_name_whose_capitalized_form_is_read_and_notes_it():
    items = [
        _item(value=_assignment("cross", "1")),
        _item(expr={"type": "expr", "expr": "\\operatorname{Cross}+1"}),
    ]
    log = IssueLog()
    assert rename_scene(items, log) == (items, Renames(kept=["cross"]))
    assert [issue.severity for issue in log.issues()] == [Severity.WARNING]


def test_keeps_a_name_whose_definition_reads_it():
    items = [
        _item(value=_assignment("\\cos\\left(i\\right)", "2\\cos\\left(i\\right)")),
        _item(expr={"type": "expr", "expr": "\\cos\\left(1\\right)"}),
    ]
    assert renames(items) == Renames(kept=["cos"])


def test_a_name_followed_by_more_is_no_definition_of_it():
    items = [_item(value=_assignment("\\sin3\\left(a\\right)", "a"))]
    assert renames(items) == Renames()


def test_renames_nothing_in_a_scene_that_only_calls_a_built_in():
    items = [_item(expr={"type": "expr", "expr": "\\sec\\left(x\\right)+cross(a,b)"})]
    assert renames(items) == Renames()


def test_leaves_text_that_is_not_math():
    items = [
        _item(value=_assignment("cross", "1"), description="cross product"),
    ]
    assert _renamed(items)[0]["properties"]["description"] == "cross product"
