import { describe, expect, it } from "vitest";
import { products } from "@/data/products";
import previousPrices from "./prices-before-increase.json";
import approvedPrices from "./approved-prices.json";

it("matches the owner-approved price proposal for every product", () => {
  const approved: Record<string, number> = approvedPrices;
  const previous: Record<string, number> = previousPrices;
  expect(products).toHaveLength(Object.keys(approved).length);
  for (const product of products) {
    expect(product.price, product.id).toBe(approved[product.id]);
    const exempt = product.category === "devices" || ["m-31", "m-60"].includes(product.id);
    if (exempt) expect(product.price, product.id).toBe(previous[product.id]);
    else
      expect(Math.abs(product.price - (previous[product.id] + 30)), product.id).toBeLessThanOrEqual(
        product.id === "m-37" ? 20 : 10,
      );
  }
});

describe("exempt product prices", () => {
  it.each(["m-31", "m-60"])("keeps %s at 400 EGP", (id) => {
    expect(products.find((product) => product.id === id)?.price).toBe(400);
  });
});
