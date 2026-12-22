import { expect, test } from "@playwright/test";

const unavailableProducts = [
  { slug: "treand-gel", name: "تريند" },
  { slug: "sotara-gel-50gm", name: "سوتارا" },
  { slug: "mr-big-extra-size-cream-qlito", name: "مستر بيغ" },
  { slug: "titan-gel-special-gel-for-penis", name: "تيتان الروسي" },
];

test("unavailable products open from the category without allowing a purchase", async ({
  page,
}) => {
  for (const product of unavailableProducts) {
    await page.goto("/products/men");
    const link = page.locator(`a[href="/products/${product.slug}"]`).first();
    const card = link.locator("xpath=ancestor::div[contains(@class, 'product-card-deferred')]");
    await expect(card.getByRole("button", { name: "نفد المخزون" })).toBeDisabled();
    await expect(card.getByText("نفد المخزون").first().locator("..")).toHaveCSS(
      "pointer-events",
      "none",
    );
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/products/${product.slug}$`));
    await expect(page.getByText("هذا المنتج غير متوفر حالياً")).toBeVisible();
    await expect(page.getByRole("button", { name: "أضف للسلة لطلب أكثر من منتج" })).toHaveCount(0);
  }
});
