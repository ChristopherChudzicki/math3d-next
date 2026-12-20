"""A legacy number exponent of more than one character, braced: ``x^32`` becomes
``x^{32}``, ``x^1.6`` becomes ``x^{1.6}``.

math3d-react handed ``x^32`` to mathjs, which reads the whole number as the
exponent. math3d-next reads TeX, where an unbraced exponent is one character,
so ``x^32`` is ``x^{3}`` then ``2``, which errors. MathQuill showed only the
first character raised too, so braced, the field shows what math3d-react drew.
"""

import re

# mathjs's number after `^`. A `.` before `*`, `/` or `^` is an element-wise
# operator; mathjs rejected `e+` or `e-` without digits. `^.5` is scripts.py's.
_EXPONENT = re.compile(
    r"(?<=\^)\d++(?:\.(?![*/^])\d*+)?+(?:[eE][-+]?\d++)?+(?![eE][-+])"
)


def rewrite(latex: str) -> str:
    return _EXPONENT.sub(
        lambda m: f"{{{m[0]}}}" if len(m[0]) > 1 else m[0],
        latex,
    )
