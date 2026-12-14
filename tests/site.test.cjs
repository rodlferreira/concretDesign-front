const { chromium } = require("playwright");
const { AxeBuilder } = require("@axe-core/playwright");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync, mkdirSync, readFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { randomBytes } = require("node:crypto");
const backend =
  process.env.BACKEND_DIR ||
  resolve(__dirname, "../../../NodeJS/concretDesign-back");
let browser, context, page, api, web, directory;
let serverLogs = "";
let baseUrl;
const { createServer } = require("node:net");
function availablePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}
async function ready(url, process) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (process.exitCode !== null) throw new Error(serverLogs);
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Not ready: ${url}\n${serverLogs}`);
}
function start(cmd, args, options) {
  const child = spawn(cmd, args, {
    ...options,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (data) => (serverLogs += data));
  child.stderr.on("data", (data) => (serverLogs += data));
  return child;
}
beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "concret-e2e-"));
  const apiPort = await availablePort();
  const webPort = await availablePort();
  baseUrl = `http://127.0.0.1:${webPort}`;
  const apiUrl = `http://127.0.0.1:${apiPort}`;
  api = start(process.execPath, ["src/server.js"], {
    cwd: backend,
    env: {
      ...process.env,
      PORT: String(apiPort),
      NODE_ENV: "test",
      DATABASE_PATH: join(directory, "quotes.sqlite"),
      DATA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      SMTP_HOST: "",
      ALLOWED_ORIGINS: baseUrl,
    },
  });
  web = start(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      String(webPort),
    ],
    {
      cwd: resolve(__dirname, ".."),
      env: { ...process.env, API_PROXY_TARGET: apiUrl },
    },
  );
  await Promise.all([ready(`${apiUrl}/api/health`, api), ready(baseUrl, web)]);
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : {}),
  });
}, 30000);
beforeEach(async () => {
  context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  if (!expect.getState().currentTestName.startsWith("cookie consent"))
    await context.addInitScript(() =>
      localStorage.setItem(
        "concret.consent",
        JSON.stringify({ version: 1, preferences: true }),
      ),
    );
  page = await context.newPage();
  await page.goto(baseUrl);
  await page.locator("h1").waitFor();
});
afterEach(async () => {
  await context?.close();
});
afterAll(async () => {
  await browser?.close();
  await Promise.all(
    [api, web].filter(Boolean).map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null) return resolve();
          child.once("exit", resolve);
          child.kill("SIGTERM");
        }),
    ),
  );
  if (directory) rmSync(directory, { recursive: true, force: true });
});
test("homepage, local images and navigation are complete", async () => {
  expect(await page.title()).toContain("ConcretDesign");
  expect(await page.locator(".project-carousel").count()).toBe(1);
  expect(await page.locator(".carousel-slide--active").count()).toBe(1);
  expect(
    await page
      .locator("img")
      .evaluateAll((images) =>
        images.every((img) => !img.complete || img.naturalWidth > 0),
      ),
  ).toBe(true);
  await page.locator(".carousel-slide--active .carousel-caption").click();
  await page.locator(".gallery-page").waitFor();
  await page.locator('.gallery-card[href="/projects/marmoris"]').click();
  expect(page.url()).toContain("/projects/marmoris");
  expect(await page.locator("h1").textContent()).toContain("Marmoris");
  expect(await page.locator(".work-photo-grid img").count()).toBe(17);
  expect(await page.getByRole("slider").count()).toBe(0);
});
test("themes and contrast persist after reload", async () => {
  expect(await page.getByRole("switch").count()).toBe(1);
  expect(await page.getByRole("switch").getAttribute("aria-checked")).toBe(
    "false",
  );

  await page
    .getByRole("switch", { name: "Alternar tema claro e escuro" })
    .click();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
  expect(await page.getByRole("switch").getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(
    await page
      .locator("body")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");
  expect(
    await page
      .locator(".services")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");

  await page
    .getByRole("button", { name: "Alto contraste", exact: true })
    .click();
  expect(await page.locator("html").getAttribute("data-contrast")).toBe("true");
  await page.reload();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
  expect(await page.getByRole("switch").getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(
    await page
      .locator("body")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");
  expect(
    await page
      .locator(".services")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(255, 255, 255)");

  expect(await page.locator("html").getAttribute("data-contrast")).toBe("true");
  await page.getByRole("switch").focus();
  await page.keyboard.press("Space");
  expect(await page.getByRole("switch").getAttribute("aria-checked")).toBe(
    "false",
  );
  expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
});
test("language selector translates page, metadata and form and persists", async () => {
  await page
    .getByRole("button", { name: "Escolher idioma", exact: true })
    .click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === "en");
  expect(await page.locator("h1").textContent()).not.toContain("Revestimentos");
  await page.goto(`${baseUrl}/orcamento`);
  await page.waitForFunction(() => document.documentElement.lang === "en");
  expect(
    await page.locator("input[name=name]").locator("..").textContent(),
  ).not.toContain("Nome");
  await page.reload();
  await page.waitForFunction(() => document.documentElement.lang === "en");
  expect(await page.title()).not.toBe(
    "ConcretDesign | Revestimentos decorativos",
  );
});
test("language search and Escape return focus to the trigger", async () => {
  const toggle = page.getByRole("button", {
    name: "Escolher idioma",
    exact: true,
  });
  await toggle.click();
  await page.getByRole("textbox", { name: "Pesquisar idioma" }).fill("Deutsch");
  expect(await page.locator(".language-grid button").count()).toBe(1);
  await page.keyboard.press("Escape");
  expect(await toggle.getAttribute("aria-expanded")).toBe("false");
  expect(await toggle.evaluate((el) => el === document.activeElement)).toBe(
    true,
  );
});
test("portfolio filter and project route work", async () => {
  await page.goto(`${baseUrl}/portfolio`);
  expect(await page.locator(".gallery-card").count()).toBe(7);
  await page.getByRole("radio", { name: /Microcimento/ }).check();
  expect(await page.locator(".gallery-card").count()).toBe(2);
  await page.locator(".gallery-card").first().click();
  expect(page.url()).toContain("/projects/microcimento-sika");
});
test("submits a quote through the actual API and persists an encrypted record", async () => {
  await page.locator(".header-quote").click();
  await page.locator("[name=name]").fill("Cliente E2E");
  await page.locator("[name=company]").fill("Empresa E2E");
  await page.locator("[name=email]").fill("e2e@example.com");
  await page.locator("[name=location]").fill("Lisboa");
  await page.locator("[name=service]").selectOption("micro");
  await page.locator("[name=consent]").check();
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/quotes") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Pedir orçamento", exact: true })
    .click();
  expect((await response).status()).toBe(201);
  await page.locator(".form-status.sent").waitFor();
  expect(await page.locator(".form-status").textContent()).toContain(
    "Pedido registado com sucesso",
  );
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(join(directory, "quotes.sqlite"), {
    readOnly: true,
  });
  try {
    const row = db.prepare("SELECT payload FROM quotes").get();
    expect(row.payload).toBeTruthy();
    expect(row.payload).not.toContain("e2e@example.com");
  } finally {
    db.close();
  }
});
test("network failure keeps input and permits a retry", async () => {
  await page.locator(".header-quote").click();
  await page.route("**/api/quotes", (r) => r.abort());
  await page.locator("[name=name]").fill("Cliente E2E");
  await page.locator("[name=company]").fill("Empresa E2E");
  await page.locator("[name=email]").fill("e2e@example.com");
  await page.locator("[name=location]").fill("Lisboa");
  await page.locator("[name=service]").selectOption("micro");
  await page.locator("[name=consent]").check();
  await page
    .getByRole("button", { name: "Pedir orçamento", exact: true })
    .click();
  await page.locator(".form-status.error").waitFor();
  expect(await page.locator("[name=name]").inputValue()).toBe("Cliente E2E");
  expect(
    await page
      .getByRole("button", { name: "Pedir orçamento", exact: true })
      .isEnabled(),
  ).toBe(true);
});
test("mobile menu, content and form fit a 375px viewport", async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  expect(await page.locator(".navigation").isVisible()).toBe(true);
  await page
    .locator(".navigation")
    .getByRole("link", { name: "Contactos" })
    .click();
  expect(await page.locator(".navigation").isVisible()).toBe(false);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  mkdirSync("test-results", { recursive: true });
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
});
test.each(["dark", "light"])(
  "no WCAG 2.2 AA accessibility violations in %s theme",
  async (theme) => {
    if (theme === "light")
      await page
        .getByRole("switch", { name: "Alternar tema claro e escuro" })
        .click();
    await page.locator("#contactos").scrollIntoViewIfNeeded();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      result.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
    mkdirSync("test-results", { recursive: true });
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path: `test-results/${theme}.png`,
      fullPage: true,
    });
    await page.screenshot({ path: `test-results/${theme}-viewport.png` });
    const about = page.locator("#sobre");
    await about.scrollIntoViewIfNeeded();
    await about.locator("img").evaluate((img) => img.decode());
    await about.screenshot({ path: `test-results/about-brand-${theme}.png` });
    await page.setViewportSize({ width: 375, height: 1200 });
    await about.screenshot({
      path: `test-results/about-brand-mobile-${theme}.png`,
    });
  },
);

