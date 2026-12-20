"""A legacy ``\\log10\\left(x\\right)`` written as
``\\frac{\\ln\\left(x\\right)}{\\ln\\left(10\\right)}``.

math3d-react read ``\\log10`` as mathjs's ``log10``. math3d-next reads
``\\log`` then ``10``, and asks for the log's argument in parentheses. A
quotient of natural logs is a form a user can type; it can differ from
``log10`` in the last bit (``ln(1000)/ln(10)`` is 2.9999999999999996).
"""

from scenes.legacy_scene_utils.latex_tokens import Group, Node, fold, text

_LOG10 = ["\\log", "1", "0"]
_LN10 = "\\ln\\left(10\\right)"
_SPACES = frozenset({" ", "\\ "})
# Plain parentheses too: this runs before translate_item's paren fence.
_OPENS = frozenset({"\\left(", "("})


def _render(nodes: list[Node]) -> str:
    out: list[Node] = []
    i = 0
    while i < len(nodes):
        if nodes[i : i + 3] == _LOG10:
            # mathjs read `log10 (x)` as a call too.
            j = i + 3
            while j < len(nodes) and nodes[j] in _SPACES:
                j += 1
            arg = nodes[j] if j < len(nodes) else None
            if isinstance(arg, Group) and arg.open in _OPENS:
                out.append(f"\\frac{{\\ln{arg.text}}}{{{_LN10}}}")
                i = j + 1
                continue
        out.append(nodes[i])
        i += 1
    return text(out)


def rewrite(latex: str) -> str:
    """``latex`` rewritten; unchanged if its brackets are unbalanced."""
    if "\\log10" not in latex:
        return latex
    rewritten = fold(latex, _render)
    return latex if rewritten is None else rewritten
