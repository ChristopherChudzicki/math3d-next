"""A frozen copy of scenes/legacy_scene_utils/brackets.py and the parts of
latex_tokens.py and definitions.py it uses, as of migration 0029, so later edits
there don't change what 0029 does. Django skips migration modules starting
with `_`.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass

# `other` consumes escapes such as `\{` and `\,` whole, so they don't count as
# brackets.
TOKEN = re.compile(
    r"""
    (?P<open>\\left(?![A-Za-z])(?:\\[A-Za-z]+|\\.|.)|[(\[{])
    | (?P<close>\\right(?![A-Za-z])(?:\\[A-Za-z]+|\\.|.)|[)\]}])
    | (?P<comma>,)
    | (?P<other>\\[A-Za-z]+|\\.|.)
    """,
    re.VERBOSE | re.DOTALL,
)

# Leading or trailing spaces.
SPACE = re.compile(r"^(?:\s|\\ )+|(?:\s|\\ )+$")

# Properties whose text is not math.
NOT_MATH = frozenset({"description", "color", "label", "axis", "axes"})


@dataclass(frozen=True)
class Group:
    open: str
    # Already rewritten, brackets included.
    text: str


type Node = Group | str


def text(nodes: list[Node]) -> str:
    return "".join(n if isinstance(n, str) else n.text for n in nodes)


def fold(latex: str, render: Callable[[list[Node]], str]) -> str | None:
    """``latex`` with ``render`` applied to each bracket's contents as it
    closes, innermost first, then to the top level; None if its brackets are
    unbalanced."""
    levels: list[list[Node]] = [[]]
    opens: list[str] = []
    for match in TOKEN.finditer(latex):
        if match.lastgroup == "open":
            opens.append(match.group())
            levels.append([])
        elif match.lastgroup == "close" and opens:
            body = levels.pop()
            levels[-1].append(
                Group(opens[-1], f"{opens.pop()}{render(body)}{match.group()}")
            )
        elif match.lastgroup == "close":
            return None
        else:
            levels[-1].append(match.group())
    return None if opens else render(levels[0])


def _render(nodes: list[Node]) -> str:
    out: list[str] = []
    # The last node that isn't a space: MathLive reads `\sqrt [3]` as an index.
    before: Node | None = None
    for node in nodes:
        if (
            isinstance(node, Group)
            and node.open == "["
            and node.text.endswith("]")
            and not node.text.endswith(("\\right]", "\\right\\]"))
            and before != "\\sqrt"
        ):
            out.append(f"\\left[{node.text[1:-1]}\\right]")
        else:
            out.append(text([node]))
        if isinstance(node, Group) or SPACE.sub("", node):
            before = node
    return "".join(out)


def fence(latex: str) -> str:
    """``latex`` with each plain ``[…]`` written as ``\\left[…\\right]``;
    unchanged if its brackets are unbalanced. A root's index and a ``[``
    closed by another bracket are kept."""
    fenced = fold(latex, _render)
    return latex if fenced is None else fenced


def _fence_value(value):
    if isinstance(value, str):
        return fence(value)
    if not isinstance(value, dict):
        return value
    kind = value.get("type")
    if kind == "expr":
        return {**value, "expr": fence(value["expr"])}
    if kind in ("assignment", "function"):
        return {**value, "rhs": fence(value["rhs"])}
    if kind == "array":
        return {**value, "items": [_fence_value(item) for item in value["items"]]}
    return value


def fence_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value fenced. Plain-text
    properties and an ``assignment``'s ``lhs`` are left alone."""
    return {
        key: value if key in NOT_MATH else _fence_value(value)
        for key, value in properties.items()
    }
