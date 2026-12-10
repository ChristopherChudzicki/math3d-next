import { describe, expect, it } from "vitest";
import { mathItemConfigs, MathItemType } from "@math3d/mathitem-configs";
import { mathStrings } from "./strings";

const fields = (item: Parameters<typeof mathStrings>[0][number]) =>
  mathStrings([item]).map((o) => `${o.path} ${o.role}`);

describe("mathStrings", () => {
  it("splits an assignment into its sides", () => {
    const item = mathItemConfigs[MathItemType.Variable].make("v");
    expect(fields(item)).toEqual(["value.lhs lhs", "value.rhs expr"]);
  });

  it("skips a Boolean field holding a literal, which shows a toggle", () => {
    const item = mathItemConfigs[MathItemType.BooleanVariable].make("b");
    expect(fields(item)).toEqual(["value.lhs lhs"]);
    item.properties.value.rhs = "a>0";
    expect(fields(item)).toEqual(["value.lhs lhs", "value.rhs expr"]);
  });

  it("keeps only the parameters the editor shows: the first expression's", () => {
    const surface = mathItemConfigs[MathItemType.ParametricSurface].make("s");
    expect(fields(surface)).toEqual(
      expect.arrayContaining([
        "expr.params.0 param",
        "expr.params.1 param",
        "domain.items.1.rhs expr",
      ]),
    );
    expect(fields(surface)).not.toContain("domain.items.1.params.0 param");

    const implicit = mathItemConfigs[MathItemType.ImplicitSurface].make("i");
    expect(fields(implicit)).toContain("lhs.params.0 param");
    expect(fields(implicit)).not.toContain("rhs.params.0 param");
  });
});
