---
name: heaviside
latex: \theta_H(x)
keyboard: heaviside(x)
summary: Heaviside step function
tags:
  - logic
---

\[
\theta_H(x) =
\begin{cases}
0, & x < 0 \\
\frac{1}{2}, & x = 0 \\
1, & x > 0
\end{cases}
\]

\(\theta_H(x)\) is \(\frac{1 + \operatorname{sign}(x)}{2}\). Write its argument in parentheses.

\(\theta_H(t - a)\) switches on at \(t = a\), and \(\theta_H(t - a) - \theta_H(t - b)\) is 1 for \(a < t < b\).

Multiplying by a step doesn't remove a division by zero: \(\theta_H(x - 1) \cdot \frac{1}{x}\) is undefined at \(x = 0\), since \(0 \cdot \infty\) is. A piecewise function computes only the piece it picks, so one that is \(\frac{1}{x}\) for \(x \ge 1\) and 0 otherwise is 0 at \(x = 0\). Piecewise is also simpler for more than one switch.
