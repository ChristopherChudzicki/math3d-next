"""A legacy scene's definitions of reserved function names, renamed.

math3d-react let a scene define a built-in function's name, such as
``cross(a, b)`` or ``\\sec``. math3d-next reserves the name of every function a
user can call (``reserved_names.json``, a copy of the parser's list that
``reserved_names_test.py`` checks). So each such name becomes its capitalized
form, ``\\operatorname{Cross}``: a name the scene defines, in every math text of
the scene; a parameter, in its own definition only, since it hides the
built-in nowhere else. ``Renames.kept`` says which names are kept instead.

Calls the translator writes for math3d-react's built-ins (``\\&`` as
``cross``, ``z.re``, ``pdiff``, Rainbow's ``mod``) are renamed too, so they
reach the scene's definition, though math3d-react's reached the built-in.
"""

import json
import re
from collections.abc import Collection, Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path

from scenes.legacy_scene_utils.definitions import (
    NOT_MATH,
    definition_params,
    map_math,
)
from scenes.legacy_scene_utils.issue_log import IssueLog

RESERVED: frozenset[str] = frozenset(
    json.loads((Path(__file__).parent / "reserved_names.json").read_text())["names"]
)

# A name's first part: an upright word, a command such as `\sec`, or a run of
# letters and digits from a letter. Then an optional subscript, which makes it
# another name (`\sec_{2}` is `sec_2`). Anything else is text in `\text{…}`,
# `\div` (the parser's division sign), an escaped character or one character.
_TOKEN = re.compile(
    r"""
    (?:\\text\{[^{}]*\} | \\div(?![A-Za-z])
      | \\operatorname\{(?P<upright>[A-Za-z][A-Za-z0-9]*)\}
      | \\(?P<command>[A-Za-z]+)
      | (?P<word>[A-Za-z][A-Za-z0-9]*)
      | \\. | .)
    (?:_(?:\{(?P<braced>[^{}]*)\}|(?P<single>[A-Za-z0-9])))?
    """,
    re.VERBOSE | re.DOTALL,
)


def name_tokens(latex: str) -> Iterator[tuple[re.Match[str], str | None]]:
    """Each token of ``latex`` and the name it is, as the parser reads it."""
    for match in _TOKEN.finditer(latex):
        base = match["upright"] or match["command"] or match["word"]
        if base is None:
            yield match, None
            continue
        sub = match["braced"] if match["braced"] is not None else match["single"]
        yield match, base if sub is None else f"{base}_{sub}"


def names_in(latex: str) -> set[str]:
    """The names in ``latex``, one per spelling: ``\\sec``,
    ``\\operatorname{sec}`` and ``sec`` are all ``sec``."""
    return {name for _, name in name_tokens(latex) if name}


def rename(latex: str, renames: dict[str, str]) -> str:
    """``latex`` with each name in ``renames`` replaced, upright."""
    if not renames:
        return latex
    out = []
    for match, name in name_tokens(latex):
        if name in renames:
            base, _, sub = renames[name].partition("_")
            out.append(f"\\operatorname{{{base}}}" + (f"_{{{sub}}}" if sub else ""))
        else:
            out.append(match[0])
    return "".join(out)


def _uncalled(latex: str, name: str) -> bool:
    """Whether ``latex`` reads ``name`` other than right before ``(``."""
    tokens = [(m, n) for m, n in name_tokens(latex) if m[0].strip()]
    return any(
        n == name
        and not re.match(
            r"\(|\\left\(", "".join(m[0] for m, _ in tokens[i + 1 : i + 3])
        )
        for i, (_, n) in enumerate(tokens)
    )


def name_of(latex: str) -> str | None:
    """The name ``latex`` is, if it is one name, give or take spaces."""
    tokens = [
        (m, name) for m, name in name_tokens(latex) if m[0].strip() not in ("", "\\")
    ]
    return tokens[0][1] if len(tokens) == 1 else None


