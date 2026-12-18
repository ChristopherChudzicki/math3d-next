"""Drop a ``'`` that math3d-react read as a no-op on a number. The parser
rejects every ``'``; mathjs 3 read it as a transpose, which leaves a number as
it is.

- After a written number: ``1'`` becomes ``1``.
- After one of an item function's parameters, always a number, when not inside
  a name or after a digit: ``\\sin(z')`` becomes ``\\sin(z)``. A definition's
  parameter, as in ``f(x)=x'``, could be a matrix and keeps its ``'``.

Any other ``'`` is kept, so it still errors. Dropping it from ``f'(t)`` would
give ``f(t)``, a value where math3d-react gave an error.
"""

import re
from collections.abc import Collection

from scenes.legacy_scene_utils.definitions import map_math

# Operators a number can follow; a name command can't (`\alpha2'`).
_OPERATOR = r"\\(?:cdot|times|div|pm|mp|leq?|geq?|neq?|lt|gt)"
# Not inside a name (after a letter, digit or `_`), except after an operator
# command; nor before a letter, digit or `.`, which would join the number:
# `1'2` → `12`, `3'e5` → `3e5`.
_AFTER_NUMBER = re.compile(rf"((?:^|\W|{_OPERATOR})(?:\d+\.?\d*|\.\d+))'(?![\w.])")


def _after_param(params: Collection[str]) -> re.Pattern[str]:
    """A ``'`` after one of ``params``: not inside a name, nor before a letter,
    digit or ``.``, nor before a call."""
    names = "|".join(re.escape(p) for p in params)
    return re.compile(rf"((?<![\w\\])(?:{names}))'(?![\w.]|\\left)")


def rewrite(latex: str, params: Collection[str] = ()) -> str:
    latex = _AFTER_NUMBER.sub(r"\1", latex)
    return _after_param(params).sub(r"\1", latex) if params else latex


def rewrite_properties(properties: dict) -> dict:
    """``properties``, a stored item's, with each math value rewritten."""
    return map_math(
        properties,
        lambda _key, latex, params: rewrite(latex, params),
        item_function_params=True,
    )
