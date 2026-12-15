import "./mathlive";

import { convertLatexToMarkup, convertLatexToSpeakableText } from "mathlive";
import React from "react";
import * as u from "@/util/styles/utils.module.css";

const LATEX_SPAN = /\\\((.*?)\\\)/gs;

/** MathLive's spoken form of `latex`, without the SSML breaks it adds. */
const spoken = (latex: string): string =>
  convertLatexToSpeakableText(latex)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** MathLive's markup of `latex`; none if MathLive rejects it. */
const markup = (latex: string): string | undefined => {
  try {
    return convertLatexToMarkup(latex);
  } catch {
    return undefined;
  }
};

/**
 * `text`, such as an error's `displayMessage`, with each `\(…\)` span
 * typeset. A screen reader reads the span's spoken form instead. LaTeX that
 * MathLive rejects shows as it is.
 */
const MathText: React.FC<{ text: string }> = ({ text }) => {
  // With a capturing group, the odd pieces are the spans' LaTeX.
  const pieces = text.split(LATEX_SPAN);
  return pieces.map((piece, i) => {
    const html = i % 2 === 0 ? undefined : markup(piece);
    return html === undefined ? (
      // eslint-disable-next-line react/no-array-index-key
      <React.Fragment key={i}>{piece}</React.Fragment>
    ) : (
      // eslint-disable-next-line react/no-array-index-key
      <React.Fragment key={i}>
        <span
          aria-hidden="true"
          // MathLive's markup of LaTeX this app wrote.
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <span className={u.visuallyHidden}>{spoken(piece)}</span>
      </React.Fragment>
    );
  });
};

export default MathText;
