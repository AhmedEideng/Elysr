import { describe, expect, it } from "vitest";
import { seoLandingPages } from "@/data/landing-pages";
import { products } from "@/data/products";
import {
  faqSchema,
  makeProductMetaDescription,
  makeProductMetaTitle,
  merchantShippingDetails,
  productSchema,
} from "@/lib/seo";

const product = {
  id: "m-test",
  slug: "test-product",
  name: "منتج اختبار",
  description: "وصف اختبار طويل بما يكفي لاختبار مخطط المنتج دون أي بيانات تقييمات ثابتة.",
  price: 300,
  stock: 10,
};

describe("SEO landing-page policy", () => {
  it("keeps the Cialis and Levitra educational guides indexable", () => {
    for (const slug of ["cialis-20mg-guide", "levitra-guide"]) {
      const page = seoLandingPages.find((candidate) => candidate.slug === slug);
      expect(page).toBeDefined();
      expect(page?.noindex).not.toBe(true);
    }
  });
});

describe("product JSON-LD review provenance", () => {
  it("does not emit an aggregate rating without an approved API summary", () => {
    const schema = productSchema(product);
    expect(schema).not.toHaveProperty("aggregateRating");
    expect(schema).not.toHaveProperty("mpn");
    expect(schema).not.toHaveProperty("gtin");
    expect(schema).not.toHaveProperty("brand");
  });

  it("accepts an aggregate only when the approved summary is valid", () => {
    const schema = productSchema({
      ...product,
      approvedReviewSummary: { ratingValue: 4.5, reviewCount: 2 },
    });
    expect(schema.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.5,
      reviewCount: 2,
      bestRating: 5,
      worstRating: 1,
    });
  });
});

describe("shipping structured data provenance", () => {
  it("matches the visible delivery windows", () => {
    const details = merchantShippingDetails();
    const cairo = details.find((detail) =>
      detail.shippingDestination.addressRegion.includes("القاهرة"),
    );
    const other = details.find((detail) =>
      detail.shippingDestination.addressRegion.includes("الإسكندرية"),
    );

    expect(cairo?.deliveryTime.transitTime).toMatchObject({ minValue: 1, maxValue: 2 });
    expect(other?.deliveryTime.transitTime).toMatchObject({ minValue: 2, maxValue: 4 });
    expect(cairo?.deliveryTime.handlingTime).toMatchObject({ minValue: 0, maxValue: 0 });
  });
});

describe("product metadata templates", () => {
  it("emits catalog product titles verbatim so prerender and SPA agree", () => {
    const name = "كبسولات هامر أوف ثور الألمانية الأصلية المستوردة (Hammer of Thor)";
    const title = makeProductMetaTitle(name);

    // Every catalog name fits the guard limit, so nothing is clipped: the
    // initial HTML <title> and the hydrated document.title stay identical.
    expect(title).toBe(name);
    expect(title).not.toContain("…");
  });

  it("still guards against a runaway name by trimming at a word boundary", () => {
    const title = makeProductMetaTitle(`${"اسم طويل جداً ".repeat(12)}(Brand Name)`, 60);

    expect(title.length).toBeLessThanOrEqual(61);
    expect(title.endsWith("…")).toBe(true);
  });

  // (2026-10-14 — موافقة المالكة «نفّذ دلوقتي»): البراند اللاتيني يُضاف
  // لعنوان الميتا فقط حين يخلو الاسم من اللاتيني (kreva/dooz = أعلى طلب لاتيني).
  it("appends titleLatin only when the name carries no Latin letters", () => {
    const kreva = makeProductMetaTitle("جل كريفا الألماني المتطور للرجال (50 جم)", 70, "Kreva Gel");
    expect(kreva).toBe("جل كريفا الألماني المتطور للرجال (50 جم) | Kreva Gel");
    expect(kreva.length).toBeLessThanOrEqual(70);

    const dooz = makeProductMetaTitle(
      "كريم دوز 14000 الألماني الأصلي للتأخير للرجال (20 جم)",
      70,
      "Dooz 14000",
    );
    expect(dooz.endsWith(" | Dooz 14000")).toBe(true);
    expect(dooz.length).toBeLessThanOrEqual(70);

    const alreadyLatin = makeProductMetaTitle(
      "أقراص هارد أون المزدوجة للرجال (Hard-On)",
      70,
      "Hard On",
    );
    expect(alreadyLatin).toBe("أقراص هارد أون المزدوجة للرجال (Hard-On)");

    const noToken = makeProductMetaTitle("جل سوتارا المتطور للرجال (Sotara Gel)");
    expect(noToken).toBe("جل سوتارا المتطور للرجال (Sotara Gel)");
  });

  it("uses distinct product-specific descriptions without commercial boilerplate", () => {
    expect(products).toHaveLength(91);
    const descriptions = products.map((product) => makeProductMetaDescription(product));
    expect(new Set(descriptions).size).toBe(products.length);
    for (const description of descriptions) {
      expect(description.length).toBeLessThanOrEqual(155);
      expect(description).not.toMatch(/السعر|شحن سري|الدفع عند الاستلام|ج\.م|…|⭐/);
      expect(description).not.toMatch(/\.$/);
    }
  });

  it("falls back to the product identity for unreviewed future products", () => {
    expect(
      makeProductMetaDescription({
        id: "unknown",
        name: "منتج اختبار",
        category: "men",
        description: "وصف اختبار.",
        price: 100,
      }),
    ).toBe("منتج اختبار");
  });
});

