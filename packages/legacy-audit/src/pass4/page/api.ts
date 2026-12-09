/** What the pass 4 page offers roundtrip.ts, on `window.pass4`. */
export type Caret = "start" | "end";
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
      load: (latex: string, caret: Caret) => Promise<Loaded>;
      read: () => Read;
      /** Resolves true once the field has fired `n` input events since its load. */
      inputs: (n: number, timeoutMs: number) => Promise<boolean>;
    };
  }
}
