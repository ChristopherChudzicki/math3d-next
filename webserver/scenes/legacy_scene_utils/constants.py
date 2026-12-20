"""A legacy scene's ``PI`` and ``E``, written ``\\pi`` and ``e``.

math3d-react's scope had every mathjs constant, so ``PI`` was π and ``E`` was
e. math3d-next has only ``pi``, ``e``, ``tau``, ``i`` and ``Infinity``, so
both are undefined. A scene that defines either name keeps it, as
math3d-react's scope did, and so does a definition that takes it as a
parameter. So does one where ``e`` or ``\\pi`` is defined or a parameter,
which would capture the rewritten name.

Only the whole name is rewritten: not ``PIx``, ``E_1``, ``\\Epsilon``, a
subscript's letter (``x_E``, ``x_{E}``) or upright text. Nor is a call or an
index, ``PI\\left(x\\right)`` or ``E\\left[1\\right]``, which mathjs refused,
nor an ``E`` between a number and a sign, ``1.5E-3``, which mathjs read as
scientific notation.
"""

import re
from collections.abc import Collection, Iterable

from scenes.legacy_scene_utils.definitions import map_math
from scenes.legacy_scene_utils.reserved_names import defined_names, names_in

CONSTANTS = {"PI": "\\pi", "E": "e"}
# The names that keep each constant as written, where defined: its own, and
# that of what it is rewritten to.
_KEPT_BY = {name: {name} | names_in(latex) for name, latex in CONSTANTS.items()}

_TOKEN = re.compile(
    r"\\[A-Za-z]+|[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d*)?|\.\d+|\\.|.", re.DOTALL
)
_NUMBER = re.compile(r"\d|\.\d")
# What opens a brace whose contents are left as written.
_VERBATIM = frozenset({"_", "\\operatorname", "\\text", "\\mathrm"})
_CALL_OR_INDEX = re.compile(r"\s*(?:\\left\s*)?[(\[]")


def rewrite(latex: str, names: Collection[str]) -> str:
    """``latex`` with each of ``names``, keys of ``CONSTANTS``, rewritten."""
    if not any(name in latex for name in names):
        return latex
    tokens = list(_TOKEN.finditer(latex))
    out: list[str] = []
    # For each open brace, whether its contents are left as written.
    verbatim: list[bool] = []
    for i, match in enumerate(tokens):
        token = match[0]
        before = tokens[i - 1][0] if i > 0 else ""
        after = tokens[i + 1][0] if i + 1 < len(tokens) else ""
        if token == "{":
            verbatim.append(before in _VERBATIM or (bool(verbatim) and verbatim[-1]))
        elif token == "}" and verbatim:
            verbatim.pop()
        rewritable = (
            token in names
            and not (verbatim and verbatim[-1])
            and "_" not in (before, after)
            and not _CALL_OR_INDEX.match(latex, match.end())
            and not (token == "E" and _NUMBER.match(before) and after in ("+", "-"))
        )
        out.append(CONSTANTS[token] if rewritable else token)
    return "".join(out)


def _rewritable(names: Collection[str], taken: set[str]) -> frozenset[str]:
    """``names`` less those that the names ``taken`` keep as written."""
    return frozenset(n for n in names if not _KEPT_BY[n] & taken)


def rewritten_in(items: list[dict]) -> frozenset[str]:
    """The constants rewritten in ``items``, a translated scene's: those it
    defines neither as written nor as what they're rewritten to."""
    return _rewritable(CONSTANTS, defined_names(items))


def within(names: Collection[str], params: Iterable[str]) -> frozenset[str]:
    """Of the scene's ``names`` (``rewritten_in``), those rewritten in a
    definition that takes ``params``."""
    return _rewritable(names, set().union(*map(names_in, params)))


def rewrite_scene(items: list[dict]) -> list[dict]:
    """``items``, a translated scene's, with its constants rewritten."""
    names = rewritten_in(items)

    def apply(_key: str, latex: str, params: Collection[str]) -> str:
        return rewrite(latex, within(names, params))

    return [
        {**item, "properties": map_math(item["properties"], apply)} for item in items
    ]
