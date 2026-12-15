import json
import re
from pathlib import Path

from scenes.legacy_scene_utils.mathquill import group_end

_SIGNS = {"+": "$plus", "-": "$minus"}

_UNBRACED = re.compile(r"[A-Za-z0-9+-]|\\[A-Za-z]+")

# `subscript_names.json` copies the parser's command lists; symbols_test.py
# checks the copy.
_COMMANDS = json.loads((Path(__file__).parent / "subscript_names.json").read_text())
# The parser's `NAME_COMMANDS`, its Greek letters.
NAME_COMMANDS = frozenset(_COMMANDS["nameCommands"])
# The commands it reads as names in a subscript: those and function names, less
# those decoratedNameRule rejects anywhere (`\sum`).
_SUBSCRIPT_COMMANDS = (NAME_COMMANDS | frozenset(_COMMANDS["functions"])) - frozenset(
    _COMMANDS["unsupported"]
)
_DECORATIVE = "|".join(_COMMANDS["decorativeCommands"])
# Upright text and braces read as if they weren't there.
_OPENS = re.compile(rf"\\(?:{_DECORATIVE})\s*\{{|\{{")
# An accent over one braced letter; the parser also takes one with a subscript
# under it, or an unbraced letter.
_ACCENTED = re.compile(
    rf"\\(?:{'|'.join(_COMMANDS['accents'])})\s*\{{\s*"
    rf"(?:[A-Za-z]|\\(?:{'|'.join(_COMMANDS['nameCommands'] + _COMMANDS['dotless'])})"
    rf"(?![A-Za-z]))\s*\}}"
)
_COMMAND = re.compile(r"\\([A-Za-z]+)\s*")
_SPACE = re.compile(r"\\[ ,;:!]|[\s~]")
# Reading a subscript takes time that grows with its depth.
MAX_DEPTH = 8


def too_deep(group: str) -> bool:
    """Whether ``group``'s braces nest deeper than ``MAX_DEPTH``."""
    depth = 0
    for char in group:
        depth += char == "{"
        depth -= char == "}"
        if depth > MAX_DEPTH:
            return True
    return False


def is_subscript_name(group: str) -> bool:
    """Whether the parser reads a braced subscript's contents ``group`` as a
    name, rather than rejecting them: letters, digits, Greek letters, function
    names and accented letters, with one nested subscript last, or else one
    lone sign. Too deep a subscript (``too_deep``) is read as no name."""
    return not too_deep(group) and _is_name(group)


def _is_name(group: str) -> bool:
    if group.strip() in _SIGNS:
        return True
    named = False
    opened = 0
    i = 0
    while i < len(group):
        command = _COMMAND.match(group, i)
        if space := _SPACE.match(group, i):
            i = space.end()
        elif re.match(r"[A-Za-z0-9]", group[i]):
            named = True
            i += 1
        elif accented := _ACCENTED.match(group, i):
            named = True
            i = accented.end()
        elif opens := _OPENS.match(group, i):
            opened += 1
            i = opens.end()
        elif group[i] == "}" and opened:
            opened -= 1
            i += 1
        elif command and command[1] in _SUBSCRIPT_COMMANDS:
            named = True
            i = command.end()
        elif group[i] == "_":
            if group[i + 1 : i + 2] == "{":
                end = group_end(group, i + 1)
                if end is None or not _is_name(group[i + 2 : end - 1]):
                    return False
            elif token := _UNBRACED.match(group, i + 1):
                end = token.end()
                if token[0].startswith("\\") and token[0][1:] not in NAME_COMMANDS:
                    return False
            else:
                return False
            # Only the braces it sits in may close after it.
            return _SPACE.sub("", group[end:]) == "}" * opened
        else:
            return False
    return named and not opened


def _name(group: str) -> str:
    r"""The name a braced subscript's contents join as; a subscript the parser
    rejects as it is. Accents aren't read: `x_{\hat{e}}` is `x_hate` here but
    `x_e$hat` there."""
    if not is_subscript_name(group):
        return group
    group = _join_subscripts(group)
    if group.strip() in _SIGNS:
        return _SIGNS[group.strip()]
    name = re.sub(rf"\\(?:{_DECORATIVE})\{{([^{{}}]*)\}}", r"\1", group)
    return re.sub(r"\\[ ,;:!]|[\s~{}\\]", "", name)


def _join_subscripts(latex: str) -> str:
    out = ""
    i = 0
    while (sub := latex.find("_", i)) >= 0:
        out += latex[i:sub]
        end = None
        if latex[sub + 1 : sub + 2] == "{":
            end = group_end(latex, sub + 1)
            if end is None:
                return out + latex[sub:]
            name = _name(latex[sub + 2 : end - 1])
        elif token := _UNBRACED.match(latex, sub + 1):
            end = token.end()
            name = _SIGNS.get(token[0], token[0].lstrip("\\"))
        if end is None:
            out += "_"
            i = sub + 1
            continue
        space = " " if re.match(r"[A-Za-z0-9]", latex[end : end + 1]) else ""
        out += f"_{name}{space}"
        i = end
    return out + latex[i:]


def symbol_text(latex: str) -> str:
    """``latex`` with names spelled as math3d-next's parser reads them:
    ``x_{1}`` is ``x_1``, ``x_12`` is ``x_1`` times 2, ``v_{\\theta}`` is
    ``v_theta``, ``v_{+}`` is ``v_$plus`` and ``\\theta`` is ``theta``."""
    return _join_subscripts(latex).replace("\\", " ")


def depends_on(rhs: str, param: str) -> bool:
    """Whether ``rhs`` uses the symbol ``param``."""
    symbols = re.findall(r"[A-Za-z_][A-Za-z0-9_$]*", symbol_text(rhs))
    return symbol_text(param).strip() in symbols
