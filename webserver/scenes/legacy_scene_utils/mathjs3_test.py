import pytest

from scenes.legacy_scene_utils.mathjs3 import rewrite

DIFF = "\\operatorname{diff}"
RE, IM = "\\operatorname{re}", "\\operatorname{im}"


@pytest.mark.parametrize(
    ("legacy", "expected"),
    [
        ("w.re+w.im", f"{RE}\\left(w\\right)+{IM}\\left(w\\right)"),
        (
            "g\\left(s\\right).im",
            f"{IM}\\left(g\\left(s\\right)\\right)",
        ),
        (
            "2q_{12}\\left(s\\right).re",
            f"2{RE}\\left(q_{{12}}\\left(s\\right)\\right)",
        ),
        (
            "\\operatorname{h}\\left(s\\right).re",
            f"{RE}\\left(\\operatorname{{h}}\\left(s\\right)\\right)",
        ),
        (
            "\\sin\\left(w\\right).re",
            f"{RE}\\left(\\sin\\left(w\\right)\\right)",
        ),
        (
            "\\cdot\\left(w\\right).re",
            f"\\cdot{RE}\\left(\\left(w\\right)\\right)",
        ),
        ("w.re.im", f"{IM}\\left({RE}\\left(w\\right)\\right)"),
        ("w.real", "w.real"),
        (
            "q\\left(s\\right)\\left[\\left[2\\right]\\right]",
            "q\\left(s\\right)\\left[2\\right]",
        ),
        # A matrix, not an index.
        (
            "M\\cdot\\left[\\left[4\\right]\\right]",
            "M\\cdot\\left[\\left[4\\right]\\right]",
        ),
        (
            "p\\left[\\left[1\\right],\\left[2\\right]\\right]",
            "p\\left[\\left[1\\right],\\left[2\\right]\\right]",
        ),
        (
            "p\\left[\\left[1,2\\right]\\right]",
            "p\\left[\\left[1,2\\right]\\right]",
        ),
        (
            "p\\left[\\left[1;2\\right]\\right]",
            "p\\left[\\left[1;2\\right]\\right]",
        ),
        (
            f"{DIFF}\\left(g\\right)\\left(s,1\\right)",
            f"{DIFF}\\left(g,s,1\\right)",
        ),
        (
            f"{DIFF}\\left({DIFF}\\left(g\\right)\\right)\\left(s\\right)",
            f"{DIFF}\\left({DIFF}\\left(g\\right),s\\right)",
        ),
        (
            "\\operatorname{unitN}\\left(h\\right)\\ \\left(s\\right)",
            "\\operatorname{unitN}\\left(h,s\\right)",
        ),
        (
            f"{DIFF}\\left(g\\right)\\left(s\\right)\\left[\\left[1\\right]\\right]",
            f"{DIFF}\\left(g,s\\right)\\left[1\\right]",
        ),
        ("w.re+\\left(1", "w.re+\\left(1"),
    ],
)
def test_rewrite(legacy, expected):
    assert rewrite(legacy) == expected
