"""Rewrite forms that math3d-react's mathjs 3 reads differently from
math3d-next's mathjs 15.

- ``z.re`` and ``z.im`` become ``\\operatorname{re}(z)`` and
  ``\\operatorname{im}(z)``. mathjs 15 reads a property only of a plain object
  or array, so ``.re`` of a complex number throws.
- ``v[[n]]`` becomes ``v[n]``. mathjs 3 gave the element, mathjs 15 a
  one-element vector. A ``[[…]]`` that doesn't follow an operand is a matrix.
- ``diff(f)(t)`` becomes ``diff(f, t)``, as math3d-react's ``preprocessHOFs``
  rewrote it; mathjs reads it as ``diff(f)`` times ``(t)``. Likewise
  ``unitT``, ``unitN`` and ``unitB``.

Expressions with unbalanced brackets are kept.
"""

import re

from scenes.legacy_scene_utils.latex_tokens import TOKEN, Group, Node, fold, text

_HOFS = frozenset({"{diff}", "{unitT}", "{unitN}", "{unitB}"})
_CALL_OPEN = frozenset({"\\left(", "\\left["})
_PROPERTIES = ("re", "im")
_PAREN = ("\\left(", "\\right)")
_SQUARE = ("\\left[", "\\right]")
_COMMAND = re.compile(r"\\[A-Za-z]+")
# Commands that are operators, not names or functions.
_OPERATORS = frozenset(
    {
        *("\\cdot", "\\times", "\\div", "\\pm", "\\mp"),
        *("\\le", "\\ge", "\\ne", "\\leq", "\\geq", "\\neq", "\\lt", "\\gt"),
        *("\\land", "\\lor", "\\neg", "\\to"),
    }
)


def _is_char(node: Node) -> bool:
    return (
        isinstance(node, str) and len(node) == 1 and node.isascii() and node.isalnum()
    )


def _braced(node: Node) -> bool:
    return isinstance(node, Group) and node.open == "{"


def _is_space(node: Node) -> bool:
    return node in (" ", "\\ ")


def _name_start(nodes: list[Node], end: int) -> int | None:
    """Where the name ending just before ``nodes[end]`` starts: letters and
    digits from a letter, with an optional subscript, an ``\\operatorname``,
    or a LaTeX command such as ``\\sin`` or ``\\theta``."""
    if end >= 2 and nodes[end - 2] == "\\operatorname" and _braced(nodes[end - 1]):
        return end - 2
    i = end
    if (
        i >= 2
        and nodes[i - 2] == "_"
        and (_is_char(nodes[i - 1]) or _braced(nodes[i - 1]))
    ):
        i -= 2
    if (
        i > 0
        and isinstance(nodes[i - 1], str)
        and _COMMAND.fullmatch(nodes[i - 1])
        and nodes[i - 1] not in _OPERATORS
    ):
        return i - 1
    start = i
    while start > 0 and _is_char(nodes[start - 1]):
        start -= 1
    while start < i and str(nodes[start]).isdigit():
        start += 1
    return start if start < i else None


def _operand_start(nodes: list[Node], end: int) -> int | None:
    """Where the operand ending just before ``nodes[end]`` starts: a name,
    optionally called or indexed, or a bracketed group."""
    if (
        end > 0
        and isinstance(nodes[end - 1], Group)
        and nodes[end - 1].open in _CALL_OPEN
    ):
        start = _name_start(nodes, end - 1)
        return end - 1 if start is None else start
    return _name_start(nodes, end)


def _inner(group: Group, brackets: tuple[str, str]) -> str:
    return group.text[len(brackets[0]) : -len(brackets[1])]


def _hof_calls(nodes: list[Node]) -> list[Node]:
    out: list[Node] = []
    i = 0
    while i < len(nodes):
        node = nodes[i]
        is_hof = (
            node == "\\operatorname"
            and i + 2 < len(nodes)
            and _braced(nodes[i + 1])
            and nodes[i + 1].text in _HOFS
            and isinstance(nodes[i + 2], Group)
            and nodes[i + 2].open == "\\left("
        )
        if is_hof:
            j = i + 3
            while j < len(nodes) and _is_space(nodes[j]):
                j += 1
            call = nodes[j] if j < len(nodes) else None
            if (
                isinstance(call, Group)
                and call.open == "\\left("
                and _inner(call, _PAREN)
            ):
                f, args = _inner(nodes[i + 2], _PAREN), _inner(call, _PAREN)
                merged = f"\\left({f},{args}\\right)"
                out += [node, nodes[i + 1], Group("\\left(", merged)]
                i = j + 1
                continue
        out.append(node)
        i += 1
    return out


def _single_index(group: Group) -> str | None:
    """``n`` if ``group`` is ``[[n]]`` with one index, else None."""
    outer, inner = _SQUARE[0] * 2, _SQUARE[1] * 2
    written = group.text
    if not (written.startswith(outer) and written.endswith(inner)):
        return None
    body = written[len(outer) : -len(inner)]
    depth = 0
    for match in TOKEN.finditer(body):
        kind = match.lastgroup
        if kind == "open":
            depth += 1
        elif kind == "close":
            depth -= 1
            # The first bracket closes before the end: `[[a], [b]]`.
            if depth < 0:
                return None
        elif depth == 0 and (kind == "comma" or match.group() in (";", ":")):
            return None
    return body if body and depth == 0 else None


def _double_indexes(nodes: list[Node]) -> list[Node]:
    out = list(nodes)
    for i, node in enumerate(out):
        if not (isinstance(node, Group) and node.open == _SQUARE[0]):
            continue
        index = _single_index(node)
        if index is not None and _operand_start(out, i) is not None:
            out[i] = Group(_SQUARE[0], f"{_SQUARE[0]}{index}{_SQUARE[1]}")
    return out


def _properties(nodes: list[Node]) -> list[Node]:
    out = list(nodes)
    i = 0
    while i < len(out):
        word = "".join(str(n) for n in out[i + 1 : i + 3])
        is_property = (
            out[i] == "."
            and word in _PROPERTIES
            and all(_is_char(n) for n in out[i + 1 : i + 3])
            and not (i + 3 < len(out) and _is_char(out[i + 3]))
        )
        start = _operand_start(out, i) if is_property else None
        if start is not None:
            call = Group("\\left(", f"\\left({text(out[start:i])}\\right)")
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
