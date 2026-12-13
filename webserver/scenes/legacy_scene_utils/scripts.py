"""Rewrite subscripts and exponents that MathLive changes on edit, each to a form
the parser reads the same.

- A second subscript joins the first, and a third nests in the second:
  ``x_{a}_b`` becomes ``x_{a_{b}}``, the form MathLive writes. On edit MathLive
  stores ``x_{a}_b`` as ``x_{ab}``; the parser reads ``x_{a}_b`` and
  ``x_{a_{b}}`` alike, as the name ``x_a_b``.
- A second exponent joins the first, which keeps its braces: ``e^{-a}^2``
  becomes ``e^{{-a}^{2}}``; the parser reads both as ``e^((-a)^2)``. Chains join
  from the right, so ``e^{a}^{b}^{c}`` still reads ``e^(a^(b^c))``. An exponent
  followed by anything but an operator looser than ``^``, as in ``e^{a}^b!``,
  is kept as written: joining could bind that to the whole.
- An exponent that starts with ``.`` is braced: ``x^.5`` becomes ``x^{.5}``.
  MathLive reads an unbraced exponent as one character and stores ``x^{.}5``.

The joins leave text with unbalanced brackets as it is.
"""

import re
from typing import TypeGuard

from scenes.legacy_scene_utils.definitions import map_math
from scenes.legacy_scene_utils.latex_tokens import SPACE, Group, Node, fold, text

_ONE = re.compile(r"[A-Za-z0-9]")
_DECIMAL_EXPONENT = re.compile(r"(?<!\\)\^(\.\d++(?:[eE][-+]?\d++)?)(?![eE][-+])")
# What can follow a joined exponent without binding to its last part.
_LOOSER_THAN_POWER = frozenset(
    {"+", "-", "*", "/", ",", "=", "<", ">", "&", "\\\\", "\\cdot", "\\times"}
)


def _braced(node: Node | None) -> TypeGuard[Group]:
    return isinstance(node, Group) and node.open == "{" and node.text.endswith("}")


def _script(nodes: list[Node], i: int, script: str) -> str | None:
    """The contents of the ``script`` at ``nodes[i]``, if a braced group or one
    letter or digit follows it, as the parser reads a script."""
    if nodes[i : i + 1] != [script] or i + 1 >= len(nodes):
        return None
    after = nodes[i + 1]
    if _braced(after):
        return after.text[1:-1]
    return after if isinstance(after, str) and _ONE.fullmatch(after) else None


def _ends_exponent(nodes: list[Node], end: int) -> bool:
    """Whether a second exponent ending at ``end`` is safe to join: nothing that
    binds tighter than ``^`` follows it, so joining keeps the parser's
    right-to-left reading."""
    rest = [node for node in nodes[end:] if SPACE.sub("", text([node]))]
    return not rest or rest[0] in _LOOSER_THAN_POWER


def _join(nodes: list[Node]) -> str:
    out = list(nodes)
    for i in range(len(out) - 1, -1, -1):
        script, first = out[i], out[i + 1] if i + 1 < len(out) else None
        if script not in ("_", "^") or not _braced(first):
            continue
        # The scripts that follow the first, each nested in the one before.
        seconds = []
        j = i + 2
        while (second := _script(out, j, script)) is not None:
            seconds.append(second)
            j += 2
        if not seconds or (
            script == "^" and (len(seconds) > 1 or not _ends_exponent(out, j))
        ):
            continue
        joined = first.text[1:-1]
        if script == "^":
            joined = f"{{{joined}}}^{{{seconds[0]}}}"
        else:
            nested = seconds[-1]
            for second in reversed(seconds[:-1]):
                nested = f"{second}_{{{nested}}}"
            joined = f"{joined}_{{{nested}}}"
        out[i + 1 : j] = [Group("{", f"{{{joined}}}")]
    return text(out)


def rewrite(latex: str) -> str:
    latex = _DECIMAL_EXPONENT.sub(r"^{\1}", latex)
    joined = fold(latex, _join)
    return latex if joined is None else joined


def rewrite_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value and definition's
    left side rewritten."""
    return map_math(properties, lambda _key, latex, _params: rewrite(latex), lhs=True)
