import { describe, expect, it } from "vitest";
import { products, getBundleProductType } from "@/data/products";
import { getProductFAQs } from "@/data/product-faqs";
import { seoLandingPages } from "@/data/landing-pages";

describe("owner product form corrections", () => {
  it("describes New Gold as drops without unsupported spray instructions", () => {
    const p = products.find((x) => x.id === "w-01")!;
    expect(p.name).toContain("قطرات");
    expect(p.nameEn).toContain("Drops");
    expect(getBundleProductType(p)).toBe("drops");
    expect(p.price).toBe(320);
    expect(p.slug).toBe("connubial-new-gold-newgold-spray");
    const text = JSON.stringify([
      p.name,
      p.nameEn,
      p.description,
      p.benefits,
      p.ingredients,
      p.usage,
      getProductFAQs(p),
    ]);
    expect(text).not.toMatch(/بخاخ|رش|Spray/i);
    expect(p.usage).toContain("٥ إلى ٧ قطرات عن طريق الفم");
    expect(text).not.toContain("العبوة");
    expect(p.description).toContain("لدعم الرغبة والإثارة");
    for (const ingredient of [
      "إل-أرجينين",
      "الجينسنج الأحمر",
      "الماكا",
      "الجنكة بيلوبا",
      "B6",
      "B12",
    ]) {
      expect(p.ingredients).toContain(ingredient);
    }
  });
  it("describes Golden Horse Plus as honey, not paste", () => {
    const p = products.find((x) => x.id === "m-20")!;
    expect(p.name).toContain("العسل الملكي");
    expect(p.price).toBe(230);
    expect(p.slug).toBe("golden-horse-royal-honey-plus");
    expect(JSON.stringify([p.name, p.description, p.benefits, getProductFAQs(p)])).not.toMatch(
      /معجون/,
    );
    const guide = seoLandingPages.find((x) => x.slug === "royal-honey-products");
    expect(JSON.stringify(guide)).toContain("عسل جولدن هورس بلس 230 ج.م");
  });
});