@dataclass
class Renames:
    """A scene's renames, each a reserved name to its capitalized form."""

    # Names the scene defines: renamed in every math text.
    scene: dict[str, str] = field(default_factory=dict)
    # Parameters: renamed in the definitions that take them.
    params: dict[str, str] = field(default_factory=dict)
    # Reserved names left as they are, so their definitions show the parser's
    # error: the capitalized form already appears in the scene; a definition
    # of the name reads it, a cycle that leaves the built-in in use elsewhere;
    # or it is `mod` used as an operator, `7 mod 3`, which renaming would make
    # a product. An indirect cycle (`\sin=g`, `g=\sin+1`) is renamed, though
    # math3d-react used the built-in there: a limit.
    kept: list[str] = field(default_factory=list)

    def within(self, params: Iterable[str]) -> dict[str, str]:
        """The renames in a definition that takes ``params``."""
        names = {name_of(p) for p in params}
        return {**self.scene, **{n: c for n, c in self.params.items() if n in names}}


def _definitions(value) -> Iterator[dict]:
    """The definitions and item functions in ``value``, a stored property."""
    if not isinstance(value, dict):
        return
    if value.get("type") in ("assignment", "function"):
        yield value
    elif value.get("type") == "array":
        for item in value["items"]:
            yield from _definitions(item)


def _scene_definitions(items: list[dict]) -> list[dict]:
    """The definitions and item functions in ``items``, a translated scene's."""
    return [
        d
        for item in items
        for key, value in item["properties"].items()
        if key not in NOT_MATH
        for d in _definitions(value)
    ]


def _head(definition: dict) -> str | None:
    """The name an assignment defines: ``f`` for ``f(x)=…``."""
    return name_of(re.split(r"\\left\(|\(", definition["lhs"], maxsplit=1)[0])


def defined_names(items: list[dict]) -> set[str]:
    """The names ``items``, a translated scene's, define."""
    return {
        name
        for d in _scene_definitions(items)
        if d["type"] == "assignment" and (name := _head(d)) is not None
    }


def renames(items: list[dict]) -> Renames:
    """What ``items``, a translated scene's, rename."""
    definitions = _scene_definitions(items)
    heads = {id(d): _head(d) for d in definitions if d["type"] == "assignment"}
    in_use = {
        heads[id(d)] for d in definitions if heads.get(id(d)) in names_in(d["rhs"])
    }
    defined = set(heads.values())
    taken = {name_of(p) for d in definitions for p in definition_params(d)}
    scene = sorted(n for n in defined if n in RESERVED)
    params = sorted(n for n in taken if n in RESERVED and n not in scene)
    if not scene and not params:
        return Renames()
    texts: list[str] = []

    def collect(_key: str, text: str, _params: Collection[str]) -> str:
        texts.append(text)
        return text

    for item in items:
        map_math(item["properties"], collect, lhs=True)
    read = set().union(*map(names_in, texts))
    capitalized = {name: name[0].upper() + name[1:] for name in scene + params}
    if "mod" in capitalized and any(_uncalled(t, "mod") for t in texts):
        in_use.add("mod")
    kept = [n for n in capitalized if capitalized[n] in read or n in in_use]
    return Renames(
        scene={n: capitalized[n] for n in scene if n not in kept},
        params={n: capitalized[n] for n in params if n not in kept},
        kept=kept,
    )


def rename_items(items: list[dict], plan: Renames) -> list[dict]:
    """``items`` with ``plan``'s renames applied."""
    if not plan.scene and not plan.params:
        return items

    def apply(_key: str, text: str, params: Collection[str]) -> str:
        return rename(text, plan.within(params))

    return [
        {**item, "properties": map_math(item["properties"], apply, lhs=True)}
        for item in items
    ]


def rename_scene(items: list[dict], log: IssueLog) -> tuple[list[dict], Renames]:
    """``items``, a translated scene's, renamed, with each rename and each
    name kept noted in ``log``; and the renames."""
    plan = renames(items)
    log.set_prefix("scene")
    for name, new in {**plan.scene, **plan.params}.items():
        log.info(f"Renamed {name} to {new}: {name} is a built-in function.")
    for name in plan.kept:
        log.warning(
            f"Kept {name}, a built-in function's name, so its definition shows an "
            "error."
        )
    return rename_items(items, plan), plan
