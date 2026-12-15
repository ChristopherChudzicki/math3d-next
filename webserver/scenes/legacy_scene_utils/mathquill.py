"""MathQuill's LaTeX rewritten where math3d-next's parser reads it differently
from math3d-react's preprocessing (``react:utils/mathquill/preprocessMathQuill.js``)."""

import re
from string import ascii_letters

_NAME_CHAR = re.compile(r"[A-Za-z0-9]")
_UPRIGHT = re.compile(r"\\operatorname\{([A-Za-z]+)\}")
# MathQuill set these upright inside any word (`th\operatorname{re}e`).
_MID_WORD = frozenset({"re", "im"})
# MathQuill writes a bar as `\overline`; MathLive writes `\bar`, the only bar
# the parser reads.
_OVERLINE = re.compile(r"\\overline(?![A-Za-z])")


def command_before(text: str, end: int) -> str | None:
    """The name, without its backslash (``cdot``), of the command that ``text``
    before ``end`` ends in; None if it ends in none."""
    start = end
    while start > 0 and text[start - 1] in ascii_letters:
        start -= 1
    return text[start:end] if 0 < start < end and text[start - 1] == "\\" else None


def ends_in_command(text: str, end: int) -> bool:
    """Whether ``text`` before ``end`` ends in a command such as ``\\cdot``."""
    return command_before(text, end) is not None


def _unwrap_upright(latex: str) -> str:
    """Unwrap an upright word that React's removal of ``\\operatorname`` made
    part of a longer name: one with a letter or digit after it, or after a
    letter (``re`` and ``im`` even when called)."""
    out = []
    last = 0
    for match in _UPRIGHT.finditer(latex):
        start = match.start()
        after = latex[match.end() :]
        after_command = ends_in_command(latex, start)
        letter_before = latex[start - 1 : start].isalpha() and not after_command
        called = after.startswith(("\\left(", "("))
        unwrap = bool(_NAME_CHAR.match(after)) or (
            letter_before and (match[1] in _MID_WORD or not called)
        )
        if unwrap:
            space = " " if after_command else ""
            out.append(f"{latex[last:start]}{space}{match[1]}")
            last = match.end()
    return "".join(out) + latex[last:]


def group_end(latex: str, start: int) -> int | None:
    """The index after the ``}`` closing the ``{`` at ``start``."""
    depth = 0
    for i in range(start, len(latex)):
        if latex[i] == "{":
            depth += 1
        elif latex[i] == "}":
            depth -= 1
            if depth == 0:
                return i + 1
    return None


def brace_subscript_runs(latex: str) -> str:
    """React only dropped subscript braces, so a name ran on after its
    subscript: ``d_1f`` and ``x_{1}y`` were the names ``d_1f`` and ``x_1y``.
    Next reads a subscript as one letter or digit or one braced group, so brace
    the whole run: ``d_{1f}``, ``x_{1y}``."""
    out = []
    i = 0
    while i < len(latex):
        if latex[i] != "_":
            out.append(latex[i])
            i += 1
            continue
        j = i + 1
        if latex[j : j + 1] == "{":
            close = group_end(latex, j)
            if close is None:
                out.append(latex[i:])
                break
            first, j = latex[j + 1 : close - 1], close
        elif _NAME_CHAR.fullmatch(latex[j : j + 1]):
            first, j = latex[j], j + 1
        else:
            out.append("_")
            i += 1
            continue
        k = j
        while k < len(latex) and _NAME_CHAR.fullmatch(latex[k]):
            k += 1
        # A run after a command (`x_{\alpha}y`) would rename the command.
        if k > j and not ends_in_command(first, len(first)):
            out.append(f"_{{{first}{latex[j:k]}}}")
        else:
            out.append(latex[i:k])
        i = k
    return "".join(out)


def rewrite(latex: str) -> str:
    return brace_subscript_runs(_unwrap_upright(_OVERLINE.sub(r"\\bar", latex)))
