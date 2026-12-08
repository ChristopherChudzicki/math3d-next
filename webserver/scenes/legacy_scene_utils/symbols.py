import re

# A subscript as math3d-next's parser reads it: one braced group or one
# character.
_SUBSCRIPT = re.compile(r"_(?:\{([^{}]*)\}|([A-Za-z0-9]))")


def _flatten(match: re.Match[str]) -> str:
    name = match[1] if match[1] is not None else match[2]
    after = match.string[match.end() : match.end() + 1]
    return f"_{name} " if re.match(r"[A-Za-z0-9]", after) else f"_{name}"


def symbol_text(latex: str) -> str:
    """math3d-next's parser drops subscript braces, spaces a letter or digit
    after a subscript off from it, and turns backslashes into spaces:
    ``x_{1}`` is the symbol ``x_1``, ``x_12`` is ``x_1`` times 2, ``\\theta``
    the symbol ``theta``."""
    return _SUBSCRIPT.sub(_flatten, latex).replace("\\", " ")


def depends_on(rhs: str, param: str) -> bool:
    """Whether ``rhs`` uses the symbol ``param``."""
    symbols = re.findall(r"[A-Za-z_][A-Za-z0-9_]*", symbol_text(rhs))
    return symbol_text(param).strip() in symbols