test("all published languages load complete pages without horizontal overflow", async () => {
  const languages = require("../src/i18n/languages.json");
  for (const language of languages) {
    await page.locator(".language-toggle").click();
    await page.locator(".language-search input").fill(language.name);
    await page
      .getByRole("button", { name: language.name, exact: true })
      .click();
    await page.waitForFunction(
      (code) => document.documentElement.lang === code,
      language.code,
    );
    await page.locator(".language-panel").waitFor({ state: "hidden" });
    expect(await page.locator("h1").textContent()).toBeTruthy();
    for (const width of [375, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  }
}, 60000);

test("text reveals on scroll, buttons reveal the copper gradient and reduced motion stays accessible", async () => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  const title = page.locator("#sobre h2");
  await page.waitForFunction(() =>
    document.querySelector("#sobre h2")?.classList.contains("reveal-ready"),
  );
  expect(await title.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await title.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector("#sobre h2")).opacity === "1",
  );
  const button = page.locator(".header-quote");
  const initial = await button.evaluate(
    (el) => getComputedStyle(el, "::before").opacity,
  );
  await button.hover();
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".header-quote"), "::before")
        .opacity === "0",
  );
  expect(
    await button.evaluate((el) => getComputedStyle(el, "::before").opacity),
  ).not.toBe(initial);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await button.evaluate((el) => getComputedStyle(el).transform)).toBe(
    "none",
  );
  expect(await title.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.reload();
  expect(await page.locator(".reveal-ready").count()).toBe(0);
});

test.each([
  ["dark", false],
  ["light", false],
  ["dark", true],
  ["light", true],
])(
  "logo gradient hover stays visible in %s theme with high contrast %s",
  async (theme, contrast) => {
    if (theme === "light") await page.getByRole("switch").click();
    if (contrast)
      await page
        .getByRole("button", { name: "Alto contraste", exact: true })
        .click();
    const appearance = (el) => {
      const style = getComputedStyle(el);
      return {
        image: style.backgroundImage,
        color: style.backgroundColor,
        overlay: getComputedStyle(el, "::before").opacity,
      };
    };
    for (const selector of [
      ".header-quote",
      ".hero-buttons .button:not(.outline)",
      ".hero-buttons .outline",
      ".quote-form > .button",
    ]) {
      await page.mouse.move(0, 0);
      if (selector === ".quote-form > .button")
        await page.locator(".header-quote").click();
      const button = page.locator(selector);
      const before = await button.evaluate(appearance);
      if (selector !== ".hero-buttons .outline") {
        expect(before.image).toBe("none");
        expect(before.color).toBe("rgb(167, 103, 59)");
        expect(await button.evaluate((el) => getComputedStyle(el).color)).toBe(
          "rgb(33, 25, 12)",
        );
        expect(Number(before.overlay)).toBe(1);
      }
      if (selector === ".header-quote")
        await button.screenshot({
          path: `test-results/button-design-normal-${theme}-${contrast}.png`,
        });
      await button.hover();
      await page.waitForFunction(
        (selector) =>
          getComputedStyle(document.querySelector(selector), "::before")
            .opacity === (selector === ".hero-buttons .outline" ? "1" : "0"),
        selector,
      );
      expect(await button.evaluate((el) => getComputedStyle(el).color)).toBe(
        "rgb(255, 255, 255)",
      );
      if (selector === ".header-quote")
        await button.screenshot({
          path: `test-results/button-copper-hover-${theme}-${contrast}.png`,
        });
      expect(await button.evaluate(appearance)).not.toEqual(before);
      expect(
        await button.evaluate((el) => getComputedStyle(el).boxShadow),
      ).not.toBe("none");
    }
  },
);

test("vector logo has editable text and no embedded raster image", async () => {
  expect(await page.locator(".brand-name").textContent()).toBe("CONCRETDESIGN");
  expect(await page.locator(".brand-tagline").textContent()).toBe(
    "REVESTIMENTOS DECORATIVOS",
  );
  expect(await page.locator(".brand-symbol").getAttribute("src")).toBe(
    "/images/brand/header-symbol-official.svg",
  );
  await page.setViewportSize({ width: 1180, height: 204 });
  await page.goto(`${baseUrl}/images/concretdesign-logo-preview.svg`);
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() =>
      document.fonts.check("37px ConcretReferenceName"),
    ),
  ).toBe(true);
  expect(await page.locator("text").count()).toBe(2);
  expect(await page.locator("image").count()).toBe(0);
  expect(await page.locator("text").first().textContent()).toBe(
    "CONCRETDESIGN",
  );
  await page.screenshot({ path: "test-results/logo-preview.png" });
});

