"""A legacy number exponent of more than one character, braced: ``x^32`` becomes
``x^{32}``, ``x^1.6`` becomes ``x^{1.6}``.

math3d-react handed ``x^32`` to mathjs, which reads the whole number as the
exponent. math3d-next reads TeX, where an unbraced exponent is one character,
so ``x^32`` is ``x^{3}`` then ``2``, which errors. MathQuill showed only the
first character raised too, so braced, the field shows what math3d-react drew.
"""

import re

# mathjs's number without exponent notation: digits with an optional decimal
# part, or a decimal part alone. A `.` before `*`, `/` or `^` is an
# element-wise operator, not a decimal point (`isDecimalMark` in mathjs 3's
# parse.js).
_EXPONENT = re.compile(r"(?<=\^)(?:\d+(?:\.(?![*/^])\d*)?|\.\d+)")


def rewrite(latex: str) -> str:
    return _EXPONENT.sub(
        lambda m: f"{{{m[0]}}}" if len(m[0]) > 1 else m[0],
        latex,
    )
