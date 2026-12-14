"""Write each plain ``(…)`` in math text as ``\\left(…\\right)``, and brace it
if it is an exponent: ``x^(2)`` becomes ``x^{\\left(2\\right)}``.

MathLive's bracket pairing can drop a nested plain ``(`` on edit:
``\\sin((a))`` becomes ``\\sin(a))`` (arnog/mathlive#3141). And it reads an
unbraced exponent as one character, storing ``x^(2)`` as ``x^{(}2)``. The
parser deletes ``\\left`` and ``\\right``, so it reads both forms alike.

A stored ``\\left(`` or ``\\right)`` pairs as a plain parenthesis does, as
the parser pairs it: ``(a\\left(b)\\right)`` becomes
``\\left(a\\left(b\\right)\\right)``. If that would leave one unfenced, the
stored fences are kept, and plain pairs are fenced around them.

LaTeX needs a ``\\left`` and its ``\\right`` in one brace group and one
``cases`` cell, so only a ``(`` and ``)`` in the same group and cell are fenced.
Kept as written: an unmatched ``(`` or ``)``, a ``(`` closed by ``]``,
parentheses in text such as ``\\text{…}`` or ``\\operatorname{…}``, and text with
unbalanced braces or fences.
"""

from dataclasses import dataclass, field

from scenes.legacy_scene_utils.definitions import map_math
from scenes.legacy_scene_utils.latex_tokens import SPACE, TOKEN

_PLAIN = {"\\left(": "(", "\\right)": ")"}
_TEXT = frozenset(
    {
        "\\text",
        "\\textrm",
        "\\textbf",
        "\\textit",
        "\\textsf",
        "\\texttt",
        "\\textnormal",
        "\\mbox",
        "\\operatorname",
    }
)
# Tokens that end a `cases` or `array` cell, or start or end an environment.
_CELL_BREAK = frozenset({"&", "\\\\", "\\begin", "\\end"})


@dataclass
class _Group:
    """A brace group or a ``\\left…\\right`` fence, and the plain brackets
    still open in it, each as ``(bracket, token index, follows a ^)``."""

    brace: bool
    # Inside text, such as `\text{…}` or `\operatorname{…}`.
    in_text: bool
    opens: list[tuple[str, int, bool]] = field(default_factory=list)


def _pairs(tokens: list[tuple[str, str]]) -> list[tuple[int, int, bool]] | None:
    """The token indexes of each ``(`` and ``)`` to fence, and whether they are
    an exponent; None if the braces or fences don't balance."""
    groups = [_Group(brace=True, in_text=False)]
    pairs = []
    # The last token that isn't a space: `x^ (2)` is still an exponent.
    before = None
    for i, (kind, token) in enumerate(tokens):
        group = groups[-1]
        if kind == "open" and token in "({[":
            if token == "{":
                in_text = group.in_text or before in _TEXT
                groups.append(_Group(brace=True, in_text=in_text))
            else:
                group.opens.append((token, i, before == "^"))
        elif kind == "open":
            groups.append(_Group(brace=False, in_text=group.in_text))
        elif kind == "close" and token in ")]":
            if group.opens:
                bracket, start, exponent = group.opens.pop()
                if (bracket, token) == ("(", ")") and not group.in_text:
                    pairs.append((start, i, exponent))
        elif kind == "close":
            if len(groups) == 1 or group.brace != (token == "}"):
                return None
            groups.pop()
        elif token in _CELL_BREAK:
            # A bracket open before a cell break can't be fenced.
            group.opens.clear()
        if SPACE.sub("", token):
            before = token
    return pairs if len(groups) == 1 else None


def fence(latex: str) -> str:
    """``latex`` with each plain ``(…)`` fenced, and braced if it is an
    exponent; unchanged if its braces or fences don't balance."""
    tokens = [(m.lastgroup or "", m.group()) for m in TOKEN.finditer(latex)]
    plain = [(kind, _PLAIN.get(token, token)) for kind, token in tokens]
    pairs = _pairs(plain)
    fenced = {i for start, end, _ in pairs or [] for i in (start, end)}
    stored = {i for i, (_, token) in enumerate(tokens) if token in _PLAIN}
    if not stored <= fenced:
        pairs = _pairs(tokens)
    if not pairs:
        return latex
    out = [token for _, token in tokens]
    for start, end, exponent in pairs:
        out[start] = "{\\left(" if exponent else "\\left("
        out[end] = "\\right)}" if exponent else "\\right)"
    return "".join(out)


def fence_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value fenced."""
    return map_math(properties, lambda _key, latex, _params: fence(latex))
