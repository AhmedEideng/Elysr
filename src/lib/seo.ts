/**
 * Helpers لإدارة الـ SEO على مستوى الـ SPA:
 * - تحديث <title>, meta description, og tags, twitter, canonical
 * - حقن JSON-LD (Schema.org)
 */

import { assetUrl } from "@/lib/cache";
import { PRODUCT_META_DESCRIPTIONS } from "@/data/product-meta-descriptions";
import {
  getArchivedReviewSummary,
  getProductReviews,
  reviewDatePublished,
  VISIBLE_REVIEW_COUNT,
  type ProductCategory,
} from "@/lib/legacy-product-reviews";
import { GOVERNORATE_SHIPPING, getShippingDeliveryWindow } from "@/lib/site-config";

const SITE_URL = "https://elysrmedical.store";

/**
 * يبني meta description بطول مثالي (~150-155 حرف) للظهور الكامل في نتائج Google.
 * يقطع عند حدود كلمة ويضيف "…" عند الاقتطاع. يُستخدم للـ meta description فقط
 * (الوصف الكامل يبقى في JSON-LD والمحتوى الفعلي).
 */
export function makeMetaDescription(text = "", maxLength = 155): string {
  const clean = String(text).trim().replace(/\s+/g, " ");
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > 40 ? cut.slice(0, lastSpace) : cut;
  return `${base}…`;
}

/**
 * Returns the product title for <title>/og:title.
 *
 * The limit only guards against runaway names: every catalog name (max 65
 * chars) is emitted verbatim, so the prerendered HTML and the hydrated head
 * show the identical, untruncated product name — Google decides display
 * truncation itself.
 */
export function makeProductMetaTitle(name: string, maxLength = 70, titleLatin?: string): string {
  const clean = String(name).trim().replace(/\s+/g, " ");
  // (2026-10-14 — موافقة المالكة): البراند اللاتيني يُلحق بعنوان الميتا حين
  // يخلو الاسم من أي حروف لاتينية — أعلى الاستعلامات طلباً تبحث باللاتيني
  // (kreva gel ~7.4k ظهور/شهر، dooz ~1.7k) والعنوان أقوى سطح لها. الميزانية
  // تُحسب بعد حجز مكان اللاحقة حتى لا يُقص البراند اللاتيني أبداً.
  const suffix = titleLatin && !/[A-Za-z]/.test(clean) ? ` | ${titleLatin}` : "";
  const budget = maxLength - suffix.length;
  if (clean.length <= budget) return `${clean}${suffix}`;

  const cut = clean.slice(0, Math.max(1, budget - 1));
  const lastSpace = cut.lastIndexOf(" ");
  let base = lastSpace > 20 ? cut.slice(0, lastSpace) : cut;
  const openParen = base.lastIndexOf("(");
  const closeParen = base.lastIndexOf(")");
  if (openParen > closeParen && openParen > base.length - 28) {
    base = base.slice(0, openParen).trimEnd();
  }
  return `${base.trimEnd()}…${suffix}`;
}

type ProductMetaCategory = "men" | "women" | "devices";

type ProductMetaInput = {
  id?: string;
  name: string;
  nameEn?: string;
  category?: ProductMetaCategory;
  description: string;
  stock?: number;
  price?: number;
  rating?: number;
  reviews?: number;
  benefits?: string[];
  ingredients?: string;
  usage?: string;
};

/**
 * A concise product-specific identity and factual detail from the catalog.
 * No prices, delivery promises, ratings or generic sales boilerplate.
 * Search results may use a different snippet, and no fixed length guarantees display.
 */
export function makeProductMetaDescription(p: ProductMetaInput, maxLength = 155): string {
  const name = String(p.name).trim().replace(/\s+/g, " ");
  const full = (p.id && PRODUCT_META_DESCRIPTIONS[p.id]) || name;
  if (full.length <= maxLength) return full;
  // Fallback for future catalog additions: prefer a complete identity over a
  // misleading mid-sentence cut. Existing reviewed entries all fit in full.
  return name.length <= maxLength ? name : makeMetaDescription(name, maxLength);
}
const DEFAULT_OG = `${SITE_URL}/og-default.webp`;

