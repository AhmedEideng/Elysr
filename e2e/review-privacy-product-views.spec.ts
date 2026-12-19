import { expect, test } from "@playwright/test";

test("archived review names are masked in initial HTML and after hydration", async ({ page }) => {
  const response = await page.goto("/products/cialis-tadalafil-20mg-30-tablets");
  const html = await response!.text();
  expect(html).not.toContain("أحمد سمير");
  expect(html).toContain("أحمد س.");
  await expect(page.getByText("أحمد س.", { exact: true })).toBeVisible();
  expect(await page.content()).not.toContain("أحمد سمير");
});

test("product page queues one categorized GA4 view_item", async ({ page }) => {
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.goto("/products/digital-vacuum-pump");
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const data =
          (window as unknown as { dataLayer: Array<IArguments | Record<string, unknown>> })
            .dataLayer || [];
        return data.filter(
          (entry) =>
            (entry as IArguments)[0] === "event" && (entry as IArguments)[1] === "view_item",
        ).length;
      }),
    )
    .toBe(1);
  const views = await page.evaluate(() => {
    const data = (window as unknown as { dataLayer: IArguments[] }).dataLayer || [];
    return data
      .filter((entry) => entry[0] === "event" && entry[1] === "view_item")
      .map((entry) => entry[2]);
  });
  expect(views).toHaveLength(1);
  expect(views[0]).toMatchObject({
    currency: "EGP",
    items: [{ item_id: "d-01", item_category: "devices" }],
  });
});

test("medical article warns against PDE5 medicines with nitrates", async ({ page }) => {
  const response = await page.goto("/education/medications-affecting-libido");
  const html = await response!.text();
  expect(html).not.toContain("لا تخلط أدوية جنسية مع أدوية الضغط (النترات) إلا بإشراف طبي صارم");
  expect(html).toContain("لا تستخدم السيلدينافيل أو التادالافيل");
  await expect(page.getByText(/لا تستخدم السيلدينافيل أو التادالافيل/)).toBeVisible();
});

test("privacy page describes real analytics behavior before and after hydration", async ({
  page,
}) => {
  const response = await page.goto("/privacy");
  const html = await response!.text();
  expect(html).not.toContain("يُحمَّل كود التحليل بعد أول تفاعل حقيقي فقط");
  expect(html).toContain("أسماء المنتجات وقيمها");
  await expect(page.getByText(/قد تتضمن أحداث/)).toBeVisible();
});
