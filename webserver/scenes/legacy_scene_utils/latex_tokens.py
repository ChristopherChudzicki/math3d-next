"""Regular expressions and bracket-tree nodes shared by the translator's LaTeX
rewrites."""

import re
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

NAME = re.compile(r"(?:[A-Za-z][A-Za-z0-9]*|\\[A-Za-z]+)(?:_\{\w+\}|_\w+)?")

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
