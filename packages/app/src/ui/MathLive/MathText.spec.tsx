import React from "react";
import { isInaccessible, render, screen } from "@testing-library/react";
import { convertLatexToMarkup, convertLatexToSpeakableText } from "mathlive";
import MathText from "./MathText";

const typeset = (latex: string) =>
  screen.queryByText(latex, { selector: ".ML__latex" });

test("typesets each \\(…\\) span for sight, and speaks it for screen readers", () => {
  vi.mocked(convertLatexToSpeakableText).mockImplementation(
    (latex) => ` spoken ${latex} <break time="150ms"/> end`,
  );
  render(<MathText text={"Undefined symbols \\(a_{1}\\), \\(b\\)"} />);
  ["a_{1}", "b"].forEach((latex) => {
    const shown = typeset(latex);
    expect(shown).toBeInTheDocument();
    expect(shown && isInaccessible(shown)).toBe(true);
    expect(isInaccessible(screen.getByText(`spoken ${latex} end`))).toBe(false);
  });
});

test("text with no span is left as it is", () => {
  render(<MathText text="Expected a number" />);
  expect(screen.getByText("Expected a number")).toBeInTheDocument();
});

test("LaTeX that MathLive rejects shows as it is", () => {
  vi.mocked(convertLatexToMarkup).mockImplementationOnce(() => {
    throw new Error("Invalid URL");
  });
  render(<MathText text={"Remove \\(x\\)"} />);
  expect(screen.getByText("Remove x")).toBeInTheDocument();
  expect(typeset("x")).toBeNull();
});
