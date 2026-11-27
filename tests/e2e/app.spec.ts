import { test, expect, type APIRequestContext } from "@playwright/test";

type Job = {
  id: string;
  pkg: string;
  version: string;
  status: string;
  verdict: string | null;
  rotBefore: number | null;
};

async function getJobs(request: APIRequestContext): Promise<Job[]> {
  const res = await request.get("/api/jobs");
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { jobs: Job[] };
  return body.jobs;
}

test.describe("cemetery", () => {
  test("health endpoint reports ok and a drained queue", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBeTruthy();
    const body = (await res.json()) as { ok: boolean; queue: { queued: number; running: number } };
    expect(body.ok).toBe(true);
    expect(body.queue.queued).toBe(0);
    expect(body.queue.running).toBe(0);
  });

  test("lists one gravestone per case", async ({ page, request }) => {
    const jobs = await getJobs(request);
    expect(jobs.length).toBeGreaterThanOrEqual(4);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /Graveyard/ })).toBeVisible();
    await expect(
      page.locator('section[aria-label="Cemetery — package list"] a[href^="/p/"]'),
    ).toHaveCount(jobs.length);

    for (const job of jobs) {
      await expect(page.locator(`a[href="/p/${job.id}"]`)).toBeVisible();
    }
  });

  test("sorts by decay score descending", async ({ page }) => {
    await page.goto("/?sort=score");
    const scores = await page
      .locator('section[aria-label="Cemetery — package list"] [role="meter"]')
      .evaluateAll((els) => els.map((el) => Number(el.getAttribute("aria-valuenow"))));
    expect(scores.length).toBeGreaterThan(1);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  test("rejects an invalid package name in the UI", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("npm package name").fill("Not A Package!");
    await page.getByRole("button", { name: "Resurrect" }).click();
    await expect(
      page.locator('section[aria-label="Submit a package for resurrection"] [role="alert"]'),
    ).toContainText("Validation error");
    await expect(page).toHaveURL(/\/$/);
  });

  test("package manager defaults to npm and offers yarn and pnpm", async ({ page }) => {
    await page.goto("/");
    const select = page.getByLabel("Package manager");
    await expect(select).toHaveValue("npm");
    await expect(select.locator("option")).toHaveText(["npm", "yarn", "pnpm"]);
  });

  test("re-submitting a finished package reuses its case", async ({ page, request }) => {
    const jobs = await getJobs(request);
    const existing = jobs.find((j) => j.pkg === "left-pad" && j.status === "done");
    test.skip(!existing, "left-pad is not seeded in this environment");

    await page.goto("/");
    await page.getByLabel("npm package name").fill("left-pad");
    await page.getByLabel("Package version (optional)").fill("1.3.0");
    await page.getByRole("button", { name: "Resurrect" }).click();

    await expect(page).toHaveURL(new RegExp(`/p/${existing!.id}$`));
    await expect(page.getByRole("heading", { level: 1, name: "left-pad" })).toBeVisible();
  });

  test("case page shows verdict, plan and downloadable artifacts", async ({ page, request }) => {
    const jobs = await getJobs(request);
    const revived = jobs.find((j) => j.verdict === "REVIVED");
    test.skip(!revived, "no revived case is seeded in this environment");

    await page.goto(`/p/${revived!.id}`);
    await expect(page.getByRole("status", { name: "Verdict: REVIVED" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Autopsy" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Resurrection Plan" })).toBeVisible();

    const download = page.getByRole("link", { name: "Download bundle.tar.gz" });
    await expect(download).toBeVisible();

    const href = await download.getAttribute("href");
    const res = await request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/gzip");
    expect((await res.body()).byteLength).toBeGreaterThan(0);
  });

  test("each artifact kind is downloadable", async ({ request }) => {
    const jobs = await getJobs(request);
    const done = jobs.find((j) => j.status === "done");
    test.skip(!done, "no finished case is seeded in this environment");

    for (const kind of ["bundle.tar.gz", "report.json", "report.md"]) {
      const res = await request.get(`/api/jobs/${done!.id}/artifact?kind=${encodeURIComponent(kind)}`);
      expect(res.status(), kind).toBe(200);
      expect((await res.body()).byteLength, kind).toBeGreaterThan(0);
    }
  });
});

test.describe("prototype themes", () => {
  const palettes = [
    { variant: "A", theme: "dark", bg: "rgb(5, 6, 5)", signature: "GRAVEYARD.SYS" },
    { variant: "A", theme: "light", bg: "rgb(244, 241, 230)", signature: "GRAVEYARD.SYS" },
    { variant: "B", theme: "light", bg: "rgb(231, 228, 224)", signature: "THE GRAVEYARD" },
    { variant: "B", theme: "dark", bg: "rgb(23, 20, 18)", signature: "THE GRAVEYARD" },
    { variant: "C", theme: "dark", bg: "rgb(13, 10, 26)", signature: "Bring it back." },
    { variant: "C", theme: "light", bg: "rgb(246, 244, 255)", signature: "Bring it back." },
  ] as const;

  for (const { variant, theme, bg, signature } of palettes) {
    test(`${variant}/${theme} applies its token palette`, async ({ page }) => {
      await page.goto(`/prototype/ui-theme?variant=${variant}&theme=${theme}`);
      await expect(page.getByText(signature).first()).toBeVisible();
      const painted = await page.evaluate(() => {
        const root = document.querySelector("[data-pv]");
        const el = root?.querySelector(".min-h-screen");
        return el ? getComputedStyle(el).backgroundColor : null;
      });
      expect(painted).toBe(bg);
    });
  }

  test("production build hides the prototype switcher", async ({ page }) => {
    await page.goto("/prototype/ui-theme?variant=A");
    await expect(page.getByLabel("Prototype variant switcher")).toHaveCount(0);
  });

  test("variants fit a phone viewport without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const variant of ["A", "B", "C"] as const) {
      await page.goto(`/prototype/ui-theme?variant=${variant}`);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth, variant).toBeLessThanOrEqual(overflow.innerWidth + 1);
    }

    await page.goto("/prototype/ui-theme?variant=A");
    const mobileLayout = await page.evaluate(() => {
      const root = document.querySelector("[data-pv]");
      const mobile = Array.from(root?.querySelectorAll("div") ?? []).find((el) =>
        el.className.includes("sm:hidden"),
      );
      const desktop = Array.from(root?.querySelectorAll("div") ?? []).find((el) =>
        el.className.includes("sm:grid"),
      );
      return {
        mobile: mobile ? getComputedStyle(mobile).display : null,
        desktop: desktop ? getComputedStyle(desktop).display : null,
      };
    });
    expect(mobileLayout.mobile).not.toBe("none");
    expect(mobileLayout.desktop).toBe("none");
  });
});