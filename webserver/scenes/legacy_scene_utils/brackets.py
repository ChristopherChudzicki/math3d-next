"""Write each plain ``[…]`` in math text as ``\\left[…\\right]``.

MathLive pairs a retyped ``[`` with a ``\\right]`` but not with a plain ``]``,
so deleting and retyping the ``[`` of a plain ``[…]`` leaves a stray ``]`` and an
error in the field. The parser reads both forms alike.

Kept as written: a root's index, as in ``\\sqrt[3]{x}``; a ``[`` closed by
another bracket, as in ``[a)``; and text with unbalanced brackets.
"""

from scenes.legacy_scene_utils.definitions import map_math
from scenes.legacy_scene_utils.latex_tokens import SPACE, Group, Node, fold, text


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
    """``latex`` with each plain ``[…]`` fenced; unchanged if its brackets are
    unbalanced."""
    fenced = fold(latex, _render)
    return latex if fenced is None else fenced


def fence_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value fenced."""
    return map_math(properties, lambda _key, latex, _params: fence(latex))