// Kreva's useful product content must not regress into shipping-only copy.
describe("Kreva product search context", () => {
  it("restores August 17 content with current price and stock, without ratings", async () => {
    const kreva = products.find((item) => item.id === "m-60")!;
    expect(kreva.price).toBe(400);
    expect(kreva.slug).toBe("kreva-gel-for-men");
    expect(kreva.titleLatin).toBeUndefined();
    expect(kreva.rating).toBeUndefined();
    expect(kreva.reviews).toBeUndefined();
    expect(kreva.stock).toBe(5000);
    // (2026-11-14) بطلب المالكة: كريفا بقى بنفس نمط باقي الكتالوج في ألقاب
    // البحث (كانت غائبة فكان بيظهر متأخر في نتائج مثل «جل تأخير»).
    // الاسم والوصف والاستخدام لم تُمسّ؛ الميتا حدّثت ضمن مراجعة جميع المنتجات.
    expect(kreva.searchAliases).toEqual(["كريڨا", "كريڨه", "جل كريفا", "جل تأخير", "Kreva Gel"]);
    expect(kreva.description).toContain("هو تركيبة جل كريمي متخصصة ثنائية المفعول (ساخن وبارد)");
    expect(makeProductMetaDescription(kreva)).toBe(
      "جل كريفا للرجال 50 جم، جل موضعي بإحساس ساخن وبارد لدعم التحكم في وقت العلاقة",
    );
    expect(kreva.usage).toBe(
      "اغسل المنطقة جيداً وجففها. ضع طبقة رقيقة من جل كريفا على العضو ودلكه بلطف لمدة 2 إلى 5 دقائق حتى يمتص تماماً. اتركه لمدة 15 إلى 20 دقيقة، ثم اغسل العضو جيداً بالماء والصابون قبل الجماع. للاستخدام الخارجي فقط. تجنب ملامسة العينين أو الجروح المفتوحة. توقف فوراً إذا ظهر أي تهيج أو احمرار.",
    );
    const schema = productSchema(kreva);
    expect(schema).not.toHaveProperty("aggregateRating");
    expect(schema).not.toHaveProperty("review");
    expect(kreva.description).not.toMatch(/راجع.*العبوة|حسب العبوة/);
    const { getProductFAQs } = await import("@/data/product-faqs");
    const faqs = getProductFAQs(kreva);
    // (2026-11-14) أُضيفت 4 أسئلة خاصة بكريفا (سعر/حجم، طريقة، تخدير، تحذيرات)
    // مثل باقي الـ88 منتجًا. الأسئلة الأربعة التاريخية تبقى كما هي، بنفس النص
    // والترتيب، بعدها مباشرة — فالاستعادة لم تُلغَ بل امتدّت.
    expect(faqs).toHaveLength(8);
    expect(faqs.slice(0, 4).map((faq) => faq.question)).toEqual([
      "ما سعر جل كريفا وحجم العبوة؟",
      "كيف أستخدم جل كريفا بشكل صحيح؟",
      "هل جل كريفا يخدّر أو يفقد الإحساس؟",
      "ما التحذيرات قبل استخدام جل كريفا؟",
    ]);
    expect(faqs[0].answer).toContain("400 جنيه");
    expect(faqs[5].answer).toBe(
      "يتم التوصيل داخل القاهرة والجيزة خلال 24-48 ساعة عمل. أما باقي محافظات الجمهورية فيستغرق الشحن من 2 إلى 4 أيام عمل كحد أقصى.",
    );
    expect(faqs.slice(4).map((faq) => faq.question)).toEqual([
      "هل التغليف سري؟",
      "كم يستغرق الشحن؟",
      "كيف يمكنني الدفع؟",
      "هل المنتجات أصلية؟",
    ]);
  });
});

