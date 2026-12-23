"""A frozen copy of scenes/legacy_scene_utils/math_grammar.py and the part of
definitions.py it uses, as of migration 0030, so later edits there don't change
what 0030 does. Django skips migration modules starting with `_`.
"""

import re

# A `\text{…}`, which may hold an escaped brace.
_TEXT = r"(?P<text>\\text\{(?:\\.|[^{}\\])*\})"

# Operators and brackets: `_SPACES` drops a space beside one, with exceptions.
_BESIDE = r"+\-*/=<>,()\[\]{}|:;!?"

_SPACES = re.compile(
    rf"""
    {_TEXT}
    | (?P<escape>\\[^a-zA-Z])
    # mathjs reads `2e-` as the start of a number: `2e - 3` keeps its spaces.
    | (?P<exponent>(?<=[0-9.])[eE]\ *[+\-]\ *)
    # A letter, digit, `.`, script or `&` after a command keeps one space.
    | (?P<command>\\[a-zA-Z]+)\ +(?![a-zA-Z0-9._^&])
    # Joined, `x_ \pi` is one name and `2. /x` the elementwise `2 ./ x`. A
    # cell's `& ` stays as MathLive writes it.
    | (?<![&_^.])\ +(?=[{_BESIDE}\\])
    | (?<=[{_BESIDE}])\ +(?![_^])
    | ^\s+ | \s+$
    """,
    re.VERBOSE,
)

# A `*`, and the letter after it, if one is next.
_STARS = re.compile(rf"{_TEXT}|\*(?=(?P<letter>[a-zA-Z])?)")

# An escape such as `\(` or `\{` is one token, so it is no bracket.
# `\leftarrow` is a command, not a fence.
_TOKEN = re.compile(
    rf"""
    {_TEXT}
    | (?P<opens> \\left(?![a-zA-Z])\\?. | \\begin\{{[a-z]+\}} )
    | (?P<closes> \\right(?![a-zA-Z])\\?. | \\end\{{[a-z]+\}} )
    | \\. | [{{}}()&]
    """,
    re.VERBOSE,
)

# Properties whose text is not math.
NOT_MATH = frozenset({"description", "color", "label", "axis", "axes"})


def strip_spaces(latex: str) -> str:
    """``latex`` without its spaces beside an operator, bracket, comma or
    command and at either end, but for those ``_SPACES`` keeps."""

    def kept(match: re.Match) -> str:
        return (
            match["text"]
            or match["escape"]
            or match["exponent"]
            or match["command"]
            or ""
        )

    return _SPACES.sub(kept, latex)


def dot_stars(latex: str) -> str:
    """``latex`` with each ``*`` written as ``\\cdot``, and the space a
    letter after it needs."""

    def dotted(match: re.Match) -> str:
        if match["text"]:
            return match["text"]
        return "\\cdot " if match["letter"] else "\\cdot"

    return _STARS.sub(dotted, latex)


def fence_pairs(latex: str) -> str:
    """``latex`` with a ``(`` and its ``)`` written as ``\\left(`` and
    ``\\right)`` when both are in one brace group, fence, environment and
    ``cases`` cell."""
    out = list(latex)
    # The index of each `(` still open, by group, innermost group last.
    groups: list[list[int]] = [[]]
    for match in _TOKEN.finditer(latex):
        token = match.group()
        if match["text"]:
            continue
        if token == "{" or match["opens"]:
            groups.append([])
        elif token == "}" or match["closes"]:
            if len(groups) > 1:
                groups.pop()
        elif token in ("&", "\\\\"):
            # A `(` open before a cell break can't be fenced.
            groups[-1] = []
        elif token == "(":
            groups[-1].append(match.start())
        elif token == ")" and groups[-1]:
            out[groups[-1].pop()] = "\\left("
            out[match.start()] = "\\right)"
    return "".join(out)


def rewrite(latex: str) -> str:
    return fence_pairs(dot_stars(strip_spaces(latex)))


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
