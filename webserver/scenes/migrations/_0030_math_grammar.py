"""A frozen copy of scenes/legacy_scene_utils/math_grammar.py and the parts of
parens.py and definitions.py it uses, as of migration 0030, so later edits
there don't change what 0030 does. `TOKEN`, `SPACE` and `NOT_MATH` are 0029's
frozen copies. Django skips migration modules starting with `_`.
"""

import re
from dataclasses import dataclass, field

from scenes.migrations._0029_brackets import NOT_MATH, SPACE, TOKEN

# A `\text{…}`, which may hold an escaped brace.
_TEXT = r"(?P<text>\\text\{(?:\\.|[^{}\\])*\})"

# Operators and brackets: `_SPACES` drops a space beside one, with exceptions.
_BESIDE = r"+\-*/=<>,()\[\]{}|:;!?"

_SPACES = re.compile(
    rf"""
    {_TEXT}
    | \\[^a-zA-Z]
    # mathjs reads `2e-` as the start of a number: `2e - 3` keeps its spaces.
    | (?<=[0-9.])[eE]\ *[+\-]\ *
    # Joined, `n! = 2` would read as `n != 2`.
    | (?<=[<>=!])\ +(?==)
    # A letter, digit, `.`, script or `&` after a command keeps one space.
    | (?P<command>\\[a-zA-Z]+)\ +(?![a-zA-Z0-9._^&])
    | (?P<dropped>
        # Joined, `x_ \pi` is one name and `2. /x` the elementwise `2 ./ x`.
        # A `cases` row keeps the spaces MathLive writes: `a & b\\ -c & d`.
        (?<![&_^.])(?<!\\\\)\ +(?=[{_BESIDE}\\])
        | (?<=[{_BESIDE}])\ +(?![_^&])
        | ^\s+ | \s+$
    )
    # Any other run is kept whole, so no run is scanned twice.
    | \s+
    """,
    re.VERBOSE,
)

# A `*` or mathjs's elementwise `.*`, and the letter after it, if one is next.
_STARS = re.compile(rf"{_TEXT}|\.?\*(?=(?P<letter>[a-zA-Z])?)")


def strip_spaces(latex: str) -> str:
    """``latex`` without its spaces beside an operator, bracket, comma or
    command and at either end, but for those ``_SPACES`` keeps."""

    def kept(match: re.Match) -> str:
        if match["dropped"] is not None:
            return ""
        return match["command"] or match.group()

    return _SPACES.sub(kept, latex)


def dot_stars(latex: str) -> str:
    """``latex`` with each ``*`` and ``.*`` written as ``\\cdot``, and the
    space a letter after it needs."""

    def dotted(match: re.Match) -> str:
        if match["text"]:
            return match["text"]
        return "\\cdot " if match["letter"] else "\\cdot"

    return _STARS.sub(dotted, latex)


_PLAIN = {"\\left(": "(", "\\right)": ")"}
_TEXT_COMMANDS = frozenset(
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
                in_text = group.in_text or before in _TEXT_COMMANDS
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


def rewrite(latex: str) -> str:
    # The stars first: a space before `.*` is beside a command only as `\cdot`.
    return fence(strip_spaces(dot_stars(latex)))


def _rewrite_value(value):
    if isinstance(value, str):
        return rewrite(value)
    if not isinstance(value, dict):
        return value
    kind = value.get("type")
    if kind == "expr":
        return {**value, "expr": rewrite(value["expr"])}
    if kind == "assignment":
        return {**value, "lhs": rewrite(value["lhs"]), "rhs": rewrite(value["rhs"])}
    if kind == "function":
        params = [rewrite(param) for param in value["params"]]
        return {**value, "params": params, "rhs": rewrite(value["rhs"])}
    if kind == "array":
        return {**value, "items": [_rewrite_value(item) for item in value["items"]]}
    return value


def rewrite_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value, definition's left
    side and function parameter rewritten. Plain-text properties are left
    alone."""
    return {
        key: value if key in NOT_MATH else _rewrite_value(value)
        for key, value in properties.items()
    }
