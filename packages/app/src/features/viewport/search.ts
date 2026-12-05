import { mixed } from "yup";

export const viewportSearchFields = {
  /**
   * `?oit=0` draws translucent items in MathBox's order, for comparing the two
   * renderers. `?oit=blend` blends them all in one cheaper draw. Otherwise the
   * nearest translucent layer draws exactly over an order-independent blend
   * of the rest. Both need browser support.
   */
  oit: mixed<0 | "blend">().oneOf([0, "blend"]),
  /**
   * `?gloss=0` lights shaded surfaces as MathBox does, for comparison
   * captures; otherwise they are glossy.
   */
  gloss: mixed<0>().oneOf([0]),
};