// Package-1 growth fixes: query-aligned first benefits (meta source) and
// product-specific FAQs for the high-impression / low-CTR pages.
describe("high-opportunity product pages", () => {
  it("keeps query-aligned meta benefits and specific FAQs", async () => {
    const { getProductFAQs } = await import("@/data/product-faqs");
    const byId = (id: string) => products.find((item) => item.id === id)!;

    expect(byId("w-17").benefits[0]).toContain("فياجرا للنساء");
    expect(byId("m-30").benefits[0]).toContain("إملا");
    expect(byId("m-07").benefits[0]).toContain("دوز 14000");
    expect(byId("w-03").benefits[0]).toContain("سبانش فلاي");
    expect(byId("m-01").benefits[0]).toContain("هامر أوف ثور");

    const hammerFaqs = getProductFAQs(byId("m-01"));
    expect(hammerFaqs.some((f) => f.question.includes("طريقة استعمال هامر أوف ثور"))).toBe(true);
    expect(hammerFaqs.some((f) => f.answer.includes("550 جنيه"))).toBe(true);

    const doozFaqs = getProductFAQs(byId("m-07"));
    expect(doozFaqs.some((f) => f.question.includes("Dooz Gel"))).toBe(true);

    for (const product of products) {
      expect(makeProductMetaDescription(product).length).toBeLessThanOrEqual(155);
    }
  });
});

// Package-2: same treatment for the next high-impression / low-CTR cluster.
describe("package-2 product pages", () => {
  it("keeps query-aligned meta benefits and differentiating FAQs", async () => {
    const { getProductFAQs } = await import("@/data/product-faqs");
    const byId = (id: string) => products.find((item) => item.id === id)!;

    for (const id of [
      "m-15",
      "w-02",
      "m-05",
      "m-48",
      "m-32",
      "w-05",
      "m-12",
      "m-17",
      "m-37",
      "m-45",
    ]) {
      expect(getProductFAQs(byId(id)).length, id).toBeGreaterThan(4);
      expect(makeProductMetaDescription(byId(id)).length, id).toBeLessThanOrEqual(155);
    }
    expect(
      getProductFAQs(byId("m-48")).some((f) => f.question.includes("الفرق بين تيتان جل")),
    ).toBe(true);
    expect(
      getProductFAQs(byId("m-32")).some((f) => f.question.includes("الفرق بين تيتان جل جولد")),
    ).toBe(true);
    expect(
      getProductFAQs(byId("w-05")).some((f) => f.question.includes("العسل الملكي للنساء")),
    ).toBe(true);
  });
});

// Package-3: search-intent titles/excerpts for the dormant education articles.
describe("package-3 education articles", () => {
  it("keeps intent-led titles for the three articles", async () => {
    const { articles } = await import("@/data/articles");
    const bySlug = (slug: string) =>
      articles.find((a: { slug: string }) => a.slug === slug) as
        { title: string; excerpt: string } | undefined;
    expect(bySlug("delay-sprays-safe-use")?.title).toContain("طريقة الاستخدام");
    expect(bySlug("max-filler-breast-guide")?.title).toContain("الأصلي");
    expect(bySlug("medications-affecting-libido")?.title).toContain("القائمة الكاملة");
  });
});

// (2026-11-15) FAQPage لكل المنتجات: نفس مصدر النص المرئي بالحرف، بلا أسئلة
// مكررة أو أجوبة فارغة. المظهر المرئي في جوجل انتهى في 7 مايو 2026، فالحارس
// هنا على صدق التعليم الآلي ومطابقته للصفحة — لا على الـrich result.
describe("product FAQPage schema", () => {
  it("mirrors each product's visible FAQ list exactly", async () => {
    const { getProductFAQs } = await import("@/data/product-faqs");
    expect(products).toHaveLength(91);
    for (const catalogProduct of products) {
      const faqs = getProductFAQs(catalogProduct);
      const schema = faqSchema(faqs);
      expect(schema["@type"]).toBe("FAQPage");
      expect(schema.mainEntity.map((entry) => entry.name)).toEqual(faqs.map((faq) => faq.question));
      expect(new Set(schema.mainEntity.map((entry) => entry.name)).size).toBe(faqs.length);
      for (const entry of schema.mainEntity) {
        expect(entry["@type"]).toBe("Question");
        expect(entry.acceptedAnswer["@type"]).toBe("Answer");
        expect(entry.acceptedAnswer.text.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
