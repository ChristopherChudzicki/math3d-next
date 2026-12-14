"""Non-ASCII legacy math written as ASCII, so it can be stored.

The parser rejects non-ASCII, and MathLive writes ``γ`` as ``\\gamma`` when a
field is edited. Each character becomes what MathLive writes for it
(``mathlive_symbols.json``, from
``packages/app-tests-e2e/scripts/mathlive_symbol_table.mjs``), with these
exceptions:

- A letter inside a longer name is written as letters: Math.js, the legacy
  app's reader, reads ``Δx`` as one name; the parser reads MathLive's
  ``\\Delta x`` as two. So ``Δx`` becomes ``Deltax`` and ``v_β`` becomes
  ``v_{beta}``.
- ``√`` before a number or one letter becomes ``\\sqrt{…}``, and subscript
  digits after a letter become ``_{…}``. MathLive writes ``\\surd`` and
  ``\\_{1}``, which the parser doesn't read as a root or a subscript.
- These stay, so the scene 404s: ``√`` before anything but a number or one
  letter, whose operand is unclear; ``½`` and full-width ``＃＄％＆＼``, whose
  ASCII forms read differently (``2\\frac12`` is 1, ``x#y`` is ``x`` and a
  comment); and superscripts, left out to keep this simple.

A character with no form as letters (``ê``) stays, and so does the whole name
it is in.
"""

import json
import re
from pathlib import Path

from scenes.legacy_scene_utils import mathquill, subscripts
from scenes.legacy_scene_utils.definitions import NOT_MATH
from scenes.legacy_scene_utils.symbols import symbol_text

_TABLE: dict[str, str] = json.loads(
    (Path(__file__).parent / "mathlive_symbols.json").read_text()
)["symbols"]

# MathLive writes `₁` as `\_{1}`; a run is braced whole, `x₁₂` as `x_{12}`.
_SUBSCRIPTS = {c: v[3:-1] for c, v in _TABLE.items() if v.startswith("\\_{")}
# Left as they are, so the scene 404s; see the module docstring.
_KEPT = {c for c, v in _TABLE.items() if v.startswith("^{")} | set("√¼½¾＃＄％＆＼")
_SYMBOLS = {c: v for c, v in _TABLE.items() if c not in _SUBSCRIPTS and c not in _KEPT}

_TOKEN = re.compile(r"\\[A-Za-z]+|\\.|.", re.DOTALL)
_COMMAND = re.compile(r"\\[A-Za-z]+")
_SUB_RUN = re.compile(rf"(?<=[^\W\d_])[{''.join(_SUBSCRIPTS)}]+")
_ROOT = re.compile(r"√(\d+(?:\.\d+)?|[^\W\d_])(?![\w.])")


def _is_name_char(token: str) -> bool:
    return len(token) == 1 and (token.isalpha() or token in "0123456789")


def command(char: str) -> str | None:
    """The command MathLive writes for ``char``, such as ``\\theta``, if any."""
    symbol = _SYMBOLS.get(char)
    return symbol if symbol is not None and _COMMAND.fullmatch(symbol) else None


def _spelled(char: str) -> str | None:
    """``char`` as letters inside a name, or None if it has none."""
    if char.isascii():
        return char
    symbol = _SYMBOLS.get(char)
    if symbol is None:
        return None
    if _COMMAND.fullmatch(symbol):
        return symbol[1:]
    return symbol if symbol.isascii() and symbol.isalnum() else None


def _name(text: str, inside: bool, braced: bool) -> str:
    """A run of letters and digits, converted. ``inside``: part of a
    subscript, which ``mathquill.rewrite`` takes whole, as React did.
    ``braced``: after a bare ``_`` or ``^``, where a run written as letters is
    braced; the parser takes one character there."""
    if text.isascii():
        return text
    letters = [c for c in text if c.isalpha()]
    if inside or len(letters) > 1:
        spelled = [s for c in text if (s := _spelled(c)) is not None]
        if len(spelled) < len(text):
            return text
        joined = "".join(spelled)
        return f"{{{joined}}}" if braced else joined
    symbol = _SYMBOLS.get(letters[0])
    return text if symbol is None else text.replace(letters[0], symbol)


def _append(out: list[str], piece: str) -> None:
    """Append ``piece``, spaced off from a command it would extend."""
    starts_with_letter = piece[:1].isascii() and piece[:1].isalpha()
    if starts_with_letter and out and mathquill.ends_in_command(out[-1], len(out[-1])):
        out.append(" ")
    if piece:
        out.append(piece)


def convert(latex: str) -> str:
    """``latex`` with non-ASCII written as ASCII where it has a form."""
    if latex.isascii():
        return latex
    latex = _ROOT.sub(r"\\sqrt{\1}", latex)
    latex = _SUB_RUN.sub(
        lambda m: f"_{{{''.join(_SUBSCRIPTS[c] for c in m.group())}}}", latex
    )
    tokens = _TOKEN.findall(latex)
    out: list[str] = []
    # Whether each open `{` is a subscript's, how many are, and where the last
    # one closed: `mathquill.rewrite` joins a run right after it (`x_{a}θ`) to
    # the subscript, unless the group ends in a command (`x_{\alpha}θ`).
    braces: list[bool] = []
    subscripts = 0
    closed: int | None = None
    i = 0
    while i < len(tokens):
        token = tokens[i]
        before = tokens[i - 1] if i else ""
        if _is_name_char(token):
            end = i
            while end < len(tokens) and _is_name_char(tokens[end]):
                end += 1
            inside = subscripts > 0 or before == "_" or closed == i - 1
            text = "".join(tokens[i:end])
            _append(out, _name(text, inside, before in ("_", "^")))
            i = end
            continue
        if token == "{":
            braces.append(before == "_")
            subscripts += before == "_"
        elif token == "}" and braces and braces.pop():
            subscripts -= 1
            if not (out and mathquill.ends_in_command(out[-1], len(out[-1]))):
                closed = i
        if (symbol := _SYMBOLS.get(token)) is not None:
            token = symbol
        _append(out, token)
        i += 1
    return "".join(out)


# A command, or a subscript ending in one, ends a name before a non-ASCII
# letter: `convert` writes `\cdotθ` as `\cdot\theta`, `x_{\beta}θ` as
# `x_{\beta}\theta`.
_COMMAND_BEFORE_NON_ASCII = re.compile(r"(\\[A-Za-z]+\}?)(?=[^\x00-\x7f])")


def _names(latex: str) -> set[str]:
    """The names in ``latex`` as the translator reads them: ``x_1`` and
    ``x_{1}`` are ``x_1``, ``\\theta`` is ``theta``."""
    latex = _COMMAND_BEFORE_NON_ASCII.sub(r"\1 ", latex)
    read = subscripts.rewrite(mathquill.rewrite(latex))
    return set(re.findall(r"[^\W\d_][\w$]*", symbol_text(read)))


def _is_math(key: str, value: object) -> bool:
    return isinstance(value, str) and key not in NOT_MATH and key != "type"


def convert_items(items: dict[str, dict]) -> dict[str, dict]:
    """``items``, a legacy scene's, with their math converted; unchanged if
    the conversion would give two of the scene's names one spelling."""
    texts = [v for item in items.values() for k, v in item.items() if _is_math(k, v)]
    if all(t.isascii() for t in texts):
        return items
    names = set().union(*map(_names, texts))
    targets = [frozenset(_names(convert(name))) for name in names]
    if len(set(targets)) < len(targets):
        return items
    return {
        item_id: {k: convert(v) if _is_math(k, v) else v for k, v in item.items()}
        for item_id, item in items.items()
    }