test.each(["dark", "light"])(
  "smoked header overlays the hero image in %s theme",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    for (const width of [375, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      const header = await page.locator(".header").boundingBox();
      const hero = await page.locator(".hero").boundingBox();
      const image = await page.locator(".hero-image").boundingBox();
      const content = await page.locator(".hero-content").boundingBox();
      expect(header.y).toBe(0);
      expect(hero.y).toBe(0);
      expect(image.y).toBe(0);
      expect(content.y).toBeGreaterThanOrEqual(header.height);
      const smoke = await page.locator(".header").evaluate((el) => ({
        background: getComputedStyle(el).backgroundColor,
        blur: getComputedStyle(el).backdropFilter,
      }));
      expect(smoke.background).toBe("rgba(24, 23, 22, 0.68)");
      expect(smoke.blur).toContain("blur(8px)");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await page.evaluate(() => window.scrollTo(0, 500));
      expect((await page.locator(".header").boundingBox()).y).toBe(0);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/smoked-header-${theme}.png` });
    await page.goto(`${baseUrl}/portfolio`);
    expect(await page.locator(".header--overlay").count()).toBe(0);
    const header = await page.locator(".header").boundingBox();
    expect((await page.locator("main").boundingBox()).y).toBeGreaterThanOrEqual(
      header.y + header.height,
    );
  },
);

test("carousel loops and its captions open the searchable, filtered gallery", async () => {
  const carousel = page.locator(".project-carousel");
  await carousel.scrollIntoViewIfNeeded();
  await carousel.screenshot({ path: "test-results/project-carousel-dark.png" });
  expect(
    await carousel.evaluate((el) =>
      Math.round(el.getBoundingClientRect().width),
    ),
  ).toBe(await page.evaluate(() => document.body.clientWidth));
  await page
    .getByRole("button", { name: "Projeto anterior", exact: true })
    .click();
  expect(
    await page.locator(".carousel-slide--active img").getAttribute("src"),
  ).toBe("/images/works/pegamento-bio-02.webp");
  await page
    .getByRole("button", { name: "Próximo projeto", exact: true })
    .click();
  expect(
    await page.locator(".carousel-slide--active img").getAttribute("src"),
  ).toBe("/images/works/marmoris-11.webp");
  const caption = page.locator(".carousel-slide--active .carousel-caption");
  await caption.click();
  const gallery = page.locator(".gallery-page");
  await gallery.waitFor();
  expect(await gallery.isVisible()).toBe(true);
  expect(await gallery.locator(".gallery-card").count()).toBe(7);
  await gallery.getByRole("radio", { name: /Marmorino/ }).check();
  expect(await gallery.locator(".gallery-card").count()).toBe(1);
  await gallery.getByRole("searchbox").fill("Colorificio");
  expect(await gallery.locator(".gallery-card").count()).toBe(1);
  await gallery.getByRole("searchbox").fill("nonexistent");
  expect(await gallery.locator(".gallery-empty").isVisible()).toBe(true);
  await gallery
    .getByRole("button", { name: "Limpar filtros", exact: true })
    .last()
    .click();
  expect(await gallery.locator(".gallery-card").count()).toBe(7);
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    audit.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await page.screenshot({ path: "test-results/project-gallery-dark.png" });
  expect(page.url()).toContain("/portfolio?project=marmoris");
  expect(await page.getByRole("dialog").count()).toBe(0);
});

test("carousel gallery adapts to mobile and the light theme", async () => {
  await page.getByRole("switch").click();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator(".carousel-slide--active .carousel-caption").click();
  const gallery = page.locator(".gallery-page");
  await gallery.locator(".gallery-mobile-finish select").selectOption("micro");
  expect(await gallery.locator(".gallery-card").count()).toBe(2);
  await gallery.locator(".gallery-category select").selectOption("home");
  expect(await gallery.locator(".gallery-card").count()).toBe(2);
  expect(
    await gallery.evaluate((el) => el.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await page.screenshot({ path: "test-results/project-gallery-mobile.png" });
  await gallery
    .getByRole("link", { name: "Voltar à página inicial", exact: true })
    .click();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("carousel zooms and auto-advances only while visible, and can be paused", async () => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.locator(".project-carousel").scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".project-carousel"))
        .getPropertyValue("--zoom-play-state")
        .trim() === "running",
  );
  const first = await page
    .locator(".carousel-slide--active img")
    .getAttribute("src");
  await page.waitForFunction(
    () =>
      Number(
        getComputedStyle(document.querySelector(".carousel-slide--active img"))
          .transform.split(",")[0]
          .replace("matrix(", ""),
      ) > 1.002,
  );
  await page.waitForFunction(
    (src) =>
      document
        .querySelector(".carousel-slide--active img")
        ?.getAttribute("src") !== src,
    first,
    { timeout: 10000 },
  );
  await page
    .getByRole("button", { name: "Pausar apresentação", exact: true })
    .click();
  expect(
    await page
      .locator(".project-carousel")
      .evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--zoom-play-state").trim(),
      ),
  ).toBe("paused");
  await page
    .getByRole("button", { name: "Retomar apresentação", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".project-carousel"))
        .getPropertyValue("--zoom-play-state")
        .trim() === "running",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page
      .locator(".carousel-slide--active img")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
});

test("animated carousel completes the seamless wrap without locking the controls", async () => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.locator(".project-carousel").scrollIntoViewIfNeeded();
  const next = page.getByRole("button", {
    name: "Próximo projeto",
    exact: true,
  });
  for (let index = 0; index < 7; index++) {
    await next.click();
    await page.waitForFunction(
      () => !document.querySelector(".carousel-arrow--next").disabled,
    );
  }
  expect(
    await page.locator(".carousel-slide--active img").getAttribute("src"),
  ).toBe("/images/works/marmoris-11.webp");
  await next.click();
  await page.waitForFunction(
    () => !document.querySelector(".carousel-arrow--next").disabled,
  );
  expect(
    await page.locator(".carousel-slide--active img").getAttribute("src"),
  ).toBe("/images/works/travertino-09.webp");
});

test.each(["dark", "light"])(
  "mainland map shows all 18 confirmed localities and filters regions in %s theme",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    const section = page.locator("#cobertura");
    await section.scrollIntoViewIfNeeded();
    expect(
      await section
        .getByRole("heading", { name: "Portugal Continental", exact: true })
        .isVisible(),
    ).toBe(true);
    expect(await section.locator(".map-district").count()).toBe(18);
    expect(await section.locator(".coverage-location-pin").count()).toBe(18);
    const names = [
      "Gerês",
      "Portalegre",
      "Grândola",
      "Melides",
      "Porto",
      "Vila Nova de Famalicão",
      "Aveiro",
      "Seia",
      "Santa Maria da Feira",
      "Vila Nova de Gaia",
      "Póvoa de Varzim",
      "Ponte de Lima",
      "Esposende",
      "Comporta",
      "Carvalhal",
      "Braga",
      "Guimarães",
      "Lisboa",
    ];
    expect(
      await section
        .locator(".coverage-location-list button span")
        .allTextContents(),
    ).toEqual(names);
    expect(
      (await section.locator(".mainland-map").boundingBox()).height,
    ).toBeGreaterThan(400);
    await section
      .locator(".coverage-region-options button")
      .filter({ hasText: "Alentejo" })
      .click();
    expect(await section.locator(".coverage-location-list li").count()).toBe(5);
    await section
      .locator(".coverage-location-list")
      .getByRole("button", { name: "Carvalhal", exact: true })
      .click();
    expect(await section.locator(".coverage-selection h3").textContent()).toBe(
      "Carvalhal",
    );
    expect(
      await section
        .locator(".coverage-location-pin--active")
        .getAttribute("data-location"),
    ).toBe("Carvalhal");
    expect(
      await section.locator(".map-district--selected title").textContent(),
    ).toBe("Setúbal");
    await section
      .locator(".coverage-region-options button")
      .filter({ hasText: "Centro" })
      .click();
    expect(
      await section
        .locator(".coverage-location-list button span")
        .allTextContents(),
    ).toEqual(["Aveiro", "Seia"]);
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 1000 });
      await section.scrollIntoViewIfNeeded();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      const audit = await new AxeBuilder({ page })
        .include("#cobertura")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        audit.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => n.target),
        })),
      ).toEqual([]);
      await section.screenshot({
        path: `test-results/portugal-mainland-${theme}-${width}.png`,
      });
    }
    await section.locator(".coverage-portfolio-link").click();
    expect(new URL(page.url()).pathname).toBe("/portfolio");
  },
);

test.each(["dark", "light"])(
  "floating WhatsApp links directly to Emilly in %s theme",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    const toggle = page.locator(".floating-whatsapp-toggle");
    expect(await toggle.getAttribute("href")).toBe(
      "https://wa.me/351963445555",
    );
    expect(await toggle.getAttribute("target")).toBe("_blank");
    expect(await toggle.getAttribute("rel")).toContain("noopener");
    expect(await toggle.getAttribute("aria-haspopup")).toBeNull();
    expect(
      await page.locator('a[href="https://wa.me/351963444880"]').count(),
    ).toBe(0);
    expect(
      await toggle.evaluate(
        (el) => getComputedStyle(el.parentElement).position,
      ),
    ).toBe("fixed");
    expect(
      await toggle.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(167, 103, 59)");
    await page.mouse.move(0, 0);
    await page.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector(".floating-whatsapp-toggle"),
          "::before",
        ).opacity === "1",
    );
    expect(await toggle.evaluate((el) => getComputedStyle(el).color)).toBe(
      "rgb(33, 25, 12)",
    );
    await toggle.hover();
    await page.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector(".floating-whatsapp-toggle"),
          "::before",
        ).opacity === "0",
    );
    expect(await toggle.evaluate((el) => getComputedStyle(el).color)).toBe(
      "rgb(255, 255, 255)",
    );
    await page.mouse.move(0, 0);
    await page.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector(".floating-whatsapp-toggle"),
          "::before",
        ).opacity === "1",
    );
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      audit.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
    await page.screenshot({
      path: `test-results/floating-whatsapp-${theme}.png`,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator(".footer").scrollIntoViewIfNeeded();
    const position = await toggle.boundingBox();
    expect(position.x + position.width).toBeLessThanOrEqual(375);
    expect(position.y + position.height).toBeLessThan(812);
    const privacy = page
      .locator(".footer")
      .getByRole("link", { name: "Privacidade", exact: true });
    expect(
      await privacy.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          document
            .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            ?.closest("a") === el
        );
      }),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  },
);

test.each(["dark", "light"])(
  "quote page is accessible and responsive in %s",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    await page.locator(".header-quote").click();
    await page.waitForURL("**/orcamento");
    expect(await page.locator("dialog").count()).toBe(0);
    expect(await page.locator(".quote-form").count()).toBe(1);
    expect(await page.locator(".quote-mini-track img").count()).toBe(7);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    await page.screenshot({
      path: `test-results/quote-page-${theme}.png`,
      fullPage: true,
    });
    await page.locator(".quote-next").click();
    expect(
      await page.locator(".quote-mini-controls span").textContent(),
    ).toContain("02");
    await page.setViewportSize({ width: 375, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/quote-page-mobile-${theme}.png`,
      fullPage: true,
    });
    await page.locator(".quote-page-back").click();
    await page.waitForURL(baseUrl + "/");
  },
);

