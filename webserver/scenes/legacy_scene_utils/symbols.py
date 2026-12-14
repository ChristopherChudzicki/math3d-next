import re

_SIGNS = {"+": "$plus", "-": "$minus"}

# What a subscript the parser accepts is made of, once its own subscripts are
# joined. Every command reads as its letters: the parser rejects operators such
# as `\cdot`, so math holding them errors in the app whatever this reads.
# Accents aren't read: `x_{\hat{e}}` is `x_hate` here but `x_e$hat` there.
_NAME_LIKE = re.compile(r"(?:[A-Za-z0-9_\s~$]|\\[A-Za-z]+|\\[ ,;:!]|[{}])*")

_UNBRACED = re.compile(r"[A-Za-z0-9+-]|\\[A-Za-z]+")


def _group_end(latex: str, start: int) -> int:
    """The index after the `}` that closes the `{` at ``start``, or -1."""
    depth = 0
    for i in range(start, len(latex)):
        if latex[i] == "{" and latex[i - 1 : i] != "\\":
            depth += 1
        elif latex[i] == "}" and latex[i - 1 : i] != "\\":
            depth -= 1
            if depth == 0:
                return i + 1
    return -1


def _name(group: str) -> str:
    """The name a braced subscript's contents join as."""
    group = _join_subscripts(group)
    if group.strip() in _SIGNS:
        return _SIGNS[group.strip()]
    if not _NAME_LIKE.fullmatch(group):
        return group
    name = re.sub(r"\\(?:operatorname|mathrm)\{([^{}]*)\}", r"\1", group)
    return re.sub(r"\\[ ,;:!]|[\s~{}\\]", "", name)


def _join_subscripts(latex: str) -> str:
    out = ""
    i = 0
    while (sub := latex.find("_", i)) >= 0:
        out += latex[i:sub]
        end = -1
        if latex[sub + 1 : sub + 2] == "{":
            end = _group_end(latex, sub + 1)
            name = _name(latex[sub + 2 : end - 1]) if end >= 0 else ""
        elif token := _UNBRACED.match(latex, sub + 1):
            end = token.end()
            name = _SIGNS.get(token[0], token[0].lstrip("\\"))
        if end < 0:
            out += "_"
            i = sub + 1
            continue
        space = " " if re.match(r"[A-Za-z0-9]", latex[end : end + 1]) else ""
        out += f"_{name}{space}"
        i = end
    return out + latex[i:]


def symbol_text(latex: str) -> str:
    """``latex`` with names spelled as math3d-next's parser reads them:
    ``x_{1}`` is ``x_1``, ``x_12`` is ``x_1`` times 2, ``v_{\\theta}`` is
    ``v_theta``, ``v_{+}`` is ``v_$plus`` and ``\\theta`` is ``theta``."""
    return _join_subscripts(latex).replace("\\", " ")


def depends_on(rhs: str, param: str) -> bool:
    """Whether ``rhs`` uses the symbol ``param``."""
    symbols = re.findall(r"[A-Za-z_][A-Za-z0-9_$]*", symbol_text(rhs))
    return symbol_text(param).strip() in symbols
