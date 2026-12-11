import { describe, expect, it } from "vitest";
import { products } from "@/data/products";
import previousPrices from "./prices-before-increase.json";

it("increases each non-exempt product by exactly 30 EGP", () => {
  const oldPrices: Record<string, number> = previousPrices;
  expect(products).toHaveLength(Object.keys(oldPrices).length);
  for (const product of products) {
    const exempt = product.category === "devices" || ["m-31", "m-60"].includes(product.id);
    expect(product.price, product.id).toBe(oldPrices[product.id] + (exempt ? 0 : 30));
  }
});

describe("exempt product prices", () => {
  it.each(["m-31", "m-60"])("keeps %s at 400 EGP", (id) => {
    expect(products.find((product) => product.id === id)?.price).toBe(400);
  });
});
