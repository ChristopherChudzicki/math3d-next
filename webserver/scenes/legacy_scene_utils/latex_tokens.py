"""Regular expressions and bracket-tree nodes shared by the translator's LaTeX
rewrites."""

import re
from collections.abc import Callable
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

# An ASCII letter, then ASCII letters or digits, or a LaTeX command such as
# `\theta`; then an optional subscript: a braced group, or one letter or digit.
NAME = re.compile(r"(?:[A-Za-z][A-Za-z0-9]*|\\[A-Za-z]+)(?:_\{\w+\}|_[A-Za-z0-9])?")

# A name, or an `\operatorname{…}`, which can be called.
CALLEE = re.compile(rf"\\operatorname\{{[A-Za-z]+\}}|{NAME.pattern}")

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
    unbalanced. With ``subscripts``, a subscript's contents are left as
    written: the parser removes its braces, so they are not a bracket."""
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
