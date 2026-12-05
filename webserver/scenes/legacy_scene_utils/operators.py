"""Rewrite math3d-react's vector operators, which math3d-next doesn't have.

math3d-react reads ``a|b`` as ``dot(a, b)`` and ``a\\&b`` as ``cross(a, b)``
(MathQuill stores ``&`` escaped). Like mathjs's bitwise operators, they bind
looser than arithmetic and relational operators, and ``\\&`` binds tighter
than ``|``, so an operand runs to the enclosing bracket, comma, semicolon or
assignment.

``|`` becomes ``\\cdot``, since math3d-next multiplies two vectors to their dot
product, and ``\\&`` becomes ``\\operatorname{cross}``. Expressions whose
reading is unclear are kept: an empty operand (as in ``|z|<1``), ``\\&\\&``,
logical or conditional operators, which bind looser still, and unbalanced
brackets. ``\\left|…\\right|`` is a bracket, not an operator.
"""

import re
from functools import reduce

from scenes.legacy_scene_utils.latex_tokens import (
    NAME,
    TOKEN,
    Group,
    Node,
    fold,
    is_lone_equals,
    text,
    trim,
)

_DOT, _CROSS = "|", "\\&"

# react's preprocessing turns `\operatorname{and}` and `\land` into symbols,
# so only bare words reach mathjs as logical operators.
_UNCLEAR = re.compile(
    r"\\&(?:\s|\\\ )*\\&|\?|(?<![A-Za-z_\\])(?:and|or|xor)(?![A-Za-z0-9_])"
)
_NUMBER = re.compile(r"[0-9]*\.?[0-9]+")
_CALLEE = re.compile(rf"\\operatorname\{{[A-Za-z]+\}}|{NAME.pattern}")
_CALL_OPEN = frozenset({"\\left(", "\\left[", "(", "["})


def _split(nodes: list[Node], operator: str) -> list[list[Node]]:
    pieces: list[list[Node]] = [[]]
    for node in nodes:
        if node == operator:
            pieces.append([])
        else:
            pieces[-1].append(node)
    return pieces


def _is_atom(nodes: list[Node]) -> bool:
    """Whether ``\\cdot`` can take the operand unparenthesized: a name, number,
    bracketed group, or call."""
    written = text(nodes)
    if NAME.fullmatch(written) or _NUMBER.fullmatch(written):
        return True
    last = nodes[-1]
    if not (isinstance(last, Group) and last.open in _CALL_OPEN):
        return False
    callee = text(nodes[:-1])
    return not callee or bool(_CALLEE.fullmatch(callee))


def _segment(nodes: list[Node], kept: list[str]) -> str:
    written = text(nodes)
    if _DOT not in nodes and _CROSS not in nodes:
        return written
    if _UNCLEAR.search("".join(n for n in nodes if isinstance(n, str))):
        kept.append(written)
        return written

    factors: list[str] = []
    for piece in _split(nodes, _DOT):
        piece = trim(piece)
        operands = [text(trim(operand)) for operand in _split(piece, _CROSS)]
        if not all(operands):
            kept.append(written)
            return written
        if len(operands) > 1:
            factors.append(
                reduce(
                    lambda a, b: f"\\operatorname{{cross}}\\left({a},{b}\\right)",
                    operands,
                )
            )
        elif _is_atom(piece):
            factors.append(operands[0])
        else:
            factors.append(f"\\left({operands[0]}\\right)")
    return reduce(lambda a, b: f"{a}\\cdot{' ' if b[0].isalnum() else ''}{b}", factors)


def _is_separator(nodes: list[Node], i: int) -> bool:
    """Whether ``nodes[i]`` ends an operand: a comma, semicolon or
    assignment."""
    return nodes[i] in (",", ";") or is_lone_equals(nodes, i)


def _render(nodes: list[Node], kept: list[str]) -> str:
    out: list[str] = []
    start = 0
    for i in range(len(nodes)):
        if _is_separator(nodes, i):
            out += [_segment(nodes[start:i], kept), text(nodes[i : i + 1])]
            start = i + 1
    out.append(_segment(nodes[start:], kept))
    return "".join(out)


def rewrite(latex: str) -> tuple[str, list[str]]:
    """``latex`` with ``|`` and ``\\&`` rewritten, and the expressions it
    kept."""
    if _DOT not in latex and _CROSS not in latex:
        return latex, []
    kept: list[str] = []
    rewritten = fold(latex, lambda nodes: _render(nodes, kept))
    if rewritten is not None:
        return rewritten, kept
    bare = any(
        m.lastgroup == "other" and m.group() in (_DOT, _CROSS)
        for m in TOKEN.finditer(latex)
    )
    return latex, [latex] if bare else []
