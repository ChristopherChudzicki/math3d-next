export const renderMathInElement = vi.fn();

export const convertLatexToMarkup = vi.fn(
  (latex: string) => `<span class="ML__latex">${latex}</span>`,
);

export const convertLatexToSpeakableText = vi.fn((latex: string) => latex);

// @ts-expect-error - not fully mocked
window.mathVirtualKeyboard = {};
