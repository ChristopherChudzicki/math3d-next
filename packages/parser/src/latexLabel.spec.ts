import { describe, expect, test } from "vitest";
import { isTypesettable, latexLabel } from "./latexLabel";
import { latexParser } from "./parsers";

describe("latexLabel", () => {
  test.each([
    ["pix", "pix"],
    ["theta", "\\theta"],
    ["v_theta", "v_{\\theta}"],
    ["x_a_bc", "x_{a_{bc}}"],
    ["v_$plus", "v_{+}"],
    ["e$hat_r", "\\hat{e}_{r}"],
    ["beta$vec", "\\vec{\\beta}"],
    ["v_ae$bar", "v_{a\\bar{e}}"],
    ["t_max", "t_{\\operatorname{max}}"],
    ["v_betax", "v_{\\beta x}"],
    ["T_munu", "T_{\\mu\\nu}"],
    ["$x", "\\$x"],
  ])("%s is written %s, which reads back as it", (name, label) => {
    expect(latexLabel(name)).toBe(label);
    expect(isTypesettable(label)).toBe(true);
    expect(latexParser.parse(label).dependencies).toStrictEqual(
      new Set([name]),
    );
  });
});