test("quote carousel images navigate to the category catalogue", async () => {
  await page.goto(`${baseUrl}/orcamento`);
  await page.locator('.quote-mini-track a[tabindex="0"]').click();
  await page.waitForURL("**/portfolio?project=marmoris");
  expect(await page.locator(".gallery-sidebar").isVisible()).toBe(true);
  expect(
    await page.locator(".gallery-card--selected").getAttribute("href"),
  ).toBe("/projects/marmoris");
  await page.reload();
  expect(await page.locator(".gallery-card").count()).toBe(7);
});

test("catalogue provides a valid downloadable PDF", async () => {
  await page.goto(`${baseUrl}/portfolio`);
  const link = page.locator(".gallery-download a");
  const response = await page.request.get(
    new URL(await link.getAttribute("href"), baseUrl).href,
  );
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("catalogue returns home and project detail returns to the catalogue", async () => {
  await page.goto(`${baseUrl}/portfolio`);
  const back = page
    .locator(".gallery-header")
    .getByRole("link", { name: "Voltar à página inicial", exact: true });
  expect(await back.getAttribute("href")).toBe("/");
  await back.click();
  await page.waitForURL(baseUrl + "/");
  await page.goto(`${baseUrl}/projects/marmoris`);
  expect(
    await page
      .getByRole("link", { name: "Voltar ao portefólio", exact: true })
      .getAttribute("href"),
  ).toBe("/portfolio");
});

test("real work albums preserve photographs and never simulate a before/after", async () => {
  const albums = JSON.parse(
    readFileSync(join(__dirname, "../src/data/work-albums.json"), "utf8"),
  );
  expect(albums.reduce((sum, album) => sum + album.photos.length, 0)).toBe(62);
  for (const album of albums) {
    await page.goto(`${baseUrl}/projects/${album.id}`);
    expect(await page.locator(".work-photo-grid img").count()).toBe(
      album.photos.length,
    );
    expect(await page.getByRole("slider").count()).toBe(0);
    expect(await page.locator(".project-meta").textContent()).not.toMatch(
      /Lisboa|Porto|Cascais|Algarve/,
    );
    for (const name of album.photos) {
      const buffer = readFileSync(
        join(__dirname, `../public/images/${name}.webp`),
      );
      expect(buffer.toString("ascii", 8, 12)).toBe("WEBP");
    }
    const link = page.locator(".work-photo-grid a").first();
    expect(await link.getAttribute("href")).toBe(
      `/images/${album.photos[0]}.webp`,
    );
    await page.locator(".work-photo-grid img").first().scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector(".work-photo-grid img").naturalWidth > 0,
    );
    expect(
      await page
        .locator(".work-photo-grid img")
        .first()
        .evaluate((img) =>
          Math.abs(
            img.width / img.height - img.naturalWidth / img.naturalHeight,
          ),
        ),
    ).toBeLessThan(0.02);
  }
});

test.each(["dark", "light"])(
  "official supplier logos and names are visible in %s",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    const section = page.locator("#fornecedores");
    await section.scrollIntoViewIfNeeded();
    expect(await section.locator("li").count()).toBe(5);
    for (const name of [
      "Gordillos Cal de Morón",
      "Colorificio Veneziano",
      "Lissonia",
      "Ecomateria",
      "Diasen Ibérica",
    ]) {
      const link = section.getByRole("link", { name, exact: true });
      expect(await link.getAttribute("href")).toMatch(/^https:\/\//);
      await link.locator("img").evaluate((img) => img.decode());
      expect(
        await link.locator("img").evaluate((img) => img.naturalWidth > 0),
      ).toBe(true);
    }
    expect(await section.locator(".suppliers-demo-note").count()).toBe(0);
    await section.screenshot({ path: `test-results/suppliers-${theme}.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await section.screenshot({
      path: `test-results/suppliers-mobile-${theme}.png`,
    });
  },
);

test.each(["dark", "light"])(
  "all supplier marks share the copper hover in %s",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    const links = page.locator(".suppliers-list a");
    for (let i = 0; i < (await links.count()); i++) {
      const link = links.nth(i);
      await link.hover();
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll(
            ".suppliers-list a:hover .supplier-logo-circle",
          ),
        ].some(
          (el) => getComputedStyle(el).borderTopColor === "rgb(221, 169, 121)",
        ),
      );
      const style = await link
        .locator(".supplier-logo-circle")
        .evaluate((el) => ({
          border: getComputedStyle(el).borderTopColor,
          shadow: getComputedStyle(el).boxShadow,
        }));
      expect(style.border).toBe("rgb(221, 169, 121)");
      expect(style.shadow).not.toBe("none");
    }
    const lissonia = page.locator('a[href="https://www.lissonia.pt/"] img');
    expect(await lissonia.getAttribute("src")).toContain(
      "lissonia-display.svg",
    );
    await page
      .locator("#fornecedores")
      .screenshot({ path: `test-results/suppliers-improved-${theme}.png` });
  },
);

test.each(["dark", "light"])(
  "November client revisions and training work in %s",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    expect(await page.locator(".hero h1").textContent()).toBe(
      "O parceiro de acabamentos em que a sua obra pode confiar.",
    );
    expect(
      await page.locator(".hero-buttons .button").first().textContent(),
    ).toContain("Fale connosco");
    expect(
      await page.locator(".hero-buttons .button").first().getAttribute("href"),
    ).toBe("#contactos");
    expect(await page.locator("#processo h2").count()).toBe(0);
    expect(await page.locator("#processo li").count()).toBe(5);
    expect(await page.locator("#sobre").textContent()).toContain(
      "Trabalhamos ao lado de construtoras",
    );
    expect(await page.locator("#sobre").textContent()).not.toContain(
      "Já trabalhámos",
    );
    expect(
      await page.locator(".brochure-section .contact-portfolio").count(),
    ).toBe(1);
    expect(await page.locator("#contactos .contact-portfolio").count()).toBe(0);
    expect(await page.locator("#contactos > .training-section").count()).toBe(
      1,
    );
    expect(await page.locator("#contactos .training-course").count()).toBe(3);
    await page
      .getByRole("button", { name: "Escolher idioma", exact: true })
      .click();
    const flags = page.locator(".language-grid .language-flag");
    expect(await flags.count()).toBe(48);
    await flags.evaluateAll((images) =>
      Promise.all(images.map((img) => img.decode())),
    );
    expect(
      await flags.evaluateAll((images) =>
        images.every((img) => img.naturalWidth > 0),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await page
      .locator(".hero")
      .screenshot({ path: `test-results/nov25-hero-${theme}.png` });
    await page
      .locator("#sobre")
      .screenshot({ path: `test-results/nov25-about-${theme}.png` });
    await page
      .locator(".brochure-section")
      .screenshot({ path: `test-results/nov25-brochure-${theme}.png` });
    await page
      .locator("#contactos")
      .screenshot({ path: `test-results/nov25-contacts-${theme}.png` });
    await page.getByRole("link", { name: "Formações", exact: true }).click();
    await page.waitForURL("**/formacoes");
    expect(await page.locator(".training-page h1").textContent()).toBe(
      "Aprender. Experimentar. Aplicar.",
    );
    expect(await page.locator(".training-course").count()).toBe(3);
    expect(await page.locator(".training-subtitle").textContent()).toBe(
      "Da base ao acabamento.",
    );
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    await page.screenshot({
      path: `test-results/training-${theme}.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/training-mobile-${theme}.png`,
      fullPage: true,
    });
    await page.goto(baseUrl);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  },
);

test.each(["dark", "light"])(
  "training cards open individual accessible modals and restore focus in %s",
  async (theme) => {
    await page.goto(`${baseUrl}/formacoes`);
    if (theme === "light") await page.getByRole("switch").click();
    const cards = page.locator(".training-course");
    const titles = [
      "Primeiro contacto",
      "Técnicas de aplicação",
      "Formação para equipas",
    ];
    const distinctiveTopics = [
      "Distinguir microcimento",
      "movimentos da talocha",
      "amostras de referência",
    ];
    for (let index = 0; index < titles.length; index++) {
      await cards.nth(index).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", {
        name: titles[index],
        exact: true,
      });
      await dialog.waitFor();
      expect(await dialog.getAttribute("open")).not.toBeNull();
      expect(await dialog.textContent()).toContain(distinctiveTopics[index]);
      const emailLink = await dialog.locator("a").getAttribute("href");
      expect(emailLink).toMatch(/^mailto:geral@concretdesign\.pt\?/);
      const emailFields = new URLSearchParams(emailLink.split("?")[1]);
      expect(emailFields.get("subject")).toContain(titles[index]);
      expect(emailFields.get("body")).toContain(titles[index]);
      expect(emailFields.get("body")).toContain("condições de participação");
      expect(
        await page.locator(".training-selection a").getAttribute("href"),
      ).toBe(emailLink);
      expect(
        await page.locator("body").evaluate((el) => el.style.overflow),
      ).toBe("hidden");
      // Both forward and reverse keyboard navigation stay in the native modal.
      await page.keyboard.press("Shift+Tab");
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      expect(
        await cards.nth(index).evaluate((el) => el === document.activeElement),
      ).toBe(true);
      expect(
        await page.locator("body").evaluate((el) => el.style.overflow),
      ).toBe("");
      expect(await page.locator(".training-selection h2").textContent()).toBe(
        titles[index],
      );
      expect(await cards.nth(index).getAttribute("aria-pressed")).toBe("true");
    }
    await cards.first().click();
    await page.getByRole("dialog").waitFor();
    const bounds = await page.getByRole("dialog").boundingBox();
    // Clicking panel padding keeps the modal open; clicking the backdrop closes it.
    await page.mouse.click(bounds.x + 5, bounds.y + 5);
    expect(await page.getByRole("dialog").isVisible()).toBe(true);
    await page.mouse.click(10, 10);
    await page.locator(".training-dialog").waitFor({ state: "hidden" });
    await cards.nth(1).click();
    await page
      .getByRole("button", { name: "Fechar informações da formação" })
      .click();
    await page.locator(".training-dialog").waitFor({ state: "hidden" });
    expect(
      await cards.nth(1).evaluate((el) => el === document.activeElement),
    ).toBe(true);
  },
);

test("training accordions toggle by keyboard and show the selected course content", async () => {
  await page.goto(`${baseUrl}/formacoes`);
  const details = page.locator(".training-accordion details");
  expect(await details.nth(0).getAttribute("open")).not.toBeNull();
  await details.nth(0).locator("summary").click();
  expect(await details.nth(0).getAttribute("open")).toBeNull();
  expect(await details.nth(0).locator(".training-plus").isVisible()).toBe(true);
  await details.nth(1).locator("summary").focus();
  await page.keyboard.press("Enter");
  expect(await details.nth(1).getAttribute("open")).not.toBeNull();
  expect(await details.nth(1).locator(".training-minus").isVisible()).toBe(
    true,
  );
  expect(await details.nth(1).locator("p").isVisible()).toBe(true);
  await page.keyboard.press("Space");
  expect(await details.nth(1).getAttribute("open")).toBeNull();
  await page.locator(".training-course").nth(2).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".training-dialog").waitFor({ state: "hidden" });
  await details.nth(0).locator("summary").click();
  await details.nth(2).locator("summary").click();
  expect(await details.nth(0).textContent()).toContain(
    "critérios de acabamento",
  );
  expect(await details.nth(2).locator("p").textContent()).toContain(
    "objetivos, a experiência",
  );
  expect(await details.nth(0).getAttribute("open")).not.toBeNull();
  expect(await details.nth(2).getAttribute("open")).not.toBeNull();
});

test.each(["dark", "light"])(
  "training desktop and mobile layouts and modal pass accessibility checks in %s",
  async (theme) => {
    await page.goto(`${baseUrl}/formacoes`);
    if (theme === "light") await page.getByRole("switch").click();
    const runtimeErrors = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    for (const width of [1920, 768, 375, 320]) {
      await page.setViewportSize({
        width,
        height: width === 1920 ? 1080 : 812,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const boxes = await page
        .locator(".training-course")
        .evaluateAll((items) =>
          items.map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
      if (width >= 768) expect(boxes[0].y).toBe(boxes[2].y);
      else
        expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height);
      if (width === 1920 || width === 375) {
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(audit.violations).toEqual([]);
        await page.screenshot({
          path: `test-results/training-review-${theme}-${width}.png`,
          fullPage: true,
        });
      }
      await page.locator(".training-course").nth(1).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const bounds = await dialog.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      if (width === 1920 || width === 375) {
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(audit.violations).toEqual([]);
        await page.screenshot({
          path: `test-results/training-review-modal-${theme}-${width}.png`,
        });
      }
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    }
    await page
      .getByRole("button", { name: "Alto contraste", exact: true })
      .click();
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    expect(runtimeErrors).toEqual([]);
  },
  45000,
);

test("training content follows English and French without an English fallback", async () => {
  await page.goto(`${baseUrl}/formacoes`);
  await page
    .getByRole("button", { name: "Escolher idioma", exact: true })
    .click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === "en");
  expect(await page.locator(".training-section").getAttribute("lang")).toBe(
    "en",
  );
  expect(await page.locator(".training-section h1").textContent()).toBe(
    "Learn. Experiment. Apply.",
  );
  await page.locator(".training-course").nth(2).click();
  await page
    .getByRole("dialog", { name: "Training for teams", exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Choose language", exact: true })
    .click();
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === "fr");
  expect(await page.locator(".training-section").getAttribute("lang")).toBe(
    "fr",
  );
  const french = require("../src/i18n/fr.json");
  expect(await page.locator(".training-section h1").textContent()).toBe(
    french["training.ui.title"],
  );
  expect(await page.locator(".training-course").count()).toBe(3);
});

test("about logo follows the selected theme and persists after reload", async () => {
  const logo = page.locator(".about-official-logo img");
  expect(await logo.getAttribute("src")).toBe(
    "/images/brand/official-colour-light-text-matched.svg",
  );
  await page.getByRole("switch").click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".about-official-logo img")
        ?.getAttribute("src") === "/images/brand/official-colour-dark-text.png",
  );
  await page.reload();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".about-official-logo img")
        ?.getAttribute("src") === "/images/brand/official-colour-dark-text.png",
  );
  expect(
    await page
      .locator(".about-brand-panel")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgba(0, 0, 0, 0)");
  await page.getByRole("switch").click();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".about-official-logo img")
        ?.getAttribute("src") ===
      "/images/brand/official-colour-light-text-matched.svg",
  );
});

test("about logo keeps identical geometry when switching theme", async () => {
  await page.locator("#sobre").scrollIntoViewIfNeeded();
  const logo = page.locator(".about-official-logo img");
  await logo.evaluate((img) => img.decode());
  const bounds = () =>
    logo.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        x: r.x + scrollX,
        y: r.y + scrollY,
      };
    });
  const before = await bounds();
  expect(
    await logo.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
  ).toEqual([2406, 1576]);
  await page.getByRole("switch").click();
  await page.waitForFunction(() =>
    document
      .querySelector(".about-official-logo img")
      .getAttribute("src")
      .endsWith("official-colour-dark-text.png"),
  );
  await logo.evaluate((img) => img.decode());
  const after = await bounds();
  expect(after).toEqual(before);
  expect(
    await logo.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
  ).toEqual([2406, 1576]);
  await page.setViewportSize({ width: 375, height: 1000 });
  const mobileBefore = await bounds();
  await page.getByRole("switch").click();
  await page.waitForFunction(() =>
    document
      .querySelector(".about-official-logo img")
      .getAttribute("src")
      .endsWith("official-colour-light-text-matched.svg"),
  );
  await logo.evaluate((img) => img.decode());
  expect(await bounds()).toEqual(mobileBefore);
});

test.each(["dark", "light"])(
  "QR artwork has no background or personal caption in %s",
  async (theme) => {
    if (theme === "light") await page.getByRole("switch").click();
    const qr = page.locator(".contact-whatsapp-qr");
    expect(await qr.getAttribute("href")).toBe("https://wa.me/351963445555");
    expect(await qr.locator("span").count()).toBe(0);
    const source = await qr.locator("img").getAttribute("src");
    expect(source).toBe("/images/whatsapp-qr-transparent.svg");
    const svg = await (
      await page.request.get(new URL(source, baseUrl).href)
    ).text();
    expect(svg).not.toContain("<rect");
    expect(svg).not.toContain("<text");
    expect(svg).not.toContain("Emilly");
    await qr.scrollIntoViewIfNeeded();
    await qr.locator("img").evaluate((img) => img.decode());
    await page
      .locator(".brochure-section")
      .screenshot({ path: `test-results/transparent-qr-${theme}.png` });
  },
);

test("careers link is centred and opens the complete application form", async () => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const link = page.getByRole("link", {
    name: "TRABALHE CONNOSCO",
    exact: true,
  });
  expect(await link.getAttribute("href")).toBe("/trabalhe-connosco");
  await link.scrollIntoViewIfNeeded();
  expect(
    await link.evaluate((el) => {
      const link = el.getBoundingClientRect();
      const strip = el.parentElement.getBoundingClientRect();
      return Math.abs(link.x + link.width / 2 - strip.x - strip.width / 2);
    }),
  ).toBeLessThan(1);
  await link.click();
  await page.waitForURL("**/trabalhe-connosco");
  expect(await page.locator("h1").textContent()).toBe("Trabalhe connosco.");
  for (const id of ["name", "nif", "email", "phone", "birthDate", "location"]) {
    expect(
      await page.locator(`#career-${id}`).getAttribute("required"),
    ).not.toBeNull();
  }
  expect(
    await page.locator("#career-qualifications").getAttribute("required"),
  ).toBeNull();
  expect(await page.locator(".careers-skills input").count()).toBe(7);
});

test("careers validation, review and editing preserve data and prepare a correctly addressed email", async () => {
  await page.goto(`${baseUrl}/trabalhe-connosco`);
  const requests = [];
  page.on("request", (request) => {
    if (request.method() === "POST") requests.push(request.url());
  });
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  expect(await page.getByRole("alert").isVisible()).toBe(true);
  expect(
    await page
      .locator(".careers-errors")
      .evaluate((el) => el === document.activeElement),
  ).toBe(true);
  expect(await page.locator("#career-nif").getAttribute("aria-invalid")).toBe(
    "true",
  );
  await page.locator("#career-name").fill("Candidatura de Teste");
  await page.locator("#career-nif").fill("123456789");
  await page.locator("#career-email").fill("candidatura@example.test");
  await page.locator("#career-phone").fill("+351 900 000 000");
  await page.locator("#career-birthDate").fill("1992-06-15");
  await page.locator("#career-location").fill("Lisboa");
  await page.locator("#career-role").selectOption("applicator");
  await page.locator("#career-experience").selectOption("3to5");
  await page.locator('input[name="skills"][value="micro"]').check();
  await page.locator('input[name="skills"][value="preparation"]').check();
  await page
    .locator("#career-qualifications")
    .fill(
      "Experiência em preparação de suportes e microcimento. Formação em segurança.",
    );
  await page.locator("#career-portfolio").fill("javascript:alert(1)");
  await page.locator("#career-consent").check();
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  expect(await page.locator("#career-error-portfolio").textContent()).toContain(
    "https://",
  );
  await page
    .locator("#career-portfolio")
    .fill("https://example.test/portfolio");
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  await page.locator(".careers-review").waitFor();
  expect(await page.locator(".careers-review").textContent()).toContain(
    "Candidatura de Teste",
  );
  expect(await page.locator(".careers-review").textContent()).toContain(
    "Microcimento",
  );
  const href = await page
    .getByRole("link", { name: "Preparar email de candidatura" })
    .getAttribute("href");
  expect(href).toMatch(/^mailto:geral@concretdesign\.pt\?/);
  const email = new URLSearchParams(href.split("?")[1]);
  expect(email.get("subject")).toContain("Candidatura de Teste");
  expect(email.get("body")).toContain("123456789");
  expect(email.get("body")).toContain("candidatura@example.test");
  expect(email.get("body")).toContain("Formação em segurança");
  expect(email.get("body")).toContain("Microcimento");
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  expect(await page.locator("#career-name").inputValue()).toBe(
    "Candidatura de Teste",
  );
  expect(await page.locator("#career-qualifications").inputValue()).toContain(
    "microcimento",
  );
  expect(
    await page.locator('input[name="skills"][value="micro"]').isChecked(),
  ).toBe(true);
  expect(await page.evaluate(() => new URL(location.href).search)).toBe("");
  expect(requests).toEqual([]);
  expect(
    await page.evaluate(() =>
      Object.values(localStorage).some(
        (value) =>
          value.includes("123456789") ||
          value.includes("candidatura@example.test"),
      ),
    ),
  ).toBe(false);
});

test("careers accepts optional professional fields left empty and rejects future birth dates", async () => {
  await page.goto(`${baseUrl}/trabalhe-connosco`);
  for (const [name, value] of Object.entries({
    name: "Teste Candidatura",
    nif: "123456789",
    email: "teste@example.test",
    phone: "900000000",
    birthDate: "2099-01-01",
    location: "Porto",
  }))
    await page.locator(`#career-${name}`).fill(value);
  await page.locator("#career-role").selectOption("assistant");
  await page.locator("#career-consent").check();
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  expect(await page.locator("#career-error-birthDate").isVisible()).toBe(true);
  await page.locator("#career-birthDate").fill("1995-08-20");
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  await page.locator(".careers-review").waitFor();
  expect(await page.locator(".careers-review").textContent()).toContain(
    "Não indicado",
  );
});

test.each(["dark", "light"])(
  "careers layouts, form and review remain accessible in %s",
  async (theme) => {
    await page.goto(`${baseUrl}/trabalhe-connosco`);
    if (theme === "light") await page.getByRole("switch").click();
    for (const width of [1920, 768, 375, 320]) {
      await page.setViewportSize({
        width,
        height: width === 1920 ? 1080 : 812,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 1920 || width === 375) {
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(audit.violations).toEqual([]);
        await page.screenshot({
          path: `test-results/careers-${theme}-${width}.png`,
          fullPage: true,
        });
      }
    }
    await page
      .getByRole("button", { name: "Alto contraste", exact: true })
      .click();
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
  },
  45000,
);

test("all 48 locales translate careers fields, options, validation and training modals", async () => {
  const languages = require("../src/i18n/languages.json");
  const runtimeErrors = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  await page.setViewportSize({ width: 375, height: 812 });
  for (const { code } of languages) {
    const catalog = require(`../src/i18n/${code}.json`);
    await page.evaluate(
      (locale) => localStorage.setItem("concret.locale", locale),
      code,
    );
    await page.goto(`${baseUrl}/trabalhe-connosco`);
    await page.waitForFunction(
      (locale) => document.documentElement.lang === locale,
      code,
    );
    await page.locator(".careers-form").waitFor();
    await page.waitForFunction(
      (title) =>
        document.querySelector(".careers-heading h1")?.textContent === title,
      catalog["careers.title"],
    );
    expect(await page.locator("h1").textContent()).toBe(
      catalog["careers.title"],
    );
    expect(
      await page.locator('label[for="career-name"] > span').textContent(),
    ).toContain(catalog["careers.field.name"]);
    expect(
      await page
        .locator('#career-role option[value="applicator"]')
        .textContent(),
    ).toBe(catalog["careers.role.applicator"]);
    await page.locator(".careers-submit").click();
    expect(await page.locator("#career-error-nif").textContent()).toBe(
      catalog["careers.error.nif"],
    );
    expect(
      await page.locator("#career-qualifications").getAttribute("placeholder"),
    ).toBe(catalog["careers.qualificationsHint"]);
    expect(await page.locator("#careers-cv-label").textContent()).toContain(
      catalog["careers.field.cv"],
    );
    expect(await page.locator("#careers-cv-hint").textContent()).toBe(
      catalog["careers.cvHint"],
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.locator(".consent-preferences").click();
    const cookiePopup = page.locator(".cookie-notice");
    expect(await cookiePopup.locator("h2").textContent()).toBe(
      catalog["consent.title"],
    );
    await cookiePopup.getByRole("checkbox").check();
    await cookiePopup.getByRole("button").last().click();
    expect(await page.locator("#newsletter-email-error").textContent()).toBe(
      catalog["consent.emailError"],
    );
    await cookiePopup.getByRole("checkbox").uncheck();
    await cookiePopup.getByRole("button").last().click();
    await cookiePopup.waitFor({ state: "hidden" });
    await page.goto(`${baseUrl}/formacoes`);
    await page.waitForFunction(
      (locale) => document.documentElement.lang === locale,
      code,
    );
    await page.waitForFunction(
      (title) =>
        document.querySelector(".training-section h1")?.textContent === title,
      catalog["training.ui.title"],
    );
    expect(await page.locator(".training-section h1").textContent()).toBe(
      catalog["training.ui.title"],
    );
    expect(await page.locator(".training-section").getAttribute("lang")).toBe(
      code,
    );
    await page.locator(".training-course").first().click();
    await page.getByRole("dialog").waitFor();
    expect(await page.locator("dialog h2").textContent()).toBe(
      catalog["training.course.fundamentals.title"],
    );
    const href = await page
      .locator("dialog .training-cta")
      .getAttribute("href");
    expect(decodeURIComponent(href)).toContain(
      catalog["training.course.fundamentals.title"],
    );
    expect(href).not.toContain("%7Bcourse%7D");
    await page.keyboard.press("Escape");
    await page.locator(".training-dialog").waitFor({ state: "hidden" });
  }
  expect(runtimeErrors).toEqual([]);
}, 120000);

test("careers CV validation, removal and email draft contain the actual attachment", async () => {
  await page.goto(`${baseUrl}/trabalhe-connosco`);
  const file = page.locator("#career-cv");
  await file.setInputFiles({
    name: "cv.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("test"),
  });
  expect(await page.locator("#career-error-cv").textContent()).toContain("PDF");
  await file.setInputFiles({
    name: "cv.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 1),
  });
  expect(await page.locator("#career-error-cv").textContent()).toContain(
    "5 MB",
  );
  const bytes = Buffer.from(
    "%PDF-1.4\nCV ficticio para teste automatizado.\n%%EOF",
  );
  await file.setInputFiles({
    name: "cv-teste.pdf",
    mimeType: "application/pdf",
    buffer: bytes,
  });
  expect(await page.locator(".careers-file-selection").textContent()).toContain(
    "cv-teste.pdf",
  );
  await page.getByRole("button", { name: "Remover CV", exact: true }).click();
  expect(await page.locator(".careers-file-selection").textContent()).toContain(
    "Nenhum CV anexado",
  );
  await file.setInputFiles({
    name: "cv-teste.pdf",
    mimeType: "application/pdf",
    buffer: bytes,
  });
  for (const [name, value] of Object.entries({
    name: "Candidatura de Teste",
    nif: "123456789",
    email: "teste@example.test",
    phone: "900000000",
    birthDate: "1995-08-20",
    location: "Porto",
  }))
    await page.locator(`#career-${name}`).fill(value);
  await page.locator("#career-role").selectOption("assistant");
  await page.locator("#career-consent").check();
  await page
    .getByRole("button", { name: "Rever candidatura", exact: true })
    .click();
  await page.locator(".careers-review").waitFor();
  expect(await page.locator(".careers-review dl").textContent()).toContain(
    "cv-teste.pdf",
  );
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  const downloadEvent = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Descarregar email com CV", exact: true })
    .click();
  const download = await downloadEvent;
  const path = join(directory, "candidatura.eml");
  await download.saveAs(path);
  const draft = readFileSync(path, "utf8");
  expect(draft).toContain("X-Unsent: 1");
  expect(draft).toContain("To: geral@concretdesign.pt");
  expect(draft).toContain(
    'Content-Disposition: attachment; filename="cv-teste.pdf"',
  );
  expect(draft).toContain(bytes.toString("base64"));
  const body = draft.match(
    /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n\r\n--/,
  )[1];
  expect(
    Buffer.from(body.replace(/\s/g, ""), "base64").toString("utf8"),
  ).toContain("Candidatura de Teste");
  await page.getByRole("button", { name: "Editar dados", exact: true }).click();
  expect(await page.locator(".careers-file-selection").textContent()).toContain(
    "cv-teste.pdf",
  );
});

test("language flags are circular in the header and all 48 language options", async () => {
  expect(
    await page
      .locator(".language-toggle .language-flag")
      .evaluate((el) => getComputedStyle(el).borderRadius),
  ).toBe("50%");
  await page
    .getByRole("button", { name: "Escolher idioma", exact: true })
    .click();
  const flags = await page
    .locator(".language-grid .language-flag")
    .evaluateAll((items) =>
      items.map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          radius: getComputedStyle(el).borderRadius,
          square: rect.width === rect.height,
        };
      }),
    );
  expect(flags).toHaveLength(48);
  expect(flags.every((flag) => flag.radius === "50%" && flag.square)).toBe(
    true,
  );
});

