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


def _render(nodes: list[Node]) -> str:
    out: list[Node] = []
    i = 0
    while i < len(nodes):
        arg = nodes[i + 3] if i + 3 < len(nodes) else None
        if (
            nodes[i : i + 3] == _LOG10
            and isinstance(arg, Group)
            and arg.open == "\\left("
        ):
            out.append(f"\\frac{{\\ln{arg.text}}}{{{_LN10}}}")
            i += 4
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
