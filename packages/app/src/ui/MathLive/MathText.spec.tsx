import React from "react";
import { isInaccessible, render, screen } from "@testing-library/react";
import { convertLatexToMarkup, convertLatexToSpeakableText } from "mathlive";
import MathText from "./MathText";

const typeset = (latex: string) =>
  screen.queryByText(latex, { selector: ".ML__latex" });

test("typesets each \\(…\\) span for sight, and speaks it for screen readers", () => {
  const spoken = (latex: string) =>
    ` spoken ${latex} <break time="150ms"/> end`;
  vi.mocked(convertLatexToSpeakableText)
    .mockImplementationOnce(spoken)
    .mockImplementationOnce(spoken);
  render(<MathText text={"Undefined symbols \\(a_{1}\\), \\(b\\)"} />);
  ["a_{1}", "b"].forEach((latex) => {
    const shown = typeset(latex);
    expect(shown).toBeInTheDocument();
    expect(shown && isInaccessible(shown)).toBe(true);
    expect(isInaccessible(screen.getByText(`spoken ${latex} end`))).toBe(false);
  });
});

test("a span MathLive rejects shows its LaTeX as text", () => {
  vi.mocked(convertLatexToMarkup).mockImplementationOnce(() => {
    throw new Error("Invalid");
  });
  render(<MathText text={"Remove \\(x\\)"} />);
  expect(screen.getByText("Remove x")).toBeInTheDocument();
  expect(typeset("x")).toBeNull();
});

test("a span with a command no label uses shows its LaTeX as text", () => {
  render(<MathText text={"Bad \\(\\htmlId{root}{x}\\)"} />);
  expect(screen.getByText("Bad \\htmlId{root}{x}")).toBeInTheDocument();
});