test("cookie consent essential-only choice is independent of newsletter and prevents preference storage", async () => {
  const dialog = page.getByRole("dialog", {
    name: "Cookies e preferências",
    exact: true,
  });
  await dialog.waitFor();
  expect(await dialog.getByRole("checkbox").isChecked()).toBe(false);
  expect(
    await page.evaluate(() => localStorage.getItem("concret.theme")),
  ).toBeNull();
  let requests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/newsletter")) requests++;
  });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await dialog
    .getByRole("button", { name: "Apenas essenciais", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("concret.consent")).preferences,
    ),
  ).toBe(false);
  await page.getByRole("switch").click();
  expect(
    await page.evaluate(() => localStorage.getItem("concret.theme")),
  ).toBeNull();
  await page.reload();
  expect(await page.locator(".cookie-notice").count()).toBe(0);
  expect(requests).toBe(0);
});

test("cookie consent preference acceptance persists and can be reopened", async () => {
  await page
    .getByRole("button", { name: "Aceitar preferências", exact: true })
    .click();
  await page.getByRole("switch").click();
  expect(await page.evaluate(() => localStorage.getItem("concret.theme"))).toBe(
    "light",
  );
  await page.reload();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
  expect(await page.locator(".cookie-notice").count()).toBe(0);
  await page.getByRole("button", { name: "Cookies", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Cookies e preferências",
    exact: true,
  });
  await dialog.waitFor();
  expect(await dialog.getByRole("checkbox").isChecked()).toBe(false);
  await page.setViewportSize({ width: 320, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await page.screenshot({
    path: "test-results/cookie-notice-light-mobile.png",
  });
});

test("cookie consent newsletter requires explicit opt-in and records a subscription independently", async () => {
  const dialog = page.getByRole("dialog", {
    name: "Cookies e preferências",
    exact: true,
  });
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Apenas essenciais", exact: true })
    .click();
  expect(await page.locator("#newsletter-email-error").isVisible()).toBe(true);
  await page.locator("#newsletter-email").fill("newsletter@example.test");
  const responseEvent = page.waitForResponse((response) =>
    response.url().endsWith("/api/newsletter"),
  );
  await dialog
    .getByRole("button", { name: "Apenas essenciais", exact: true })
    .click();
  expect((await responseEvent).status()).toBe(201);
  await page.waitForFunction(() =>
    document
      .querySelector(".cookie-status")
      ?.textContent.includes("Pedido de subscrição registado."),
  );
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("concret.consent")).preferences,
    ),
  ).toBe(false);
  expect(
    await page.evaluate(() =>
      Object.values(localStorage).some((value) =>
        value.includes("newsletter@example.test"),
      ),
    ),
  ).toBe(false);
  await dialog
    .getByRole("button", { name: "Continuar no site", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
});

test("cookie consent newsletter failure allows continuing without subscribing", async () => {
  await page.route("**/api/newsletter", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"unavailable"}',
    }),
  );
  const dialog = page.getByRole("dialog", {
    name: "Cookies e preferências",
    exact: true,
  });
  await dialog.getByRole("checkbox").check();
  await page.locator("#newsletter-email").fill("newsletter@example.test");
  await dialog
    .getByRole("button", { name: "Aceitar preferências", exact: true })
    .click();
  await page.waitForFunction(() =>
    document
      .querySelector(".cookie-status")
      ?.textContent.includes("não foi possível"),
  );
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("concret.consent")).preferences,
    ),
  ).toBe(true);
  await dialog.getByRole("checkbox").uncheck();
  await dialog
    .getByRole("button", { name: "Aceitar preferências", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
});
