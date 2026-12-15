"""Legacy names that start with ``ê``, written as decorated names.

math3d-react read ``êr`` as one name; the parser reads ``\\hat{e}_{r}`` as one
name, ``e$hat_r``. So a name that starts with ``ê`` becomes ``\\hat{e}``, and the
rest of the name its subscript, with any subscript of its own nested inside:
``êr`` is ``\\hat{e}_{r}``, ``êx_{2_1}`` is ``\\hat{e}_{x_{2_{1}}}``, a lone
``ê`` is ``\\hat{e}``. A Greek letter in the name is the command
``non_ascii`` writes for it: ``êφ`` is ``\\hat{e}_{\\varphi}``. Any other letter
(``êℓ``) stays, and the scene keeps its ``ê``.

It takes two steps around the translator. ``mark`` writes ``ê`` as the letters
``MARK``, and a Greek letter after it as letters between ``GREEK_MARK`` and
``GREEK_MARK_END``, so the translator reads and rewrites these names as it does
any other; ``decorate`` then writes each marked name as a decorated one. A mark
inside a name (``xê``, ``x_ê``) can't be decorated, and two names can't be given
one decorated name (``êr`` and ``ê_r``); either way ``decorate`` refuses, and
the scene keeps its ``ê``.
"""

import re
from collections.abc import Collection

from scenes.legacy_scene_utils import mathquill, non_ascii, symbols
from scenes.legacy_scene_utils.definitions import is_math, map_math
from scenes.legacy_scene_utils.issue_log import IssueLog

MARK = "Ehatmark"
GREEK_MARK = "Ehatgreek"
GREEK_MARK_END = "Ehatend"
_TOKENS = (MARK, GREEK_MARK, GREEK_MARK_END)

_E_NAME = re.compile(r"ê([^\W_]*)")
_MARKED_GREEK = re.compile(rf"{GREEK_MARK}([A-Za-z]+?){GREEK_MARK_END}")
_NAME_CHAR = re.compile(r"[^\W_]")
_LETTER = re.compile(r"[^\W\d_]")
_SUBSCRIPT_CHAR = re.compile(r"[A-Za-z0-9]")
_BARE_SUBSCRIPT = re.compile(r"_([A-Za-z0-9])")


class Undecorated(Exception):
    """A marked name ``decorate`` can't write as a decorated name."""


def _greek_marked(char: str) -> str:
    """``char`` marked as its command, if a Greek letter the parser reads in a
    subscript; otherwise as it is, so the scene keeps its ``ê`` (``êℓ``)."""
    command = non_ascii.command(char)
    if command is None or command[1:] not in symbols.NAME_COMMANDS:
        return char
    return f"{GREEK_MARK}{command[1:]}{GREEK_MARK_END}"


def mark_text(latex: str) -> str:
    """``latex`` with each ``ê`` written as ``MARK``, spaced off a command
    before it (``\\cdotêr`` is ``\\cdot Ehatmarkr``), and each Greek letter in
    the rest of its name marked."""

    def marked(match: re.Match[str]) -> str:
        after_command = mathquill.ends_in_command(latex, match.start())
        rest = "".join(map(_greek_marked, match[1]))
        return f"{' ' if after_command else ''}{MARK}{rest}"

    return _E_NAME.sub(marked, latex)


def mark(items: dict[str, dict]) -> dict[str, dict] | None:
    """``items``, a legacy scene's, with ``ê`` marked in each math text; None if
    no math text has ``ê``, or one already has a mark, or ``\\hat``, which a
    decorated name could collide with."""
    texts = [v for item in items.values() for k, v in item.items() if is_math(k, v)]
    if not any("ê" in t for t in texts) or any(
        "\\hat" in t or any(token in t for token in _TOKENS) for t in texts
    ):
        return None
    return {
        item_id: {k: mark_text(v) if is_math(k, v) else v for k, v in item.items()}
        for item_id, item in items.items()
    }


def _in_name(latex: str, start: int) -> bool:
    """Whether the mark at ``start`` is inside a name: a run of letters and
    digits before it holds a letter, or follows a subscript's ``_`` or ``_{``.
    A run of digits is a number."""
    run = start
    while run > 0 and _NAME_CHAR.match(latex, run - 1):
        run -= 1
    return bool(_LETTER.search(latex, run, start)) or latex.endswith(
        ("_", "_{"), 0, run
    )


def _subscript_end(latex: str, start: int) -> int:
    """The end of the subscript at ``start``, a ``_``."""
    if latex[start + 1 : start + 2] == "{":
        end = mathquill.group_end(latex, start + 1)
    elif _SUBSCRIPT_CHAR.fullmatch(latex[start + 1 : start + 2]) and not (
        latex.startswith(MARK, start + 1)
    ):
        end = start + 2
    else:
        end = None
    if end is None:
        raise Undecorated(latex)
    return end


def _commands(rest: str) -> str:
    """``rest`` with each marked Greek letter written as its command, spaced
    off a letter after it."""
    return _MARKED_GREEK.sub(
        lambda m: f"\\{m[1]}" + (" " if rest[m.end() : m.end() + 1].isalpha() else ""),
        rest,
    )


def _decorated(rest: str, subscript: str) -> str:
    """The decorated name of ``MARK + rest + subscript``."""
    rest = _commands(rest)
    inner = subscript[2:-1] if subscript.startswith("_{") else subscript[1:]
    if MARK in inner:
        raise Undecorated(subscript)
    inner = _BARE_SUBSCRIPT.sub(r"_{\1}", inner)
    if rest and subscript:
        inner = f"{rest}_{{{inner}}}"
    return f"\\hat{{e}}_{{{inner or rest}}}" if subscript or rest else "\\hat{e}"


def decorate_text(latex: str, names: dict[str, str] | None = None) -> str:
    """``latex`` with each marked name decorated. ``names`` collects each
    marked name's decorated one, both as the parser reads them."""
    names = {} if names is None else names
    out = []
    last = 0
    while (start := latex.find(MARK, last)) >= 0:
        if _in_name(latex, start):
            raise Undecorated(latex)
        end = start + len(MARK)
        while _NAME_CHAR.match(latex, end):
            end += 1
        rest = latex[start + len(MARK) : end]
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
    decorated_text = "".join(out) + latex[last:]
    # A Greek mark the translator moved off its name.
    if GREEK_MARK in decorated_text:
        raise Undecorated(latex)
    return decorated_text


def _parser_name(latex: str) -> str:
    """The name the parser reads at the start of ``latex``: a subscript's
    braces dropped, ``\\hat{e}`` read as ``e$hat`` and ``\\theta d`` as
    ``thetad``."""
    flat = re.sub(r"[{}]", "", latex.replace("\\hat{e}", "e$hat"))
    flat = re.sub(r"\\([A-Za-z]+) ?", r"\1", flat)
    return re.split(r"[^\w$]", flat, maxsplit=1)[0]


def _unmarked(text: str) -> str:
    return _MARKED_GREEK.sub(r"\\\1", text).replace(MARK, "ê")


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
