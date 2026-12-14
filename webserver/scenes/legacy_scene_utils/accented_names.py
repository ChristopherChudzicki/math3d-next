"""Legacy names that start with ``ê``, written as decorated names.

math3d-react read ``êr`` as one name; the parser reads ``\\hat{e}_{r}`` as one
name, ``e$hat_r``. So a name that starts with ``ê`` becomes ``\\hat{e}``, and the
rest of the name its subscript, with any subscript of its own nested inside:
``êr`` is ``\\hat{e}_{r}``, ``êx_{2_1}`` is ``\\hat{e}_{x_{2_{1}}}``, a lone
``ê`` is ``\\hat{e}``.

It takes two steps around the translator. ``mark`` writes ``ê`` as the letters
``MARK``, so the translator reads and rewrites these names as it does any other;
``decorate`` then writes each marked name as a decorated one. A name the
translator gives anything but a mark at its start (``xê``, ``x_ê``) can't be
decorated, and two names can't be given one decorated name (``êr`` and
``ê_r``); either way ``decorate`` refuses, and the scene keeps its ``ê``.
"""

import re
from collections.abc import Collection

from scenes.legacy_scene_utils import mathquill
from scenes.legacy_scene_utils.definitions import NOT_MATH, map_math
from scenes.legacy_scene_utils.issue_log import IssueLog

MARK = "Ehatmark"

_E = re.compile(r"ê")
_NOT_NAME_CHAR = re.compile(r"[\W_]")
# A run of letters and digits right before a mark, from a letter or a
# subscript's `_` or `_{`: the mark is inside a name. A run of digits is a number.
_IN_NAME = re.compile(r"(?:_\{?|[^\W\d_])[^\W_]*\Z")
_SUBSCRIPT_CHAR = re.compile(r"[A-Za-z0-9]")
_BARE_SUBSCRIPT = re.compile(r"_([A-Za-z0-9])")


class Undecorated(Exception):
    """A marked name ``decorate`` can't write as a decorated name."""


def _is_math(key: str, value: object) -> bool:
    return isinstance(value, str) and key not in NOT_MATH and key != "type"


def mark_text(latex: str) -> str:
    """``latex`` with each ``ê`` written as ``MARK``, spaced off a command
    before it: ``\\cdotêr`` is ``\\cdot Ehatmarkr``."""

    def marked(match: re.Match[str]) -> str:
        after_command = mathquill.ends_in_command(latex, match.start())
        return f" {MARK}" if after_command else MARK

    return _E.sub(marked, latex)


def mark(items: dict[str, dict]) -> dict[str, dict] | None:
    """``items``, a legacy scene's, with ``ê`` marked in each math text; None if
    no math text has ``ê``, or one already has ``MARK`` or ``\\hat``, which a
    decorated name could collide with."""
    texts = [v for item in items.values() for k, v in item.items() if _is_math(k, v)]
    if not any("ê" in t for t in texts) or any(
        MARK in t or "\\hat" in t for t in texts
    ):
        return None
    return {
        item_id: {k: mark_text(v) if _is_math(k, v) else v for k, v in item.items()}
        for item_id, item in items.items()
    }


def _subscript_end(latex: str, start: int) -> int:
    """The end of the subscript at ``start``, a ``_``."""
    if latex[start + 1 : start + 2] == "{":
        depth = 0
        for i in range(start + 1, len(latex)):
            depth += {"{": 1, "}": -1}.get(latex[i], 0)
            if depth == 0:
                return i + 1
    elif _SUBSCRIPT_CHAR.fullmatch(latex[start + 1 : start + 2]) and not (
        latex.startswith(MARK, start + 1)
    ):
        return start + 2
    raise Undecorated(latex)


def _decorated(rest: str, subscript: str) -> str:
    """The decorated name of ``MARK + rest + subscript``."""
    inner = subscript[2:-1] if subscript.startswith("_{") else subscript[1:]
    if MARK in inner:
        raise Undecorated(subscript)
    inner = _BARE_SUBSCRIPT.sub(r"_{\1}", inner)
    if rest and inner:
        inner = f"{rest}_{{{inner}}}"
    return f"\\hat{{e}}_{{{inner or rest}}}" if inner or rest else "\\hat{e}"


def decorate_text(latex: str, names: dict[str, str] | None = None) -> str:
    """``latex`` with each marked name decorated. ``names`` collects each
    marked name's decorated one, both as the parser reads them."""
    names = {} if names is None else names
    out = []
    last = 0
    while (start := latex.find(MARK, last)) >= 0:
        if _IN_NAME.search(latex, 0, start):
            raise Undecorated(latex)
        rest = _NOT_NAME_CHAR.split(latex[start + len(MARK) :], maxsplit=1)[0]
        end = start + len(MARK) + len(rest)
        subscript = ""
        if latex[end : end + 1] == "_":
            sub_end = _subscript_end(latex, end)
            subscript, end = latex[end:sub_end], sub_end
        # A second subscript would be left outside the name: `êx_1_2`.
        if latex[end : end + 1] == "_":
            raise Undecorated(latex)
        decorated = _decorated(rest, subscript)
        names[_parser_name(latex[start:end])] = _parser_name(decorated)
        out.append(latex[last:start] + decorated)
        last = end
    return "".join(out) + latex[last:]


def _parser_name(latex: str) -> str:
    """The name the parser reads at the start of ``latex``: a subscript's
    braces dropped, ``\\hat{e}`` read as ``e$hat``."""
    flat = re.sub(r"[{}]", "", latex.replace("\\hat{e}", "e$hat"))
    return re.split(r"[^\w$]", flat, maxsplit=1)[0]


def _unmarked(text: str) -> str:
    return text.replace(MARK, "ê")


def decorate(items: list[dict], log: IssueLog) -> list[dict]:
    """``items``, a translated scene's, with each marked name decorated, and
    each rename noted in ``log``. Raises ``Undecorated`` if a name can't be
    decorated, or two would be given one name."""
    names: dict[str, str] = {}

    def apply(_key: str, text: str, _params: Collection[str]) -> str:
        return decorate_text(text, names)

    decorated = [
        {**item, "properties": map_math(item["properties"], apply, lhs=True)}
        for item in items
    ]
    if len(set(names.values())) < len(names):
        raise Undecorated(names)
    # The translator's notes quote marked text.
    log.rewrite(_unmarked)
    log.set_prefix("scene")
    for marked, new in sorted(names.items()):
        log.info(f"Renamed {_unmarked(marked)} to {new}: ê is not ASCII.")
    return decorated
