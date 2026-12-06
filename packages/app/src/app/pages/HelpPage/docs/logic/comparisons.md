---
name: comparisons
latex: x \le y
keyboard: <, <=, >, >=, ==, !=
summary: Compare two numbers; the result is true or false
tags:
  - logic
---

\(x < y\), \(x \le y\), \(x > y\), \(x \ge y\), \(x == y\) and \(x \ne y\). Type `<=`, `>=` and `!=` for \(\le\), \(\ge\) and \(\ne\), or use the keys on the f(x) keyboard.

Comparisons chain: \(0 < x < 1\) is true when \(x\) is between 0 and 1.

Two numbers within about \(10^{-12}\) of each other count as equal, so \(0.1 + 0.2 == 0.3\) is true.

A comparison with an undefined value (NaN) or a complex number is false: \(\sqrt{x} < 2\) is false for negative \(x\).
