---
name: piecewise
latex: 'f(x) = \begin{cases} x^2 & x < 0 \\ x & \text{otherwise} \end{cases}'
keyboard: cases
summary: A value for each condition; the first true condition wins
tags:
  - logic
---

Each piece is a value, then its condition. Pieces are checked top to bottom, and only the chosen value is computed, though every name in every piece must be defined. Write \(x = 0\) or \(x == 0\) for equality.

\(\text{otherwise}\) (or \(\text{else}\)) catches everything left and must be the last piece. Without it, a point that matches no piece is undefined and leaves a gap in a graph.

With one piece and no \(\text{otherwise}\), a graph is drawn only where the condition holds; a surface's edge comes out jagged, so restrict the domain for a smooth one. For a one-line form, see \(c\ ?\ a : b\).

To edit the pieces: Tab moves to the next cell. Enter adds a piece below; pressed again in that still-empty piece, it removes it and moves past the pieces. The buttons above the field, or a right-click on a piece, add a piece above or below or remove one.
