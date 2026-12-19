import { products } from "@/data/products";
import { describe, expect, it } from "vitest";
import {
  getProductReviews,
  getArchivedReviewSummary,
  reviewDatePublished,
} from "@/lib/legacy-product-reviews";

describe("archived customer reviews", () => {
  it.each([
    "hammer-of-thor-capsules",
    "kreva-gel-for-men",
    "dooz-14000-delay-cream",
    "unknown-product",
  ])("never borrows category reviews for %s", (slug) => {
    expect(getProductReviews(slug, "men", 6)).toEqual({ reviews: [], rating: 0, reviewCount: 0 });
    expect(getArchivedReviewSummary(slug)).toBeNull();
  });

  it("never ships full archived reviewer names", () => {
    for (const product of products) {
      const { reviews } = getProductReviews(product.slug, product.category, 100);
      for (const review of reviews) {
        expect(review.name).toMatch(/^\S+(?:\s\S\.)?$/u);
      }
    }
  });

  it("derives catalog summaries only from complete product-specific archives", () => {
    for (const product of products) {
      const summary = getArchivedReviewSummary(product.slug);
      if (summary) {
        expect(product.rating).toBe(summary.rating);
        expect(product.reviews).toBe(summary.reviewCount);
      } else {
        expect(product).not.toHaveProperty("rating");
        expect(product).not.toHaveProperty("reviews");
      }
    }
  });

  it("preserves the supplied Vitamax archive and calculates its 4.5 average", () => {
    const result = getProductReviews("vitamax-doubleshot-energy-honey", "men", 15);

    expect(result.reviewCount).toBe(15);
    expect(result.rating).toBe(4.5);
    expect(result.reviews[0]).toMatchObject({
      name: "أحمد م.",
      city: "القاهرة",
      date: "2026/09/02",
      fixedDate: true,
    });
    expect(result.reviews.every((review) => review.helpful === 0)).toBe(true);
  });

  it.each([
    ["cialis-tadalafil-20mg-30-tablets", 7, 4.7],
    ["royal-cream", 11, 4.6],
    ["hard-on-sildenafil-130mg-dapoxetine-60mg", 8, 4.6],
    ["power-36-power-control-for-36-hours", 13, 4.7],
    ["lovezone-intimacy-at-its-peak-10x400mg", 9, 4.7],
    ["viagra-pfizer-100mg", 6, 4.7],
    ["dal-el-khair-honey-cherry", 15, 4.7],
    ["top-sellers-honey", 10, 4.7],
    ["halpeno-men-gel-50gm", 12, 4.7],
    ["lovezone-intimacy-at-its-peak-10x380mg", 14, 4.6],
    ["viagra-20-tablets", 5, 4.6],
  ])("preserves the supplied archive for %s", (slug, count, rating) => {
    const result = getProductReviews(slug, "men", Number(count));

    expect(result.reviewCount).toBe(count);
    expect(result.rating).toBe(rating);
    expect(result.reviews.every((review) => review.fixedDate === true)).toBe(true);
    expect(result.reviews.every((review) => review.city)).toBe(true);
  });
});

describe("reviewDatePublished — ISO 8601 للـ schema فقط", () => {
  it("يحوّل DD/MM/YYYY إلى ISO", () => {
    expect(
      reviewDatePublished({
        id: 1,
        name: "خ",
        text: "نص",
        rating: 5,
        date: "03/02/2026",
        helpful: 0,
        fixedDate: true,
      }),
    ).toBe("2026-02-03");
  });
  it("يمرر ISO كما هو", () => {
    expect(
      reviewDatePublished({
        id: 1,
        name: "خ",
        text: "نص",
        rating: 5,
        date: "2026-09-02",
        helpful: 0,
        fixedDate: true,
      }),
    ).toBe("2026-09-02");
  });
  it("يرفض التواريخ النسبية وكل صيغة غير مدعومة", () => {
    expect(
      reviewDatePublished({
        id: 1,
        name: "خ",
        text: "نص",
        rating: 5,
        date: "منذ يومين",
        helpful: 0,
      }),
    ).toBeNull();
    expect(
      reviewDatePublished({
        id: 1,
        name: "خ",
        text: "نص",
        rating: 5,
        date: "02-2026-03",
        helpful: 0,
        fixedDate: true,
      }),
    ).toBeNull();
  });
});
