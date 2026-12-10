"""A frozen copy of scenes/legacy_scene_utils/brackets.py and the part of
definitions.py it uses, as of migration 0029, so later edits there don't change
what 0029 does. The tokens come from 0028's frozen copy. Django skips migration
modules starting with `_`.
"""

import re

from scenes.migrations._0028_definitions import NOT_MATH, SPACE, Group, Node, fold, text

# A row gap's dimension, as the parser's `casesRule` reads one.
_ROW_GAP = re.compile(r"\[\s*-?[\d.]+\s*[a-z]{2}\s*\]")


def _render(nodes: list[Node]) -> str:
    out: list[str] = []
    # The last node that isn't a space: `\sqrt [3]` is still an index, and
    # `\\ [4pt]` still a row gap.
    before: Node | None = None
    for node in nodes:
        if (
            isinstance(node, Group)
            and node.open == "["
            and node.text.endswith("]")
            and not node.text.endswith(("\\right]", "\\right\\]"))
            and before != "\\sqrt"
            and not (before == "\\\\" and _ROW_GAP.fullmatch(node.text))
        ):
            out.append(f"\\left[{node.text[1:-1]}\\right]")
        else:
            out.append(text([node]))
        if isinstance(node, Group) or SPACE.sub("", node):
            before = node
    return "".join(out)


def fence(latex: str) -> str:
    """``latex`` with each plain ``[…]`` written as ``\\left[…\\right]``;
    unchanged if its brackets are unbalanced. A root's index, a row gap and a
    ``[`` closed by another bracket are kept."""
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
