"""Drop a ``'`` that math3d-react read as a no-op on a number. The parser
rejects every ``'``; mathjs 3 read it as a transpose, which leaves a number as
it is.

- After a written number: ``1'`` becomes ``1``.
- In an implicit surface's equation, after a bare ``x``, ``y`` or ``z``:
  ``\\sin(z')`` becomes ``\\sin(z)``.

Any other ``'`` is kept, so it still errors. Dropping it from ``f'(t)`` would
give ``f(t)``, a value where math3d-react gave an error.
"""

import re

from scenes.legacy_scene_utils.definitions import map_math

# Not after a letter, digit, `_` or `.`, which would make it part of a name or
# another number, except at a command's end (`\cdot3'`); nor before one, as in
# the coordinate `12'52"`.
_AFTER_NUMBER = re.compile(
    r"((?:^|[^\w.\\]|\\[A-Za-z]+)(?:\d+\.?\d*|\.\d+))'(?![\w.'\"])"
)
# As above, and not before a call.
_AFTER_COORDINATE = re.compile(r"((?:^|[^\w.\\])[xyz])'(?![\w.'\"]|\s*(?:\(|\\left))")


def rewrite(latex: str, *, coordinates: bool = False) -> str:
    latex = _AFTER_NUMBER.sub(r"\1", latex)
    return _AFTER_COORDINATE.sub(r"\1", latex) if coordinates else latex


def rewrite_properties(properties: dict, item_type: str) -> dict:
    """``properties``, a stored item's, with each math value rewritten."""
    return map_math(
        properties,
        lambda key, latex, _params: rewrite(
            latex,
            coordinates=item_type == "IMPLICIT_SURFACE" and key in ("lhs", "rhs"),
        ),
    )
