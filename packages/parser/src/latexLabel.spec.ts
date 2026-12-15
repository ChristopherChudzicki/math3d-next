import { describe, expect, test } from "vitest";
import { latexLabel } from "./latexLabel";
import { latexParser } from "./parsers";

describe("latexLabel", () => {
  test.each([
    ["abc", "abc"],
    ["theta", "\\theta"],
    ["v_theta", "v_{\\theta}"],
    ["x_1", "x_{1}"],
    ["x_a_bc", "x_{a_{bc}}"],
    ["v_$plus", "v_{+}"],
    ["v_$minus", "v_{-}"],
    ["e$hat_r", "\\hat{e}_{r}"],
    ["beta$vec", "\\vec{\\beta}"],
    ["v_ae$bar", "v_{a\\bar{e}}"],
    ["v_tan", "v_{\\tan}"],
    ["t_max", "t_{\\operatorname{max}}"],
    ["log_2", "\\log_{2}"],
    ["v_thetax", "v_{thetax}"],
    ["$x", "\\$x"],
  ])("%s is written %s, which reads back as it", (name, label) => {
    expect(latexLabel(name)).toBe(label);
    expect(latexParser.parse(label).dependencies).toStrictEqual(
      new Set([name]),
    );
  });
});