function oneYearFromToday(): string {
  return new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function absoluteUrl(url?: string): string {
  if (!url) return DEFAULT_OG;
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

/**
 * Structured data + social previews use the plain absolute image URL.
 *
 * The cache-busting `?v=N` suffix belongs to on-page <img> tags only: adding it
 * here made the hydrated og:image/Product schema disagree with the identical
 * value the prerendered HTML already declares.
 */
function absoluteProductImage(url?: string): string {
  if (!url) return DEFAULT_OG;
  // نفس suffix كسر الكاش الذي يستخدمه الفيد والـ og:image في نسخة الـ prerender:
  // عنوان صورة جديد يجبر جوجل على إعادة جلبها بدل الاعتماد على مصغّرة قديمة.
  return absoluteUrl(assetUrl(url));
}

interface SeoMeta {
  title?: string;
  description?: string;
  image?: string;
  type?: "website" | "article" | "product";
  noindex?: boolean;
}

function setMeta(selector: string, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    const [, key, val] = selector.match(/\[(.+?)="(.+?)"\]/) ?? [];
    if (key && val) el.setAttribute(key, val);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applySeo(meta: SeoMeta = {}) {
  const path = typeof window !== "undefined" ? window.location.pathname : "/";
  const url = `${SITE_URL}${path}`;
  const title = meta.title ?? "اليسر ميديكال | منتجات الصحة والسعادة الزوجية الأصلية في مصر";
  const description =
    meta.description ??
    "اليسر ميديكال شركة متخصصة في منتجات الصحة والسعادة الزوجية الأصلية للرجال والنساء في مصر. منتجات أصلية مختارة بعناية، شحن سري ودفع عند الاستلام.";
  const image = absoluteUrl(meta.image);

  document.title = title;

  setMeta('meta[name="description"]', "content", description);
  // Use richer robots directive on indexable pages so Google can preview large images
  // and longer snippets (better SERP CTR).
  const robotsContent = meta.noindex
    ? "noindex,follow,noarchive,nosnippet,noimageindex"
    : "index,follow,max-image-preview:large,max-snippet:-1";
  setMeta('meta[name="robots"]', "content", robotsContent);
  // A Google-specific tag exists in the HTML template, so it must be updated too;
  // otherwise it can override the general robots directive after SPA navigation.
  setMeta('meta[name="googlebot"]', "content", robotsContent);

  // Open Graph
  setMeta('meta[property="og:title"]', "content", title);
  setMeta('meta[property="og:description"]', "content", description);
  setMeta('meta[property="og:type"]', "content", meta.type ?? "website");
  setMeta('meta[property="og:url"]', "content", url);
  setMeta('meta[property="og:image"]', "content", image);
  setMeta(
    'meta[property="og:locale"]',
    "content",
    // (2026-10-11) اللغة تتبع لغة المستند: صفحات /en تعلن en_US حتى تتطابق
    // مع نسخة الـ prerender بعد الـ hydration (التكافؤ).
    typeof document !== "undefined" && document.documentElement.lang === "en" ? "en_US" : "ar_EG",
  );

  // Twitter — البطاقة تتبع نسبة الصورة الحقيقية مطابقةً لنسخة الـ prerender
  // (كان تثبيت summary_large_image هنا يعاكس إصلاح النسبة بعد التنقل الداخلي).
  setMeta('meta[name="twitter:title"]', "content", title);
  setMeta('meta[name="twitter:description"]', "content", description);
  setMeta('meta[name="twitter:image"]', "content", image);
  applyTwitterCardFor(image);

  // Canonical
  setLink("canonical", url);
}

/**
 * نسبة الصور التي قِيست في هذه الجلسة — مفتاحها المسار **نسبياً**.
 * (2026-11-14) كانت كل عملية تنقّل تُنزّل صورة الـ OG كاملة (28KB) مرة أخرى.
 * قياس واحد لكل صورة في الجلسة يكفي: النسبة ثابتة لا تتغير.
 * @type {Map<string, number>}
 */
const ogAspectCache = new Map();

/**
 * اختيار `twitter:card` من نسبة الصورة الفعلية.
 *
 * ⚠️ (2026-11-14) إصلاح: كان القياس يُنزّل الصورة من **الرابط المطلق للإنتاج**
 * (`https://elysrmedical.store/...`). على أي نطاق غير الـ apex (www، دومين
 * مخصص، Vercel Preview، localhost) يصبح الرابط cross-origin فتحجبه سياسة
 * `img-src 'self'` — فيظهر CSP violation في الكونسول على **كل صفحة**
 * (Lighthouse: errors-in-console + inspector-issues = 0) بلا أي فائدة.
 * الحل: القياس بمسار نسبي (same-origin دائماً) + كاش للنسبة.
 *
 * @param {string} absoluteImage الرابط المطلق المستخدم في الميتا (يبقى كما هو).
 */
function applyTwitterCardFor(absoluteImage: string) {
  /** @param {number} ratio */
  const setCard = (ratio: number) => {
    setMeta(
      'meta[name="twitter:card"]',
      "content",
      ratio >= 1.4 ? "summary_large_image" : "summary",
    );
  };

  const cached = ogAspectCache.get(absoluteImage);
  if (cached !== undefined) {
    setCard(cached);
    return;
  }
  if (typeof Image === "undefined") return;

  // مسار نسبي لنفس الأصل — يحافظ على القياس ويمنع حجب CSP.
  const sameOriginSrc = absoluteImage.startsWith(SITE_URL)
    ? absoluteImage.slice(SITE_URL.length) || "/"
    : absoluteImage;
  if (!sameOriginSrc.startsWith("/")) return; // صورة خارجية: البطاقة تبقى كما هي في الـ prerender

  const probe = new Image();
  probe.onload = () => {
    const ratio =
      probe.naturalWidth && probe.naturalHeight ? probe.naturalWidth / probe.naturalHeight : 2;
    ogAspectCache.set(absoluteImage, ratio);
    setCard(ratio);
  };
  probe.src = sameOriginSrc;
}

/**
 * يحقن JSON-LD في <head> مع id محدد لتجنّب التكرار.
 */
export function injectJsonLd(id: string, data: Record<string, unknown>) {
  const tagId = `ldjson-${id}`;
  let el = document.getElementById(tagId) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement("script");
    el.id = tagId;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function clearJsonLd(id: string) {
  document.getElementById(`ldjson-${id}`)?.remove();
}

/**
 * يزيل سكربتات JSON-LD التي حُقنت وقت الـ prerender (data-prerender)
 * حتى لا تتكرر مع النسخ التي يحقنها React بعد الـ hydration.
 * تُستدعى مرة واحدة قبل injectJsonLd في صفحات المنتجات/المقالات/الفئات.
 */
export function clearPrerenderJsonLd() {
  document
    .querySelectorAll('script[type="application/ld+json"][data-prerender]')
    .forEach((el) => el.remove());
}

// Schema builders جاهزة
/** Merchant shipping bands generated from the same governorate config used at checkout. */
export function merchantShippingDetails() {
  type ShippingBand = {
    rate: number;
    regions: string[];
    delivery: ReturnType<typeof getShippingDeliveryWindow>;
  };

  // Group by both price and delivery window so the schema cannot claim
  // 1–5 days for Cairo/Giza when the customer-facing policy says 24–48 hours.
  const byBand = new Map<string, ShippingBand>();
  for (const entry of GOVERNORATE_SHIPPING) {
    const delivery = getShippingDeliveryWindow(entry.name);
    const key = `${entry.shipping}:${delivery.key}`;
    const band = byBand.get(key) ?? { rate: entry.shipping, regions: [], delivery };
    band.regions.push(entry.name);
    byBand.set(key, band);
  }

  return [...byBand.values()].map(({ rate, regions, delivery }) => ({
    "@type": "OfferShippingDetails",
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: "EG",
      addressRegion: regions,
    },
    shippingRate: {
      "@type": "MonetaryAmount",
      value: rate,
      currency: "EGP",
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      // The public promise is already a total delivery window. Keep handling
      // at zero here so transitTime matches the visible 1–2 / 2–4 day range.
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: 0,
        maxValue: 0,
        unitCode: "DAY",
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: delivery.minDays,
        maxValue: delivery.maxDays,
        unitCode: "DAY",
      },
    },
  }));
}

export const productSchema = (p: {
  id: string;
  slug: string;
  name: string;
  nameEn?: string;
  searchAliases?: string[];
  brand?: string;
  mpn?: string;
  gtin?: string;
  description: string;
  price: number;
  stock: number;
  approvedReviewSummary?: { ratingValue: number; reviewCount: number };
  category?: string;
  image?: string;
}) => {
  // الـ markup يعكس المحتوى المرئي حرفياً: نفس دالة الاختيار الحتمية ونفس
  // العدد الذي تعرضه واجهة React (مصدر وحيد VISIBLE_REVIEW_COUNT).
  const reviewCategory: ProductCategory | null =
    p.category === "men" || p.category === "women" || p.category === "devices" ? p.category : null;
  // (2026-11-14) البوابة لم تعد `approvedReviewSummary` وحدها: بعد أن صار
  // الأرشيف هو مصدر التقييم الإجمالي، كان ممكنًا أن يخرج `aggregateRating`
  // بلا أي `Review` في نفس الـ markup لو نسِي المستدعي تمرير الحقل.
  // القاعدة الآن: وجود أرشيف **أو** ملخص مُمرَّر = هناك مراجعات تُعرض.
  const archivedSummaryForVisibility = reviewCategory ? getArchivedReviewSummary(p.slug) : null;
  const hasReviewSource = Boolean(archivedSummaryForVisibility || p.approvedReviewSummary);
  const visibleReviews =
    reviewCategory && hasReviewSource
      ? getProductReviews(p.slug, reviewCategory, VISIBLE_REVIEW_COUNT).reviews
      : [];
  // 🎯 (2026-11-14) مصدر واحد للتقييم الإجمالي: أرشيف المنتج نفسه الذي تُعرض
  // منه المراجعات. قبل ذلك كان `aggregateRating` يأخذ رقمين من بيانات المنتج
  // (`product.rating` / `product.reviews`) — مصدر ثانٍ مستقل عن الأرشيف، يعطي
  // `reviewCount` أكبر من عدد المراجعات المعروضة/المُعلَّمة في نفس الصفحة
  // (11 مقابل 6 مثلاً) وهو ما يخالف سياسة Google بأن الـ markup يعكس المراجعات
  // الفعلية للعنصر. الآن: الأرشيف هو المصدر، والدالة موجودة أصلاً
  // (`getArchivedReviewSummary`) وكانت غير مستخدمة.
  const archivedSummary = archivedSummaryForVisibility;
  const ratingSummary = archivedSummary
    ? { ratingValue: archivedSummary.rating, reviewCount: archivedSummary.reviewCount }
    : p.approvedReviewSummary;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    // Search aliases must stay in both copies (prerender + hydrated) so the
    // initial HTML and the rendered DOM never declare different structured data.
    // (2026-10-14) alternativeName يحمل العلامة اللاتينية (nameEn) إضافةً
    // للألقاب العربية: استعلامات البراند اللاتيني («kreva gel»، «dooz»،
    // «lady era»، «procomil»… ≈ 25 ألف ظهور/شهر في ملف طلبات البحث) لم يكن
    // لها نص علامة لا في العنوان ولا في السكيما للمنتجات التي لا يحمل اسمها
    // العربي العلامة. السكيما قناة آمنة بلا تغيير نص ظاهر ولا كسر تكافؤ.
    ...(p.nameEn || p.searchAliases?.length
      ? {
          alternativeName: [...(p.nameEn ? [p.nameEn] : []), ...(p.searchAliases ?? [])],
        }
      : {}),
    description: p.description,
    sku: p.id,
    // (2026-11-15 · مراجعة نهائية) url المطلق للمنتج + itemCondition: حقلان
    // مطلوبان لبطاقة المنتج الغنية، وكانا غائبين عن كل المنتجات الـ91.
    url: `${SITE_URL}/products/${p.slug}`,
    ...(p.mpn?.trim() ? { mpn: p.mpn.trim() } : {}),
    ...(p.gtin?.trim() ? { gtin: p.gtin.trim() } : {}),
    image: absoluteProductImage(p.image),
    ...(ratingSummary &&
    Number.isFinite(ratingSummary.ratingValue) &&
    ratingSummary.ratingValue >= 1 &&
    ratingSummary.ratingValue <= 5 &&
    Number.isInteger(ratingSummary.reviewCount) &&
    ratingSummary.reviewCount >= 1
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: ratingSummary.ratingValue,
            reviewCount: ratingSummary.reviewCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(visibleReviews.length
      ? {
          review: visibleReviews.map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.name },
            ...(reviewDatePublished(r) ? { datePublished: reviewDatePublished(r) } : {}),
            reviewBody: r.text,
            reviewRating: {
              "@type": "Rating",
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
    offers: {
      "@type": "Offer",
      price: p.price,
      priceCurrency: "EGP",
      availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: `${SITE_URL}/products/${p.slug}`,
      priceValidUntil: oneYearFromToday(),
      validFrom: "2026-01-01",
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "EG",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      },
      shippingDetails: merchantShippingDetails(),
    },
    ...(p.brand?.trim() ? { brand: { "@type": "Brand", name: p.brand.trim() } } : {}),
  };
};

export const articleSchema = (a: {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  readMin: number;
  image?: string;
  author?: { name: string; role: string; credentials: string };
  reviewer?: { name: string; role: string; credentials: string };
  // (2026-09-17) إلزامي بلا fallback: تاريخ ناقص = الحقل بيختفي من
  // الـ schema (JSON بيحذف undefined) — أفضل من تاريخ مزيف (Trust).
  publishedAt: string;
  updatedAt: string;
  sources?: { title: string; url: string; publisher: string }[];
}) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline: a.title,
  description: a.excerpt,
  image: absoluteUrl(a.image),
  articleSection: a.category,
  timeRequired: `PT${a.readMin}M`,
  inLanguage: "ar-EG",
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": `${SITE_URL}/education/${a.slug}`,
  },
  // (2026-09-17) مفيش أي fallback مزيف: التاريخ حق المقال الحقيقي
  // (data-integrity بتتأكد منه) — و لو ناقص، الحقل بيختفي من الـ schema
  // بدل ما نطبع 2025-01-01 أو "اليوم" (Trust issue في الـ YMYL niche).
  datePublished: a.publishedAt,
  dateModified: a.updatedAt,
  author: {
    "@type": "Person",
    // (2026-09-16) ربط هوكلية بذات كيان المؤسس في /about (نفس الـ @id) —
    // كل المقالات 56 + صفحة من نحن تشير لـ Person واحد صاحب الاعتمادات
    // (إشارة E-E-A-T واضحة بدل 56 كيانًا منفصلًا).
    "@id": `${SITE_URL}/about#founder`,
    name: a.author?.name ?? "د. أحمد عابد",
    description: a.author?.credentials,
    jobTitle: a.author?.role ?? "إعداد ومراجعة المحتوى",
    url: `${SITE_URL}/about`,
    worksFor: {
      "@type": "Organization",
      name: "اليسر ميديكال",
      url: SITE_URL,
    },
  },
  // Prerender parity: the static HTML declares each citation as a CreativeWork
  // (title + publisher) and the publisher as the Arabic brand name. Both copies
  // must stay identical or Google sees two different Article entities.
  citation:
    a.sources?.map((source) => ({
      "@type": "CreativeWork",
      name: source.title,
      url: source.url,
      publisher: { "@type": "Organization", name: source.publisher },
    })) ?? [],
  publisher: {
    "@type": "Organization",
    name: "اليسر ميديكال",
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/logo.png`,
    },
  },
});

export const breadcrumbSchema = (items: { name: string; url: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.name,
    item: `${SITE_URL}${it.url}`,
  })),
});

/**
 * FAQPage schema — تعليم آلي لأسئلة الصفحة وأجوبتها (أزواج Question/Answer).
 *
 * (2026-11-15) تصحيح معلومة قديمة: جوجل **أوقفت FAQ rich result نهائيًا في
 * 7 مايو 2026** لكل المواقع (بعد حصرها في المواقع الحكومية/الصحية من أغسطس
 * 2023)، وشالت الدعم من Rich Results Test وتقرير Search Console في يونيو
 * 2026 ومن الـAPI في أغسطس 2026. فالسكيما **لا تُنتج أي مظهر مرئي في جوجل**
 * ولا تُحسّن الـCTR — قيمتها الباقية أنها تجعل السؤال/الجواب قابلين للاستخراج
 * لمحركات وأدوات أخرى (ومنها محركات الإجابة)، بشرط تطابقها حرفيًا مع النص
 * المرئي في الصفحة. لذلك في صفحات المنتجات تُبنى من نفس مصدر النص المرئي
 * (`getProductFAQs`)، وأي سؤال غير ظاهر للزائر = خطأ في التدقيق.
 */
export const faqSchema = (faqs: { question: string; answer: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: f.answer,
    },
  })),
});

/**
 * ItemList schema — لصفحات الفئات (men/women/devices).
 * يساعد Google يفهم أن الصفحة قائمة منتجات مرتبة.
 */
export const itemListSchema = (
  items: { id?: string; name: string; slug: string; image?: string; price: number }[],
  listName: string,
) => {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: listName,
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/products/${it.slug}`,
      name: it.name,
      image: it.image ? absoluteUrl(it.image) : undefined,
    })),
  };
};

/**
 * (2026-10-11) hreflang وقت التشغيل: يزيل أي alternates قديمة ويحقن مجموعة
 * الصفحة الحالية (نفس alternatesFor التي يستخدمها الـ prerender والـ sitemap)
 * حتى لا تبقى روابط لغة قديمة بعد التنقل الداخلي، وتتطابق النسختان تماماً.
 */
export function applyHreflang(alternates: { lang: string; href: string }[]): void {
  if (typeof document === "undefined") return;
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((n) => n.remove());
  for (const a of alternates) {
    const link = document.createElement("link");
    link.rel = "alternate";
    link.hreflang = a.lang;
    link.href = absoluteUrl(a.href);
    document.head.appendChild(link);
  }
}
