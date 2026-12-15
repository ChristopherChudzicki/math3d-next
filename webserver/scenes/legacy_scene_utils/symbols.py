import json
import re
from pathlib import Path

from scenes.legacy_scene_utils.mathquill import group_end

_SIGNS = {"+": "$plus", "-": "$minus"}

_UNBRACED = re.compile(r"[A-Za-z0-9+-]|\\[A-Za-z]+")

# The commands the parser reads as names in a subscript: Greek letters and
# function names. `subscript_names.json` copies them from the parser;
# symbols_test.py checks the copy.
_COMMANDS = json.loads((Path(__file__).parent / "subscript_names.json").read_text())
GREEK = frozenset(_COMMANDS["greek"])
_NAME_COMMANDS = GREEK | frozenset(_COMMANDS["functions"])
# Commands whose braced text the parser accepts as a name.
_SPLICED = re.compile(r"\\(?:operatorname|mathrm|hat|vec|bar|tilde)\s*(?=\{)")
_COMMAND = re.compile(r"\\([A-Za-z]+)\s*")
_SPACE = re.compile(r"\\[ ,;:!]|[\s~]")


def is_subscript_name(group: str) -> bool:
    """Whether the parser reads a braced subscript's contents ``group`` as a
    name, rather than rejecting them: letters, digits, Greek letters and
    function names, with one nested subscript last, or else one lone sign."""
    if group.strip() in _SIGNS:
        return True
    named = False
    i = 0
    while i < len(group):
        char = group[i]
        command = _COMMAND.match(group, i)
        if space := _SPACE.match(group, i):
            i = space.end()
        elif re.match(r"[A-Za-z0-9]", char):
            named = True
            i += 1
        elif (spliced := _SPLICED.match(group, i)) or char == "{":
            start = spliced.end() if spliced else i
            end = group_end(group, start)
            if end is None:
                return False
            group = group[:i] + group[start + 1 : end - 1] + group[end:]
        elif command and command[1] in _NAME_COMMANDS:
            named = True
            i = command.end()
        elif char == "_":
            if group[i + 1 : i + 2] == "{":
                end = group_end(group, i + 1)
                if end is None or not is_subscript_name(group[i + 2 : end - 1]):
                    return False
            elif token := _UNBRACED.match(group, i + 1):
                end = token.end()
                if token[0].startswith("\\") and token[0][1:] not in GREEK:
                    return False
            else:
                return False
            return not _SPACE.sub("", group[end:])
        else:
            return False
    return named


def _name(group: str) -> str:
    r"""The name a braced subscript's contents join as; a subscript the parser
    rejects as it is. Accents aren't read: `x_{\hat{e}}` is `x_hate` here but
    `x_e$hat` there."""
    if not is_subscript_name(group):
        return group
    group = _join_subscripts(group)
    if group.strip() in _SIGNS:
        return _SIGNS[group.strip()]
    name = re.sub(r"\\(?:operatorname|mathrm)\{([^{}]*)\}", r"\1", group)
    return re.sub(r"\\[ ,;:!]|[\s~{}\\]", "", name)


def _join_subscripts(latex: str) -> str:
    out = ""
    i = 0
    while (sub := latex.find("_", i)) >= 0:
        out += latex[i:sub]
        end = None
        if latex[sub + 1 : sub + 2] == "{":
            end = group_end(latex, sub + 1)
            name = _name(latex[sub + 2 : end - 1]) if end else ""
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
