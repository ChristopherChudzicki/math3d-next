/** What the pass 4 page offers roundtrip.ts, on `window.pass4`. */
export type Loaded = { value: string; errors: string[] };
export type Read = {
  /** The value of the field's last input event: what the editor stores. */
  stored: string | null;
  inputs: number;
  value: string;
  errors: string[];
};

declare global {
  interface Window {
    pass4: {
      ready: boolean;
      /** Sets the field's value, focused, with the caret at `caret`. */
      load: (latex: string, caret: number | "end") => Promise<Loaded>;
      /**
       * The offset at the start of each argument: a `\frac` part, a root, a
       * script, a `\left…\right` body.
       */
      arguments: () => number[];
      read: () => Read;
      /**
       * Resolves true once the field has fired `n` input events since its
       * load, or false after `timeoutMs`.
       */
      inputs: (n: number, timeoutMs: number) => Promise<boolean>;
    };
  }
}
