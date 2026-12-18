import { describe, expect, it } from "vitest";

describe("Lighthouse dependency runtime", () => {
  it("loads the Lighthouse runtime with the overridden dependency graph", async () => {
    const lighthouse = await import("lighthouse");

    expect(lighthouse.default).toBeTypeOf("function");
    expect(lighthouse.startFlow).toBeTypeOf("function");
  });
});
