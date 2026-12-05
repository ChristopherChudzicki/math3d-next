"""Remove definitions from math text that holds a value, keeping the value.

math3d-react evaluated a definition in a value to its value: ``z = x^2`` as a
surface's body, ``f(t = 0)`` as ``f(0)`` and ``[x = 1, y = 2, z = 3]`` as a
point. math3d-next rejects a definition in a value, so ``z = x^2`` becomes
``x^2``, ``f(t = 0)`` becomes ``f(0)`` and the point becomes ``[1, 2, 3]``.

A definition is a name, or a name and a parenthesized group, then ``=``, at the
start of the text, of a bracket's contents, or of a piece between ``,`` or
``;``. Text with unbalanced brackets is left as it is.
"""

import re

from scenes.legacy_scene_utils.latex_tokens import SPACE, TOKEN, Group, Node, text, trim

# A name: a letter as mathjs reads one (Latin, Greek, letter-like symbols) or a
# LaTeX command such as `\theta`, then letters or digits, then a subscript.
# Wider than latex_tokens.NAME, which is ASCII only.
_LETTER = r"(?:[A-Za-zÀ-ʯͰ-Ͽ℀-⅏]|\\[A-Za-z]+)"
_NAME = re.compile(rf"{_LETTER}(?:{_LETTER}|\d)*(?:_\{{[^{{}}]*\}}|_(?:{_LETTER}|\d))?")
_PARAMS_OPEN = frozenset({"\\left(", "("})

# Properties whose text is not math.
NOT_MATH = frozenset({"description", "color", "label", "axis", "axes"})


def _is_equals(nodes: list[Node], i: int) -> bool:
    """Whether ``nodes[i]`` is a lone ``=``, not part of ``==``, ``<=``,
    ``>=`` or ``!=``."""
    if nodes[i] != "=":
        return False
    before = nodes[i - 1] if i > 0 else None
    after = nodes[i + 1] if i + 1 < len(nodes) else None
    return before not in ("<", ">", "!", "=") and after != "="


def _is_definiendum(nodes: list[Node]) -> bool:
    """Whether ``nodes`` is a name or ``name(…)``, give or take spaces."""
    nodes = trim(nodes)
    if _NAME.fullmatch(SPACE.sub("", text(nodes))):
        return True
    return (
        bool(nodes)
        and isinstance(nodes[-1], Group)
        and nodes[-1].open in _PARAMS_OPEN
        and bool(_NAME.fullmatch(SPACE.sub("", text(nodes[:-1]))))
    )


def _leading_spaces(nodes: list[Node]) -> int:
    count = 0
    while count < len(nodes) and not SPACE.sub("", text(nodes[count : count + 1])):
        count += 1
    return count


def _drop_definitions(piece: list[Node], removed: list[str]) -> list[Node]:
    """``piece`` without the definitions it starts with. The spaces before a
    definition stay; those after its ``=`` go."""
    while True:
        equals = next((i for i in range(len(piece)) if _is_equals(piece, i)), None)
        if equals is None or not _is_definiendum(piece[:equals]):
            return piece
        removed.append(SPACE.sub("", text(piece[: equals + 1])))
        value = piece[equals + 1 :]
        piece = piece[: _leading_spaces(piece)] + value[_leading_spaces(value) :]


def _render(nodes: list[Node], removed: list[str]) -> str:
    """``nodes`` with definitions removed from each piece between ``,`` or
    ``;``. The appended ``,`` ends the last piece."""
    out: list[str] = []
    start = 0
    for i, node in enumerate(nodes + [","]):
        if node in (",", ";"):
            out.append(text(_drop_definitions(nodes[start:i], removed)))
            if i < len(nodes):
                out.append(node)
            start = i + 1
    return "".join(out)


def rewrite(latex: str) -> tuple[str, list[str]]:
    """``latex`` without its definitions, and the definitions removed, such as
    ``z =``."""
    if "=" not in latex:
        return latex, []
    removed: list[str] = []
    # Groups are rewritten as they close, innermost first.
    levels: list[list[Node]] = [[]]
    opens: list[str] = []
    for match in TOKEN.finditer(latex):
        if match.lastgroup == "open":
            opens.append(match.group())
            levels.append([])
        elif match.lastgroup == "close" and opens:
            body = levels.pop()
            # A subscript's braces are not a bracket: `a_{b=1}` names `a_b`.
            subscript = levels[-1][-1:] == ["_"]
            rendered = text(body) if subscript else _render(body, removed)
            levels[-1].append(
                Group(opens[-1], f"{opens.pop()}{rendered}{match.group()}")
            )
        elif match.lastgroup == "close":
            return latex, []
        else:
            levels[-1].append(match.group())
    if opens:
        return latex, []
    return _render(levels[0], removed), removed


def _rewrite_value(value, removed: list[str]):
    """``value``, a stored property, with its math text rewritten."""
    if isinstance(value, str):
        rewritten, found = rewrite(value)
        removed += found
        return rewritten
    if not isinstance(value, dict):
        return value
    kind = value.get("type")
    if kind == "expr":
        return {**value, "expr": _rewrite_value(value["expr"], removed)}
    if kind in ("assignment", "function"):
        return {**value, "rhs": _rewrite_value(value["rhs"], removed)}
    if kind == "array":
        return {
            **value,
            "items": [_rewrite_value(item, removed) for item in value["items"]],
        }
    return value


def rewrite_properties(properties: dict) -> tuple[dict, list[tuple[str, str]]]:
    """``properties``, a stored item's, with each definition in a math value
    removed, and the ``(key, definition)`` pairs removed. An ``assignment``'s
    ``lhs`` is left alone."""
    removed: list[tuple[str, str]] = []
    rewritten = {}
    for key, value in properties.items():
        found: list[str] = []
        rewritten[key] = value if key in NOT_MATH else _rewrite_value(value, found)
        removed += [(key, definition) for definition in found]
    return rewritten, removed
