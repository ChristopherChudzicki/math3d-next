---
name: conditional
latex: 'c\ ?\ a : b'
keyboard: 'c ? a : b'
summary: \(a\) if the condition \(c\) is true, otherwise \(b\)
tags:
  - logic
---

A conditional can fill a hole: \(x == 0\ ?\ 1 : \frac{\sin x}{x}\) is 1 at \(x = 0\). Only the chosen value is computed.

Conditionals nest: \(x < 0\ ?\ -x : x < 1\ ?\ x^2 : 1\).

Use \(\frac{0}{0}\) (undefined) as a value to leave a gap in a graph: \(x^2 + y^2 < 1\ ?\ 1 - x^2 - y^2 : \frac{0}{0}\) draws a surface only over the unit disk. Its edge is jagged, though. For a smooth edge, restrict the domain instead: \(x \in [-1, 1]\) and \(y \in [-\sqrt{1 - x^2}, \sqrt{1 - x^2}]\).

A conditional depends on everything in it, including the value it doesn't choose: every name in it must be defined, and the graph updates when any of them changes.
