import "./mathlive";

import { convertLatexToMarkup, convertLatexToSpeakableText } from "mathlive";
import React from "react";
import { ACCENTS, isNameCommand } from "@math3d/parser";
import * as u from "@/util/styles/utils.module.css";

const LATEX_SPAN = /\\\((.*?)\\\)/gs;

/** MathLive's spoken form of `latex`, without the SSML breaks it adds. */
const spoken = (latex: string): string =>
  convertLatexToSpeakableText(latex)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const COMMAND = /\\([a-zA-Z]+|.)/gs;

/**
 * Whether `latex` uses only the commands a name's label does. A shared
 * scene's stored LaTeX can reach a message, and some of MathLive's commands
 * write HTML attributes.
 */
const isLabel = (latex: string): boolean =>
  [...latex.matchAll(COMMAND)].every(
    ([, command]) =>
      command === "$" ||
      command === "operatorname" ||
      ACCENTS.includes(command) ||
      isNameCommand(command),
  );

/** MathLive's markup of `latex`; none if it isn't a label or MathLive rejects it. */
const markup = (latex: string): string | undefined => {
  if (!isLabel(latex)) return undefined;
  try {
    return convertLatexToMarkup(latex);
  } catch {
    return undefined;
  }
};

/**
 * `text`, such as an error's message, with each `\(…\)` span (see
 * `latexSpan` in `@math3d/parser`) typeset. A screen reader reads the span's
 * spoken form instead. A span `markup` refuses shows its LaTeX as text.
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
          // MathLive escapes text; `markup` refuses the commands that write
          // attributes.
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <span className={u.visuallyHidden}>{spoken(piece)}</span>
      </React.Fragment>
    );
  });
};

export default MathText;
