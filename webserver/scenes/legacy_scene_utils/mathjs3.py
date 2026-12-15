"""Rewrite legacy forms that math3d-next reads differently from math3d-react.

- ``z.re`` and ``z.im`` become ``\\operatorname{re}(z)`` and
  ``\\operatorname{im}(z)``. mathjs 15 reads a property only of a plain object,
  so ``.re`` of a complex number throws.
- ``v[[n]]`` becomes ``v[n]``: mathjs 3 gave the element, mathjs 15 a
  one-element vector. A ``[[…]]`` with more than one index, or that doesn't
  follow an operand, is kept.
- ``diff(f)(t)`` becomes ``diff(f, t)``, as math3d-react's ``preprocessHOFs``
  rewrote it; mathjs 15 reads it as ``diff(f)`` times ``(t)``. Likewise
  ``unitT``, ``unitN`` and ``unitB``.

Expressions with unbalanced brackets are kept.
"""

import re
from typing import TypeGuard

from scenes.legacy_scene_utils.latex_tokens import CALLEE, Group, Node, fold, text

_HOFS = frozenset({"{diff}", "{unitT}", "{unitN}", "{unitB}"})
_CALL_OPEN = frozenset({"\\left(", "\\left["})
_PROPERTIES = ("re", "im")
_PAREN = ("\\left(", "\\right)")
_SQUARE = ("\\left[", "\\right]")
_SINGLE_INDEX = re.compile(r"\\left\[\\left\[([^\[\],;:]+)\\right\]\\right\]")
# Commands that are operators, not names or functions.
_OPERATORS = frozenset(
    {
        *("\\cdot", "\\times", "\\div", "\\pm", "\\mp"),
        *("\\le", "\\ge", "\\ne", "\\leq", "\\geq", "\\neq", "\\lt", "\\gt"),
        *("\\land", "\\lor", "\\neg", "\\to"),
    }
)


def _group(node: Node | None, open_: str) -> TypeGuard[Group]:
    return isinstance(node, Group) and node.open == open_


def _is_char(node: Node) -> bool:
    return (
        isinstance(node, str) and len(node) == 1 and node.isascii() and node.isalnum()
    )


def _operand_start(nodes: list[Node], end: int) -> int | None:
    """Where the operand ending just before ``nodes[end]`` starts: a name (not
    an operator such as ``\\cdot``) with one call or index, a bare name, or a
    bracketed group."""
    called = end > 0 and any(_group(nodes[end - 1], o) for o in _CALL_OPEN)
    stop = end - 1 if called else end
    for start in _callee_starts(nodes, stop):
        written = text(nodes[start:stop])
        if nodes[start] not in _OPERATORS and CALLEE.fullmatch(written):
            return start
    return stop if called else None


def _callee_starts(nodes: list[Node], stop: int) -> list[int]:
    """In order, the only places a callee ending just before ``nodes[stop]``
    can start: a few nodes back, or the first letter of a run of letters and
    digits before ``stop`` or before a subscript ending there."""
    starts = {stop - 1, stop - 2, stop - 3}
    for run_end in (stop, stop - 2):
        start = run_end
        while start > 0 and _is_char(nodes[start - 1]):
            start -= 1
        while start < run_end and not str(nodes[start]).isalpha():
            start += 1
        starts.add(start)
    return sorted(start for start in starts if 0 <= start < stop)


def _inner(group: Group, brackets: tuple[str, str]) -> str:
    return group.text[len(brackets[0]) : -len(brackets[1])]


def _hof_calls(nodes: list[Node]) -> list[Node]:
    out: list[Node] = []
    i = 0
    while i < len(nodes):
        node = nodes[i]
        name = nodes[i + 1] if i + 1 < len(nodes) else None
        f = nodes[i + 2] if i + 2 < len(nodes) else None
        if (
            node == "\\operatorname"
            and _group(name, "{")
            and name.text in _HOFS
            and _group(f, _PAREN[0])
        ):
            j = i + 3
            while j < len(nodes) and nodes[j] in (" ", "\\ "):
                j += 1
            call = nodes[j] if j < len(nodes) else None
            if _group(call, _PAREN[0]):
                args = f"{_inner(f, _PAREN)},{_inner(call, _PAREN)}"
                out += [node, name, Group(_PAREN[0], f"\\left({args}\\right)")]
                i = j + 1
                continue
        out.append(node)
        i += 1
    return out


def _double_indexes(nodes: list[Node]) -> list[Node]:
    out = list(nodes)
    for i, node in enumerate(out):
        index = _SINGLE_INDEX.fullmatch(node.text) if isinstance(node, Group) else None
        if index and _operand_start(out, i) is not None:
            out[i] = Group(_SQUARE[0], f"{_SQUARE[0]}{index[1]}{_SQUARE[1]}")
    return out


def _properties(nodes: list[Node]) -> list[Node]:
    out = list(nodes)
    i = 0
    while i < len(out):
        word = "".join(str(n) for n in out[i + 1 : i + 3]) if out[i] == "." else ""
        is_property = word in _PROPERTIES and not (
            i + 3 < len(out) and _is_char(out[i + 3])
        )
        start = _operand_start(out, i) if is_property else None
        if start is not None:
            call = Group(_PAREN[0], f"\\left({text(out[start:i])}\\right)")
            out[start : i + 3] = ["\\operatorname", Group("{", f"{{{word}}}"), call]
            i = start + 3
            continue
        i += 1
    return out


def _render(nodes: list[Node]) -> str:
    return text(_properties(_double_indexes(_hof_calls(nodes))))


def rewrite(latex: str) -> str:
    """``latex`` with each form rewritten; unchanged if its brackets are
    unbalanced."""
    rewritten = fold(latex, _render)
    return latex if rewritten is None else rewritten
