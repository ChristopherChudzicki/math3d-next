---
name: comparisons
latex: x \le y
keyboard: x <= y
summary: Compare two numbers; the result is true or false
tags:
  - logic
---

\(x < y\), \(x \le y\), \(x > y\), \(x \ge y\), \(x == y\) and \(x \ne y\). Type `<=`, `>=` and `!=` for \(\le\), \(\ge\) and \(\ne\), or use the keys on the f(x) keyboard.

Comparisons chain: \(0 < x < 1\) is true when \(x\) is between 0 and 1.

Numbers that agree to about 12 significant digits, or differ by less than about \(10^{-15}\), count as equal, so \(0.1 + 0.2 == 0.3\) is true.

\(<\), \(\le\), \(>\) and \(\ge\) with an undefined value (NaN) or a complex number are false: \(\sqrt{x} < 2\) is false for negative \(x\). A complex number that is real up to rounding, such as \(\sqrt{x} \cdot \sqrt{x}\), compares as its real part.
