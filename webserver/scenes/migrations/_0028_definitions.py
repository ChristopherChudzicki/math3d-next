"""A frozen copy of scenes/legacy_scene_utils/definitions.py and the parts of
latex_tokens.py it uses, as of migration 0028, so later edits there don't
change what 0028 does. Django skips migration modules starting with `_`.
"""

import re
from collections.abc import Callable, Collection
from dataclasses import dataclass

# `other` consumes escapes such as `\{` and `\,` whole, so they don't count as
# brackets or commas.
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


@dataclass(frozen=True)
class Group:
    open: str
    # Already rewritten, brackets included.
    text: str


type Node = Group | str


def text(nodes: list[Node]) -> str:
    return "".join(n if isinstance(n, str) else n.text for n in nodes)


def trim(nodes: list[Node]) -> list[Node]:
    """``nodes`` without leading or trailing spaces."""
    start, end = 0, len(nodes)
    while start < end and not SPACE.sub("", text(nodes[start : start + 1])):
        start += 1
    while end > start and not SPACE.sub("", text(nodes[end - 1 : end])):
        end -= 1
    return nodes[start:end]


def is_lone_equals(nodes: list[Node], i: int) -> bool:
    """Whether ``nodes[i]`` is a lone ``=``, not part of ``==``, ``<=``,
    ``>=`` or ``!=``."""
    if nodes[i] != "=":
        return False
    before = nodes[i - 1] if i > 0 else None
    after = nodes[i + 1] if i + 1 < len(nodes) else None
    return before not in ("<", ">", "!", "=") and after != "="


def fold(
    latex: str, render: Callable[[list[Node]], str], *, subscripts: bool = False
) -> str | None:
    """``latex`` with ``render`` applied to each bracket's contents as it
    closes, innermost first, then to the top level; None if its brackets are
    unbalanced. With ``subscripts``, a subscript's braces are kept as written:
    the parser removes them, so they are not a bracket."""
    levels: list[list[Node]] = [[]]
    opens: list[str] = []
    for match in TOKEN.finditer(latex):
        if match.lastgroup == "open":
            opens.append(match.group())
            levels.append([])
        elif match.lastgroup == "close" and opens:
            body = levels.pop()
            raw = subscripts and levels[-1][-1:] == ["_"]
            rendered = text(body) if raw else render(body)
            levels[-1].append(
                Group(opens[-1], f"{opens.pop()}{rendered}{match.group()}")
            )
        elif match.lastgroup == "close":
            return None
        else:
            levels[-1].append(match.group())
    return None if opens else render(levels[0])


# A name: a letter as mathjs reads one (Latin, Greek, letter-like symbols) or a
# LaTeX command such as `\theta`, then letters or digits, then an optional
# subscript. latex_tokens.NAME takes ASCII letters only.
_LETTER = r"(?:[A-Za-zÀ-ʯͰ-Ͽ℀-⅏]|\\[A-Za-z]+)"
_NAME = re.compile(rf"{_LETTER}(?:{_LETTER}|\d)*(?:_\{{[^{{}}]*\}}|_(?:{_LETTER}|\d))?")
_PARAMS_OPEN = frozenset({"\\left(", "("})

# Properties whose text is not math.
NOT_MATH = frozenset({"description", "color", "label", "axis", "axes"})


def _definiendum(nodes: list[Node]) -> str | None:
    """The name ``nodes`` defines, if they are a name or ``name(…)``, give or
    take spaces."""
    nodes = trim(nodes)
    if _NAME.fullmatch(text(nodes)):
        return text(nodes)
    if nodes and isinstance(nodes[-1], Group) and nodes[-1].open in _PARAMS_OPEN:
        name = text(trim(nodes[:-1]))
        return name if _NAME.fullmatch(name) else None
    return None


def _reads(latex: str, name: str) -> int:
    """How many times ``latex`` writes ``name``, not as part of a longer name,
    a command or a subscript."""
    before = "" if name.startswith("\\") else r"(?<![^\W\d])(?<![\\_])(?<!_\{)"
    return len(re.findall(rf"{before}{re.escape(name)}(?![^\W_]|_)", latex))


def _leading_spaces(nodes: list[Node]) -> int:
    count = 0
    while count < len(nodes) and not SPACE.sub("", text(nodes[count : count + 1])):
        count += 1
    return count


def _drop_definitions(
    piece: list[Node], latex: str, params: Collection[str], removed: list[str]
) -> list[Node]:
    """``piece`` without the definitions it starts with. The spaces before a
    definition stay; those after its ``=`` go."""
    while True:
        equals = next((i for i in range(len(piece)) if is_lone_equals(piece, i)), None)
        if equals is None:
            return piece
        name = _definiendum(piece[:equals])
        if name is None or (name not in params and _reads(latex, name) > 1):
            return piece
        removed.append(SPACE.sub("", text(piece[: equals + 1])))
        value = piece[equals + 1 :]
        piece = piece[: _leading_spaces(piece)] + value[_leading_spaces(value) :]


def rewrite(latex: str, params: Collection[str] = ()) -> tuple[str, list[str]]:
    """``latex`` without its definitions, and the definitions removed, such as
    ``z =``. ``params`` are the parameters of the item function ``latex`` is
    the body of."""
    if "=" not in latex:
        return latex, []
    removed: list[str] = []

    def render(nodes: list[Node]) -> str:
        """``nodes`` with definitions removed from each piece between ``,`` or
        ``;``. The appended ``,`` ends the last piece."""
        out: list[str] = []
        start = 0
        for i, node in enumerate(nodes + [","]):
            if node in (",", ";"):
                piece = _drop_definitions(nodes[start:i], latex, params, removed)
                out.append(text(piece))
                if i < len(nodes):
                    out.append(node)
                start = i + 1
        return "".join(out)

    rewritten = fold(latex, render, subscripts=True)
    return (latex, []) if rewritten is None else (rewritten, removed)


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
    if kind == "assignment":
        return {**value, "rhs": _rewrite_value(value["rhs"], removed)}
    if kind == "function":
        rhs, found = rewrite(value["rhs"], value["params"])
        removed += found
        return {**value, "rhs": rhs}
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
