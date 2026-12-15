"""Subscripts math3d-next's parser reads otherwise than math3d-react, rewritten
to React's reading.

React removed a subscript's braces, so typing that ran on inside a subscript
read as if it were outside: ``r_{2\\left(t\\right)}`` was ``r_2(t)``. The parser
reads a subscript whole: it rejects one holding anything but a name, and reads
a name on past a space. The subscript keeps the name React read, and the rest
moves after it:
``r_{2}\\left(t\\right)``, ``x_{1,x}`` → ``x_{1},x``, ``C_{EM_0sign}`` →
``C_{EM_{0sign}}``.

React closed a subscript at the first ``}`` after it, not the matching one, so
``x_{a^{2}+1}`` was ``x_a^(2+1)``. A subscript holding such a ``}`` with more
after it stays, and errors, rather than read either way.
"""

import re

from scenes.legacy_scene_utils import mathquill
from scenes.legacy_scene_utils.mathquill import group_end
from scenes.legacy_scene_utils.symbols import GREEK, is_subscript_name

_ALNUM = re.compile(r"[A-Za-z0-9]+")
# A name, a space, then more: React's math.js ended the name at the space, and
# the parser reads on (`p_{1\ F}` is `p_1·F` to React, `p_1F` to the parser).
_SPACED = re.compile(r"(?<![\\A-Za-z0-9])[A-Za-z0-9]+(?:\\ |[\s~])+(?![\s~}]|\\ |$)")
# What may follow a `}` that React took as a subscript's end: a fence's right
# side, or space, reads the same either way.
_HARMLESS_AFTER = re.compile(r"(?:\\right(?:\\[A-Za-z]+|\\.|.)|\\ |[\s~])*")
_COMMAND_BEFORE = re.compile(r"\\([A-Za-z]+)\s*$")
_ONE = re.compile(r"[A-Za-z0-9]")


def _leading_name(group: str) -> tuple[str, int]:
    """The name at the start of ``group`` as React read it, its nested
    subscripts joined (``a_{b}c`` is ``a_bc``), and where it ends."""
    name = ""
    i = 0
    while True:
        if run := _ALNUM.match(group, i):
            name += run[0]
            i = run.end()
        elif name and group[i : i + 2] == "_{":
            end = group_end(group, i + 1)
            if end is None:
                return name, i
            inner, inner_end = _leading_name(group[i + 2 : end - 1])
            if not inner or inner_end != end - i - 3:
                return name, i
            name += f"_{inner}"
            i = end
        elif name and _ONE.match(group, i + 1) and group[i] == "_":
            name += "_"
            i += 1
        else:
            return name, i


def _nested(name: str) -> str:
    """``a_b_c`` → ``a_{b_{c}}``."""
    first, _, rest = name.partition("_")
    return f"{first}_{{{_nested(rest)}}}" if rest else first


def _closes_early(latex: str) -> bool:
    """Whether React read ``latex``, the rest of a subscript, otherwise than as
    written: it holds a ``}`` that isn't a subscript's, with more after it."""
    opens: list[bool] = []
    for i, char in enumerate(latex):
        if char == "{":
            opens.append(latex[i - 1 : i] == "_")
        elif (
            char == "}"
            and opens
            and not opens.pop()
            and not _HARMLESS_AFTER.fullmatch(latex, i + 1)
        ):
            return True
    return False


def _fraction(group: str) -> tuple[str, str] | None:
    """A subscript that is a fraction with a name as numerator,
    ``\\frac{a}{b}``, as React read it: ``a`` and ``/b``. Any other fraction
    (``\\frac{1}{2}x``, ``\\frac{a_{1}}{2}``) stays, and errors."""
    if not group.startswith("\\frac{"):
        return None
    numerator_end = group_end(group, 5)
    if numerator_end is None or group[numerator_end : numerator_end + 1] != "{":
        return None
    end = group_end(group, numerator_end)
    numerator = group[6 : numerator_end - 1]
    if end != len(group) or not _ALNUM.fullmatch(numerator):
        return None
    denominator = group[numerator_end + 1 : end - 1]
    if _closes_early(denominator):
        return None
    if not _ONE.fullmatch(denominator):
        denominator = f"\\left({denominator}\\right)"
    return numerator, f"/{denominator}"


def _split(group: str) -> str | None:
    """A rejected subscript's contents as React read them: the name, braced,
    then the rest; None if React read no name there."""
    if (fraction := _fraction(group)) is not None:
        name, rest = fraction
    else:
        name, end = _leading_name(group)
        if not name or _closes_early(group[end:]):
            return None
        rest = rewrite(mathquill.brace_subscript_runs(group[end:]))
    return f"{{{_nested(name)}}}{rest}"


def rewrite(latex: str) -> str:
    out = []
    i = 0
    while (sub := latex.find("_{", i)) >= 0:
        end = group_end(latex, sub + 1)
        if end is None:
            break
        group = latex[sub + 2 : end - 1]
        # `\sum_{n=1}` holds a sum's bounds, not a name's subscript.
        command = _COMMAND_BEFORE.search(latex, 0, sub)
        on_name = command is None or command[1] in GREEK
        read_whole = is_subscript_name(group) and not _SPACED.search(group)
        split = _split(group) if on_name and not read_whole else None
        if split is None:
            out.append(latex[i : sub + 2])
            i = sub + 2
            continue
        # `\cdot` before a letter needs a space to stay `\cdot`.
        command_end = (
            re.search(r"\\[A-Za-z]+$", split) and latex[end : end + 1].isalpha()
        )
        out.append(f"{latex[i:sub]}_{split}{' ' if command_end else ''}")
        i = end
    return "".join(out) + latex[i:]
