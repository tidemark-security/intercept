import { expect, test, type BrowserContext, type Locator, type Page, type Route, type WebSocketRoute } from "@playwright/test";
import type { RecommendationStatus } from "../src/types/generated/models/RecommendationStatus";

const now = "2026-01-01T00:00:00.000Z";

const adminUser = {
  id: "admin-user-id",
  username: "admin",
  email: "admin@example.com",
  full_name: "Admin User",
  role: "ADMIN",
  status: "ACTIVE",
  created_at: now,
  updated_at: now,
};

const emptyPage = {
  items: [],
  total: 0,
  page: 1,
  size: 50,
  pages: 0,
};

const sampleAlert = {
  id: 1,
  human_id: "ALT-0000001",
  title: "Production smoke alert",
  description: "Synthetic alert for production route smoke tests.",
  status: "NEW",
  priority: "LOW",
  source: "smoke",
  assignee: null,
  case_id: null,
  tags: [],
  timeline_items: {},
  created_at: now,
  updated_at: now,
};

const secondAlert = { ...sampleAlert, id: 2, human_id: "ALT-0000002", title: "Second smoke alert" };

const sampleCase = {
  id: 1,
  human_id: "CAS-0000001",
  title: "Production smoke case",
  description: "Synthetic case for production route smoke tests.",
  status: "NEW",
  priority: "LOW",
  assignee: null,
  tags: [],
  alerts: [],
  timeline_items: {},
  created_at: now,
  updated_at: now,
};

const sampleTask = {
  id: 1,
  human_id: "TSK-0000001",
  title: "Production smoke task",
  description: "Synthetic task for production route smoke tests.",
  status: "TODO",
  priority: "LOW",
  assignee: null,
  due_date: null,
  case_id: null,
  alert_id: null,
  tags: [],
  timeline_items: {},
  created_at: now,
  updated_at: now,
};

const routePaths = [
  "/",
  "/alerts",
  "/alerts/ALT-0000001",
  "/cases",
  "/cases/CAS-0000001",
  "/case-runbooks",
  "/tasks",
  "/tasks/TSK-0000001",
  "/reports",
  "/reports/ai-triage/details",
  "/search",
  "/admin",
  "/admin/users",
  "/admin/audit",
  "/admin/link-templates",
  "/admin/shared-filters",
  "/admin/settings",
  "/admin/queue",
  "/ai-chat",
  "/profile",
  "/change-password",
] as const;

const fatalConsolePatterns = [
  /cannot access .* before initialization/i,
  /chunkloaderror/i,
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /does not provide an export/i,
  /minified react error/i,
  /unexpected token/i,
];

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

function metricsResponse() {
  return {
    summary: {},
    time_series: [],
    by_hour: [],
    by_source: [],
    by_priority: [],
    by_status: [],
    by_analyst: [],
    rejection_breakdown: [],
    confidence_distribution: [],
    weekly_trend: [],
    total: 0,
    items: [],
  };
}

function apiResponse(pathname: string): unknown {
  if (pathname === "/api/v1/auth/session") {
    return {
      user: adminUser,
      session: {
        id: "smoke-session",
        user_id: adminUser.id,
        created_at: now,
        expires_at: "2026-01-02T00:00:00.000Z",
      },
      mustChangePassword: false,
    };
  }

  if (pathname === "/api/v1/auth/oidc/config") {
    return { enabled: false, providerName: "SSO" };
  }

  if (pathname === "/api/v1/auth/passkeys") return [];
  if (pathname === "/api/v1/api-keys") return [];
  if (pathname === "/api/v1/saved-filters" || pathname === "/api/v1/personal-themes") return [];
  if (pathname === "/api/v1/features") return {};
  if (pathname === "/api/v1/settings/attachment-limits") {
    return {
      max_upload_size_mb: 50,
      max_image_preview_size_mb: 5,
      max_text_preview_size_mb: 1,
    };
  }

  if (pathname === "/api/v1/dashboard/stats") {
    return {
      unacknowledged_alerts: 0,
      open_cases: 0,
      open_tasks: 0,
    };
  }
  if (
    pathname === "/api/v1/dashboard/recent" ||
    pathname === "/api/v1/dashboard/priority-items"
  ) {
    return { items: [] };
  }

  if (pathname === "/api/v1/alerts") return { ...emptyPage, items: [sampleAlert, secondAlert], total: 2, pages: 1 };
  if (pathname === "/api/v1/alerts/1") return sampleAlert;
  if (pathname === "/api/v1/alerts/2") return secondAlert;
  if (pathname === "/api/v1/cases") return emptyPage;
  if (/^\/api\/v1\/cases\/\d+$/.test(pathname)) return sampleCase;
  if (pathname === "/api/v1/case-runbooks") return emptyPage;
  if (pathname === "/api/v1/tasks") return emptyPage;
  if (/^\/api\/v1\/tasks\/\d+$/.test(pathname)) return sampleTask;

  if (pathname === "/api/v1/admin/auth/users/summary") return [adminUser];
  if (pathname === "/api/v1/admin/auth/users") return [adminUser];
  if (/^\/api\/v1\/admin\/auth\/users\/[^/]+\/passkeys$/.test(pathname)) {
    return [];
  }

  if (pathname === "/api/v1/admin/audit") return emptyPage;
  if (pathname === "/api/v1/admin/audit/event-types") return [];
  if (pathname === "/api/v1/admin/settings") return [];
  if (pathname === "/api/v1/admin/enrichments/maxmind/databases") return [];
  if (pathname === "/api/v1/admin/enrichments/providers") {
    return [
      {
        provider_id: "entra_id",
        display_name: "Microsoft Entra ID",
        settings_prefix: "enrichment.entra_id",
        enabled: false,
        supports_bulk_sync: true,
        item_types: ["internal_actor"],
        cache_entry_count: 0,
        alias_count: 0,
        last_activity_at: null,
      },
      {
        provider_id: "google_workspace",
        display_name: "Google Workspace",
        settings_prefix: "enrichment.google_workspace",
        enabled: false,
        supports_bulk_sync: true,
        item_types: ["internal_actor"],
        cache_entry_count: 0,
        alias_count: 0,
        last_activity_at: null,
      },
      {
        provider_id: "ldap",
        display_name: "LDAP",
        settings_prefix: "enrichment.ldap",
        enabled: false,
        supports_bulk_sync: true,
        item_types: ["internal_actor"],
        cache_entry_count: 0,
        alias_count: 0,
        last_activity_at: null,
      },
    ];
  }
  if (pathname === "/api/v1/admin/queue/jobs") return emptyPage;
  if (pathname === "/api/v1/admin/queue/stats") return [];
  if (pathname === "/api/v1/admin/queue/entrypoints") return [];

  if (pathname === "/api/v1/link-templates") return [];
  if (pathname === "/api/v1/personal-link-templates") return [];
  if (pathname === "/api/v1/link-templates/resolve") return [];
  if (pathname === "/api/v1/search") {
    return { results: [], total: 0, limit: 25, offset: 0 };
  }

  if (pathname === "/api/v1/langflow/sessions") return [];
  if (pathname === "/api/v1/langflow/test-connection") {
    return { success: true, message: "Mocked by production smoke test", checks: [] };
  }

  if (pathname === "/api/v1/mcp/oauth/clients") return [];

  if (pathname.startsWith("/api/v1/metrics")) return metricsResponse();

  return {};
}

async function installProductionApiMocks(target: Page | BrowserContext, mockWebSocket = true) {
  await target.addInitScript((enabled) => {
    if (!enabled) return;
    class SmokeWebSocket {
      static readonly CONNECTING = 0;
      static readonly OPEN = 1;
      static readonly CLOSING = 2;
      static readonly CLOSED = 3;

      readonly CONNECTING = 0;
      readonly OPEN = 1;
      readonly CLOSING = 2;
      readonly CLOSED = 3;
      readonly readyState = SmokeWebSocket.CLOSED;

      onopen: ((event: Event) => void) | null = null;
      onmessage: ((event: MessageEvent) => void) | null = null;
      onclose: ((event: CloseEvent) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;

      addEventListener() {}
      removeEventListener() {}
      send() {}
      close() {}
    }

    window.WebSocket = SmokeWebSocket as unknown as typeof WebSocket;
  }, mockWebSocket);

  await target.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    await route.fulfill(jsonResponse(apiResponse(url.pathname)));
  });
}

test("production bundle loads all major lazy routes", async ({ page }) => {
  const failures: string[] = [];

  await installProductionApiMocks(page);

  page.on("pageerror", (error) => {
    failures.push(`pageerror: ${error.stack || error.message}`);
  });

  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (fatalConsolePatterns.some((pattern) => pattern.test(text))) {
      failures.push(`console: ${text}`);
    }
  });

  page.on("response", (response) => {
    const url = response.url();
    const resourceType = response.request().resourceType();
    if (
      url.includes("/assets/") &&
      (resourceType === "script" || resourceType === "stylesheet") &&
      response.status() >= 400
    ) {
      failures.push(`asset ${response.status()}: ${url}`);
    }
  });

  page.on("requestfailed", (request) => {
    const url = request.url();
    const resourceType = request.resourceType();
    const errorText = request.failure()?.errorText || "";
    if (errorText.includes("ERR_ABORTED")) return;
    if (
      url.includes("/assets/") &&
      (resourceType === "script" || resourceType === "stylesheet")
    ) {
      failures.push(`asset request failed: ${url} ${errorText}`.trim());
    }
  });

  for (const routePath of routePaths) {
    await test.step(routePath, async () => {
      const response = await page.goto(routePath, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `${routePath} document response`).toBeLessThan(400);

      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});

      const loadFailures = failures.splice(0);
      expect(loadFailures, `${routePath} production runtime errors`).toEqual([]);

      await expect
        .poll(
          async () => (await page.locator("#root").innerText()).trim(),
          {
            message: `${routePath} rendered non-empty root`,
            timeout: 10_000,
          }
        )
        .not.toBe("");

      const rootText = await page.locator("#root").innerText();
      expect(rootText, `${routePath} should not be stuck on auth loading`).not.toBe("Checking your session…");

      const routeFailures = failures.splice(0);
      expect(routeFailures, `${routePath} production runtime errors`).toEqual([]);
    });
  }
});

test("sidebar links support new tabs and normal navigation", async ({ page, context }) => {
  await installProductionApiMocks(context);
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/alerts");

  const logo = page.getByRole("link", { name: "Tidemark home" });
  const home = page.getByRole("link", { name: "Home", exact: true });
  const search = page.getByRole("link", { name: "Search", exact: true });
  await expect(home).toHaveAttribute("href", "/");
  await expect(logo).toHaveAttribute("href", "/");
  await expect(search).toHaveAttribute("href", "/search");

  const [homeTab] = await Promise.all([
    context.waitForEvent("page"),
    logo.click({ button: "middle" }),
  ]);
  await expect(homeTab).toHaveURL(/\/$/);
  await homeTab.close();
  const [searchTab] = await Promise.all([
    context.waitForEvent("page"),
    search.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(searchTab).toHaveURL((url) => url.pathname === "/search");
  await searchTab.close();
  await expect(page).toHaveURL(/\/alerts$/);

  await search.press("Enter");
  await expect(page).toHaveURL((url) => url.pathname === "/search");
  await expect(search).toHaveAttribute("aria-current", "page");
  await logo.click();
  await expect(page).toHaveURL(/\/$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: "Alerts", exact: true })).toHaveAttribute("href", "/alerts");
  await page.getByRole("button", { name: "More navigation" }).click();
  for (const [label, href] of [["Search", "/search"], ["Admin", "/admin"], ["Profile", "/profile"], ["Logout", "/logout"]]) {
    const item = page.getByRole("menuitem", { name: label, exact: true });
    await expect(item).toHaveJSProperty("tagName", "A");
    await expect(item).toHaveAttribute("href", href);
  }
});

test("mobile navigation moves links from right to left into full-width menu rows", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.emulateMedia({ colorScheme: "dark" });
  const casePin = {
    id: "overflow-case-filter", name: "Pinned case filter", queue: "cases", scope: "organization",
    navigation_icon: "Shield", navigation_position: 0, filters: { status: ["NEW"] },
  };
  const lastPin = { ...casePin, id: "last-case-filter", name: "Second case filter", navigation_position: 1 };
  await page.route("**/api/v1/dashboard/sidebar-badge-counts", (route) => route.fulfill(jsonResponse({
    pinned_shared_filters: [casePin, lastPin].map((filter) => ({ filter, counts: { open: 2, unassigned: 1 } })),
  })));
  await page.setViewportSize({ width: 645, height: 844 });
  await page.goto("/alerts");
  const nav = page.getByRole("navigation");
  const trigger = nav.getByRole("button", { name: "More navigation" });
  const menu = page.getByRole("menu", { name: "More navigation" });
  const runbooks = { name: "Runbooks", exact: true };
  await expect(nav.getByRole("link", runbooks)).toBeVisible();

  await page.setViewportSize({ width: 455, height: 844 });
  await expect(nav.getByRole("link", runbooks)).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Context", exact: true })).toBeVisible();
  await trigger.click();
  await expect(menu.getByRole("menuitem", runbooks)).toHaveAttribute("href", "/case-runbooks");
  await expect(menu.getByRole("menuitem", { name: "Context", exact: true })).toHaveCount(0);
  const admin = menu.getByRole("menuitem", { name: "Admin", exact: true });
  const widths = await admin.evaluate((row) => {
    const content = row.closest('[role="menu"]')!;
    const { paddingLeft, paddingRight } = getComputedStyle(content);
    return [row.getBoundingClientRect().width, content.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)];
  });
  expect(widths[0]).toBeCloseTo(widths[1]);

  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 200, height: 720 });
  await expect(nav.getByRole("link", { name: "Alerts", exact: true })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Cases", exact: true })).toHaveCount(0);
  await trigger.click();
  const cases = menu.getByRole("group", { name: "Cases" });
  await expect(cases.getByRole("menuitem", { name: "Cases", exact: true })).toHaveAttribute("href", "/cases");
  await expect(cases.getByRole("menuitem", { name: casePin.name })).toHaveAttribute("href", /saved_filter=overflow-case-filter/);
  await expect(menu.getByRole("menuitem", { name: "Tasks", exact: true })).toHaveAttribute("href", "/tasks");

  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 645, height: 844 });
  await expect(nav.getByRole("link", runbooks)).toBeVisible();

  const parent = nav.getByRole("link", { name: "Cases", exact: true });
  const firstChild = nav.getByRole("link", { name: casePin.name, exact: true });
  const lastChild = nav.getByRole("link", { name: lastPin.name, exact: true });
  await expect(firstChild).toBeVisible();
  await expect(lastChild).toBeVisible();
  await expect(parent).toHaveCSS("border-width", "1px");
  const group = parent.locator("..");
  const background = await group.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(background).not.toBe("rgba(0, 0, 0, 0)");
  await expect(group.getByRole("link")).toHaveCount(3);

  const parentGuide = await parent.evaluate((node) => {
    const guide = getComputedStyle(node, "::before");
    return {
      color: guide.backgroundColor,
      bottom: parseFloat(guide.bottom) + parseFloat(getComputedStyle(node).borderBottomWidth),
      width: parseFloat(guide.width),
    };
  });
  expect(parentGuide.color).not.toBe(background);
  await expect(parent).toHaveCSS("border-color", parentGuide.color);
  await expect(parent).toHaveCSS("background-color", /^color\(srgb /);
  await expect(parent).not.toHaveCSS("background-color", background);
  await expect(parent).not.toHaveCSS("background-color", parentGuide.color);
  const parentBounds = (await parent.boundingBox())!;
  const firstBounds = (await firstChild.boundingBox())!;
  const lastBounds = (await lastChild.boundingBox())!;
  expect(parentBounds.x + parentBounds.width + parentGuide.width).toBeCloseTo(firstBounds.x);

  const firstGuide = await firstChild.evaluate((node) => {
    const guide = getComputedStyle(node, "::before");
    const branch = getComputedStyle(node, "::after");
    return {
      bottom: parseFloat(guide.bottom),
      width: parseFloat(guide.width),
      branchColor: branch.backgroundColor,
      branchBottom: parseFloat(branch.bottom),
      branchHeight: parseFloat(branch.height),
    };
  });
  expect(firstGuide.bottom).toBe(parentGuide.bottom);
  expect(firstGuide.branchColor).toBe(parentGuide.color);
  expect(firstGuide.branchBottom).toBe(firstGuide.bottom + 1);
  expect(firstBounds.x + firstGuide.width).toBeCloseTo(lastBounds.x);
  const lastGuideWidth = await lastChild.evaluate((node) => parseFloat(getComputedStyle(node, "::before").width));
  expect(lastGuideWidth).toBeCloseTo(lastBounds.width / 2 + 1);

  const parentIcon = (await parent.locator("svg").boundingBox())!;
  const childIcon = (await firstChild.locator("svg").boundingBox())!;
  expect(parentIcon.y + parentIcon.height / 2 - (childIcon.y + childIcon.height / 2)).toBeCloseTo(4);
  const branchTop = firstBounds.y + firstBounds.height - firstGuide.branchBottom - firstGuide.branchHeight;
  expect(branchTop).toBeGreaterThanOrEqual(childIcon.y + childIcon.height);
});

test("desktop navigation collapses the footer together before moving links from the bottom", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/alerts");
  const nav = page.getByRole("navigation");
  const trigger = nav.getByRole("button", { name: "More navigation" });
  const menu = page.getByRole("menu", { name: "More navigation" });
  const timezone = { name: /^Timezone/ };
  const admin = { name: "Admin", exact: true };
  const runbooks = { name: "Runbooks", exact: true };
  await expect(nav.getByRole("button", timezone)).toBeVisible();
  await expect(nav.getByRole("link", { name: "Profile", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Logout", exact: true })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 690 });
  await expect(trigger).toBeVisible();
  await expect(nav.getByRole("button", timezone)).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Profile", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Logout", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", admin)).toBeVisible();
  await trigger.click();
  await expect(menu.getByRole("menuitem", admin)).toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "Profile" })).toHaveAttribute("href", "/profile");
  await expect(menu.getByRole("menuitem", { name: "Logout" })).toHaveAttribute("href", "/logout");
  const settings = menu.getByRole("menuitem", timezone);
  await settings.press("ArrowRight");
  await page.getByRole("menuitemradio", { name: "UTC" }).click();
  await expect(settings).toHaveAccessibleName("Timezone (UTC)");
  await expect(page.getByRole("menuitemradio", { name: "UTC" })).toBeChecked();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 1280, height: 640 });
  await expect(nav.getByRole("link", admin)).toHaveCount(0);
  await expect(nav.getByRole("link", runbooks)).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(nav.getByRole("link", runbooks)).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Context", exact: true })).toBeVisible();
  await trigger.click();
  await expect(menu.getByRole("menuitem", runbooks)).toHaveAttribute("href", "/case-runbooks");
  await expect(menu.getByRole("menuitem", admin)).toHaveAttribute("href", "/admin");

  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(nav.getByRole("link", admin)).toBeVisible();
  await expect(nav.getByRole("button", timezone)).toHaveAccessibleName("Timezone (UTC)");
  await expect(trigger).toHaveCount(0);
});

function pageModuleRequest(name: string) {
  // These smoke tests also run against the local Vite development server.
  return new RegExp(`/((src/pages/${name}\\.tsx)|(assets/${name}-[\\w-]+\\.js))(?:\\?.*)?$`);
}

for (const width of [1440, 390]) {
  test(`navigation stays mounted during a cold route load at ${width}px`, async ({ page }) => {
    await installProductionApiMocks(page);
    await page.setViewportSize({ width, height: 900 });

    let releaseReports!: () => void;
    const reportsGate = new Promise<void>((resolve) => { releaseReports = resolve; });
    let reportsRequested = false;
    const reportsModule = pageModuleRequest("Reports");
    await page.route(reportsModule, async (route) => {
      reportsRequested = true;
      await reportsGate;
      await route.continue();
    });

    try {
      await page.goto("/alerts");
      const reports = page.getByRole("link", { name: "Reports", exact: true });
      const home = page.getByRole("link", { name: "Home", exact: true });
      const reportsContent = page.getByText("SOC operational metrics and performance analysis");
      await expect(page.getByText(sampleAlert.title)).toBeVisible();
      const originalHome = await home.elementHandle();
      expect(reportsRequested).toBe(false);

      await reports.focus();
      await expect.poll(() => reportsRequested, { message: "Focus should preload Reports before navigating" }).toBe(true);
      await expect(page).toHaveURL(/\/alerts$/);

      await reports.press("Enter");
      await expect(page).toHaveURL(/\/reports$/);
      // React may keep the previous page visible while the Reports import is held.
      await expect(reportsContent).toHaveCount(0);
      await expect(home).toBeVisible();
      await expect(reports).toBeFocused();
      expect(await home.evaluate((node, original) => node === original, originalHome)).toBe(true);

      releaseReports();
      await expect(reportsContent).toBeVisible();
      await expect(reports).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("status", { name: "Loading page" })).toHaveCount(0);
      expect(await home.evaluate((node, original) => node === original, originalHome)).toBe(true);
      await originalHome.dispose();
    } finally {
      releaseReports();
    }
  });
}

test("idle preloading warms queue code without making queue API requests", async ({ page }) => {
  await installProductionApiMocks(page);
  const listCode = ["Alerts", "CaseList", "TaskList"].map(pageModuleRequest);
  const preloaded = new Set<RegExp>();
  const queueCalls: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/api\/v1\/(alerts|cases|tasks)$/.test(path)) queueCalls.push(path);
  });
  page.on("response", (response) => {
    if (!response.ok()) return;
    for (const match of listCode) {
      if (match.test(response.url())) preloaded.add(match);
    }
  });

  await page.goto("/reports");
  await expect.poll(() => preloaded.size).toBe(listCode.length);
  await expect(page).toHaveURL((url) => url.pathname === "/reports");
  expect(queueCalls).toEqual([]);
});

test("admin route access stays gated inside the signed-in shell", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.route("**/api/v1/auth/session", (route) => route.fulfill(jsonResponse({
    ...apiResponse("/api/v1/auth/session") as Record<string, unknown>,
    user: { ...adminUser, role: "ANALYST" },
  })));
  const adminModule = pageModuleRequest("AdminUsers");
  const requestedAdminModules: string[] = [];
  page.on("request", (request) => {
    if (adminModule.test(request.url())) requestedAdminModules.push(request.url());
  });

  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Access Denied" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
  expect(requestedAdminModules).toEqual([]);
});

for (const width of [1920, 1024, 390]) {
  test(`AI triage state changes preserve alert layout at ${width}px`, async ({ page }) => {
    await installProductionApiMocks(page);
    await page.route("**/api/v1/features", (route) => route.fulfill(jsonResponse({ ai_triage_enabled: true })));

    let status: RecommendationStatus | null = null;
    const failure = width === 390
      ? "Retries exhausted: All connection attempts failed. ".repeat(18).trim()
      : "Retries exhausted";
    const contextEntry = { id: 17, body: "Previously supplied context", author: "admin", criteria: [] };
    const recommendation = {
      id: 1,
      alert_id: 1,
      created_at: now,
      created_by: "tidemark_ai",
      disposition: "NEEDS_INVESTIGATION",
      confidence: 0.8,
      request_escalate_to_case: true,
      suggested_status: "ESCALATED",
      suggested_priority: "MEDIUM",
      suggested_assignee: "analyst",
      suggested_tags_add: ["network", "endpoint"],
      suggested_tags_remove: ["unverified"],
      reasoning_bullets: [
        "The evidence is incomplete.",
        ...Array.from({ length: 14 }, (_, index) => `Evidence detail ${index + 1}`),
      ],
      recommended_actions: [{ title: "Pull DNS telemetry" }],
      applied_context_entries: [contextEntry],
      context_snapshot_verified: true,
      error_message: failure,
      rejection_reason: "The alert needs a different disposition.",
    };
    await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, (route) => route.fulfill(jsonResponse({
      ...sampleAlert,
      triage_context_changed: true,
      triage_recommendation: status ? { ...recommendation, status } : null,
    })));
    await page.route("**/api/v1/alerts/1/triage-recommendation/enqueue", (route) => {
      status = "QUEUED";
      return route.fulfill(jsonResponse({ ...recommendation, status }));
    });
    await page.route("**/api/v1/alerts/1/triage-recommendation/accept", (route) => {
      status = "ACCEPTED";
      return route.fulfill(jsonResponse({ recommendation: { ...recommendation, status } }));
    });

    const preferredLayout = width === 1920 ? "compact" : "expanded";
    await page.addInitScript((layout) => {
      localStorage.setItem("intercept.alert-detail.triage-recommendation.expansion", layout);
    }, preferredLayout === "compact" ? "collapsed" : "expanded");
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`/alerts/${sampleAlert.human_id}`);
    const timeline = page.getByLabel("alert timeline content");
    const card = timeline.locator("section[data-layout]");
    const description = timeline.getByRole("region", { name: "Description", exact: true });
    const header = card.locator("header");
    const start = header.getByRole("button", { name: "Start", exact: true });
    const retry = header.getByRole("button", { name: "Retry", exact: true });
    let compactMeasurement: { height: number; descriptionOffset: number } | undefined;
    let availableBox: { height: number; backgroundColor: string; borderColor: string; font: string } | undefined;

    await expect(start).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const setLayout = async (layout: "compact" | "expanded") => {
      if (await card.getAttribute("data-layout") !== layout) {
        await card.getByRole("button", { name: layout === "compact"
          ? "Collapse triage recommendation" : "Expand triage recommendation" }).click();
      }
      await expect(card).toHaveAttribute("data-layout", layout);
    };
    const verifyStatusAction = async (button: Locator) => {
      const offsets = await button.evaluate((element) => {
        const header = element.closest("header")!;
        const title = header.querySelector("h2")!.getBoundingClientRect();
        const action = element.getBoundingClientRect();
        return {
          right: header.getBoundingClientRect().right - action.right,
          center: (title.top + title.height / 2) - (action.top + action.height / 2),
        };
      });
      expect(offsets.right).toBeCloseTo(0, 0);
      expect(offsets.center).toBeCloseTo(0, 0);
    };
    const verifyRobotMotion = async (state: "available" | "in-progress" | "failed") => {
      const illustration = card.locator(`[data-robot-state="${state}"]`);
      const robot = illustration.locator("svg.lucide-bot");
      await expect(illustration).toHaveClass(state === "failed" ? /\btext-error-(400|800)\b/ : /\btext-brand-(primary|1000)\b/);
      if (state === "failed" && width === 390) await robot.scrollIntoViewIfNeeded();
      await expect(robot).toBeInViewport({ ratio: 1 });
      await expect(illustration.locator("svg:not(.lucide-bot)")).toHaveCount(state === "in-progress" ? 6 : 0);
      const hasRunningAnimation = () => illustration.evaluate((element) =>
        element.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"));
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(hasRunningAnimation).toBe(false);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect.poll(() => illustration.evaluate((element) =>
        element.getAnimations({ subtree: true }).some((animation) =>
          animation.playState === "running" && animation.effect?.getTiming().iterations === Infinity))).toBe(true);
    };
    const verifySize = async (title: string) => {
      const hasResult = title === "AI Triage Recommendation";
      await expect(card.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(card).toHaveAttribute("data-layout", hasResult ? preferredLayout : "compact");
      await expect(card).toHaveCSS("border-top-style", "solid");
      if (!hasResult) {
        await expect(card.getByRole("button", { name: /^(Expand|Collapse) triage recommendation$/ })).toHaveCount(0);
      }
      const layouts = hasResult ? ["compact", "expanded"] as const : ["compact"] as const;
      for (const layout of layouts) {
        if (hasResult) {
          await setLayout(layout);
          await expect(card).toHaveCSS("min-block-size", /^(auto|0px)$/);
        }
        const longFailure = title === "AI Triage Failed" && width === 390;
        if (layout === "compact") {
          const bounds = (await card.boundingBox())!;
          const descriptionBounds = (await description.boundingBox())!;
          const measurement = { height: bounds.height, descriptionOffset: descriptionBounds.y - bounds.y };
          if (compactMeasurement) {
            const growth = measurement.height - compactMeasurement.height;
            if (longFailure) expect(growth).toBeGreaterThan(0);
            else if (!hasResult) expect(growth, `${title} (${layout}) should fit the shared minimum height`).toBeCloseTo(0, 0);
            expect(measurement.descriptionOffset - compactMeasurement.descriptionOffset).toBeCloseTo(growth, 0);
          } else {
            compactMeasurement = measurement;
          }
        }
        expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
        const body = card.getByRole("group", { name: layout === "expanded" ? "Triage details" : "Triage summary", exact: true });
        await expect(body).toHaveCSS("overflow-y", "visible");
        if (!hasResult) {
          const banner = body.locator(":scope > div");
          await expect(banner).toHaveCSS("border-top-width", "1px");
          await expect(banner.locator("p")).toHaveCount(2);
          const geometry = await banner.evaluate((element: HTMLElement) => {
            const [illustration, message] = element.children;
            const { backgroundColor, borderTopColor } = getComputedStyle(element);
            return {
              height: element.offsetHeight,
              backgroundColor,
              borderColor: borderTopColor,
              font: getComputedStyle(message.firstElementChild!).font,
              illustrationRight: illustration.getBoundingClientRect().right,
              messageLeft: message.getBoundingClientRect().left,
            };
          });
          const { illustrationRight, messageLeft, height, ...appearance } = geometry;
          expect(illustrationRight).toBeLessThan(messageLeft);
          if (!availableBox) {
            availableBox = { height, ...appearance };
          } else {
            const { height: availableHeight, ...availableAppearance } = availableBox;
            expect(appearance).toEqual(availableAppearance);
            if (longFailure) expect(height).toBeGreaterThan(availableHeight);
            else expect(height).toBe(availableHeight);
          }
        }
      }
      if (hasResult) await setLayout(preferredLayout);
    };

    await verifySize("AI Triage Available");
    await verifyStatusAction(start);
    await verifyRobotMotion("available");
    await expect(start.locator("svg.lucide-sparkles")).toBeVisible();
    await start.click();
    await verifySize("AI Triage In Progress");
    const progress = card.getByRole("status");
    await expect(progress.locator("p")).toHaveText([
      "Triage request submitted.",
      "Results appear here automatically.",
    ]);
    await verifyRobotMotion("in-progress");
    status = "FAILED";
    await verifySize("AI Triage Failed");
    await verifyRobotMotion("failed");
    const diagnosticHint = card.getByText(/look up the alert ID in the triage worker logs/);
    const failureMessage = card.getByText(failure, { exact: true });
    await expect(failureMessage).toHaveCSS("overflow-y", "visible");
    await expect(failureMessage.locator("..")).toHaveCSS("overflow-y", "visible");
    await expect(failureMessage).toBeInViewport();
    if (width === 390) await diagnosticHint.scrollIntoViewIfNeeded();
    await expect(diagnosticHint).toBeInViewport({ ratio: 1 });
    await verifyStatusAction(retry);
    await expect(retry).toBeEnabled();
    await retry.click();
    await expect(card.getByRole("heading", { name: "AI Triage In Progress" })).toBeVisible();
    status = "PENDING";
    await verifySize("AI Triage Recommendation");
    await setLayout("expanded");
    const action = card.getByText("Investigate alert", { exact: true });
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect(action.locator("..").locator("..")).toHaveCSS("padding-bottom", "2px");
    const detailRows = card.getByRole("group", { name: "Triage details", exact: true })
      .locator(":scope > div").filter({ has: page.getByRole("button", { name: /^Context at Triage/ }) });
    await expect(detailRows).toHaveCSS("margin-top", "4px");
    await expect(detailRows).toHaveCSS("margin-bottom", "4px");
    for (const title of ["Context at Triage", "Reasoning", "Recommended Changes", "Recommended Tasks"]) {
      const accordion = card.getByRole("button", { name: new RegExp(`^${title}`) });
      const label = accordion.getByText(title, { exact: true });
      await expect(label.locator("..")).toHaveCSS("padding-top", "12px");
      await expect(label.locator("..")).toHaveCSS("padding-bottom", "12px");
      const titlePosition = async () => {
        const cardBounds = (await card.boundingBox())!;
        const labelBounds = (await label.boundingBox())!;
        return { x: labelBounds.x - cardBounds.x, y: labelBounds.y - cardBounds.y };
      };
      await expect(accordion).toHaveAttribute("aria-expanded", "false");
      await expect(accordion).toBeInViewport({ ratio: 1 });
      const closedPosition = await titlePosition();
      await accordion.click();
      await expect(accordion).toHaveAttribute("aria-expanded", "true");
      const openPosition = await titlePosition();
      expect(openPosition.x).toBeCloseTo(closedPosition.x, 0);
      expect(openPosition.y).toBeCloseTo(closedPosition.y, 0);
      await accordion.click();
    }
    await setLayout(preferredLayout);
    await card.getByRole("button", { name: "Accept Recommendation" }).click();
    await expect(card.getByText("Accepted", { exact: true })).toBeVisible();
    await verifySize("AI Triage Recommendation");

    await setLayout("expanded");
    const heightBeforeOpeningReasoning = (await card.boundingBox())!.height;
    await card.getByRole("button", { name: /^Reasoning/ }).click();
    await expect(card.getByText("Evidence detail 14", { exact: true })).toBeVisible();
    expect((await card.boundingBox())!.height).toBeGreaterThan(heightBeforeOpeningReasoning);
    await expect(card.getByRole("group", { name: "Triage details", exact: true })).toHaveCSS("overflow-y", "visible");

    await setLayout(preferredLayout);
    for (const [reviewedStatus, label] of [["REJECTED", "Rejected"], ["SUPERSEDED", "Superseded"]] as const) {
      status = reviewedStatus;
      await page.reload();
      await expect(card.getByText(label, { exact: true })).toBeVisible();
      await verifySize("AI Triage Recommendation");
    }
  });
}

for (const width of [1520, 390]) {
  test(`compact triage banner stays in place across review states at ${width}px`, async ({ page }) => {
    await installProductionApiMocks(page);
    await page.route("**/api/v1/features", (route) => route.fulfill(jsonResponse({ ai_triage_enabled: true })));
    const acceptedAlert = { ...sampleAlert, id: 3, human_id: "ALT-0000003", title: "Accepted smoke alert" };
    const fixtures = [
      { alert: sampleAlert, status: "PENDING", contextCount: 1 },
      { alert: acceptedAlert, status: "ACCEPTED", contextCount: 2, footer: "Acceptance details" },
      { alert: secondAlert, status: "REJECTED", contextCount: 2, footer: "Rejection details" },
    ] as const;
    for (const { alert, status, contextCount } of fixtures) {
      await page.route(new RegExp(`/api/v1/alerts/${alert.id}(?:\\?|$)`), (route) => route.fulfill(jsonResponse({
        ...alert,
        triage_recommendation: {
          id: alert.id,
          alert_id: alert.id,
          created_at: now,
          created_by: "tidemark_ai",
          status,
          disposition: "BENIGN",
          confidence: 0.78,
          reasoning_bullets: ["This alert records expected test activity."],
          suggested_priority: "INFO",
          suggested_tags_add: ["test"],
          context_snapshot_verified: true,
          applied_context_entries: Array.from({ length: contextCount }, (_, index) => ({
            id: index + 1,
            body: "Test context",
          })),
          ...(status !== "PENDING" && { reviewed_by: "analyst@example.test", reviewed_at: now }),
          ...(status === "REJECTED" && { rejection_category: "OTHER", rejection_reason: "Test only" }),
        },
      })));
    }

    await page.setViewportSize({ width, height: 1253 });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: width === 390 ? "light" : "dark" });
    const card = page.getByRole("region", { name: "AI Triage Recommendation" });
    const banner = card.getByRole("group", { name: "Recommendation preview" }).locator("..");
    const measure = () => banner.evaluate((element) => {
      const card = element.closest("section")!;
      const bounds = card.getBoundingClientRect();
      const action = element.firstElementChild!;
      const { borderTopColor, backgroundColor } = getComputedStyle(element);
      return {
        geometry: {
          headerHeight: card.querySelector("header")!.getBoundingClientRect().height,
          bannerOffset: element.getBoundingClientRect().y - bounds.y,
          cardHeight: bounds.height,
          footerHeight: element.parentElement!.nextElementSibling!.getBoundingClientRect().height,
        },
        borderTopColor,
        backgroundColor,
        actionColor: getComputedStyle(action).color,
        iconColor: getComputedStyle(action.querySelector("svg")!).color,
      };
    });

    await page.goto(`/alerts/${sampleAlert.human_id}`);
    await expect(card.getByRole("button", { name: "Accept Recommendation" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const pending = await measure();

    const reviewedColors = [];
    for (const { alert, footer, status } of [fixtures[1], fixtures[2]]) {
      await page.goto(`/alerts/${alert.human_id}`);
      const reviewDetails = card.getByRole("group", { name: footer });
      await expect(reviewDetails).toBeVisible();
      await expect(reviewDetails.locator("..")).toHaveCSS("padding-top", "2px");
      await expect(card.getByRole("button", { name: "Accept Recommendation" })).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const { geometry, ...colors } = await measure();
      expect(geometry).toEqual(pending.geometry);
      expect(colors.borderTopColor).not.toBe(pending.borderTopColor);
      expect(colors.backgroundColor).not.toBe(pending.backgroundColor);
      expect(colors.actionColor).not.toBe(pending.actionColor);
      expect(colors.iconColor).not.toBe(pending.iconColor);
      expect(colors.iconColor).toBe(colors.actionColor);
      reviewedColors.push(colors);

      const statusLabel = status === "ACCEPTED" ? "Accepted" : "Rejected";
      const glyph = status === "ACCEPTED" ? "check" : "x";
      const statusLabelElement = card.locator("header").getByText(statusLabel, { exact: true });
      const statusIcon = statusLabelElement.locator("..").locator(`svg.lucide-${glyph}`);
      const measureChip = () => statusLabelElement.evaluate((label) => {
        const badge = label.parentElement!;
        const icon = badge.querySelector("svg")!;
        const text = document.createRange();
        text.selectNodeContents(label);
        return {
          width: badge.getBoundingClientRect().width,
          iconGap: text.getBoundingClientRect().left - icon.getBoundingClientRect().right,
        };
      });
      await expect(statusIcon).toBeVisible();
      const compactChip = await measureChip();
      await card.getByRole("button", { name: "Expand triage recommendation" }).click();
      await expect(statusIcon).toBeVisible();
      await expect(reviewDetails.locator("..")).toHaveCSS("padding-top", "2px");
      const expandedChip = await measureChip();
      expect(expandedChip.width).toBeCloseTo(compactChip.width, 0);
      expect(expandedChip.iconGap).toBeCloseTo(compactChip.iconGap, 0);
      await card.getByRole("button", { name: "Collapse triage recommendation" }).click();
    }
    expect(reviewedColors[0]).toEqual(reviewedColors[1]);
  });
}

const assigneeFilterRoutes = [
  { resource: "alerts", sample: sampleAlert, prefix: "ALT" },
  { resource: "cases", sample: sampleCase, prefix: "CAS" },
  { resource: "tasks", sample: sampleTask, prefix: "TSK" },
] as const;

for (const { resource, sample, prefix } of assigneeFilterRoutes) {
  test(`${resource} returns the selected assignees in either order and updates when they are removed`, async ({ page }) => {
    await installProductionApiMocks(page);
    const analystA = { userId: "analyst-a-id", username: "analyst-a" };
    const analystB = { userId: "analyst-b-id", username: "analyst-b" };
    const rows = [
      { ...sample, title: "Unassigned item", assignee: null },
      { ...sample, title: "Analyst A item", assignee: analystA.username, id: 2, human_id: `${prefix}-0000002` },
      { ...sample, title: "Analyst B item", assignee: analystB.username, id: 3, human_id: `${prefix}-0000003` },
    ];
    await page.route("**/api/v1/admin/auth/users/summary**", (route) => route.fulfill(jsonResponse([analystA, analystB])));
    await page.route(new RegExp(`/api/v1/${resource}(?:\\?|$)`), (route) => {
      const assignees = new URL(route.request().url()).searchParams.getAll("assignee");
      const items = assignees.length === 0 ? rows : rows.filter(({ assignee }) => assignees.includes(assignee ?? "__unassigned__"));
      return route.fulfill(jsonResponse({ ...emptyPage, items, total: items.length, pages: 1 }));
    });

    await page.setViewportSize({ width: 1640, height: 900 });
    await page.goto(`/${resource}`);
    const filtersButton = page.getByRole("button", { name: /^Filters/ });
    const filterPanel = page.getByRole("dialog", { name: "Queue filters" });
    const trigger = page.getByRole("button", { name: /^Assignee/ });
    const entityLinks = page.locator(`a[href^="/${resource}/${prefix}-"]`);
    const choose = async (name: string) => {
      const option = page.getByRole("menuitem", { name, exact: true });
      if (!await option.isVisible()) {
        if (!await filterPanel.isVisible()) await filtersButton.click();
        await trigger.click();
      }
      await option.click();
    };
    const expectItems = async (...titles: string[]) => {
      await expect(entityLinks).toHaveCount(titles.length);
      for (const title of titles) await expect(entityLinks.filter({ hasText: title })).toBeVisible();
    };
    await expectItems("Unassigned item", "Analyst A item", "Analyst B item");
    await choose("Unassigned");
    await choose("analyst-a");
    await expect(trigger).toContainText("2 assignees");
    await expectItems("Unassigned item", "Analyst A item");

    await choose("analyst-a");
    await expectItems("Unassigned item");
    await choose("Clear selection");
    await choose("analyst-a");
    await choose("Unassigned");
    await expectItems("Unassigned item", "Analyst A item");

    await choose("analyst-a");
    await expectItems("Unassigned item");
    await choose("Clear selection");
    await choose("analyst-b");
    await choose("analyst-a");
    await expectItems("Analyst A item", "Analyst B item");
    await choose("analyst-b");
    await expectItems("Analyst A item");

    const filters = new URLSearchParams({
      status: sample.status,
      start_date: "2026-01-01T00:00:00Z",
      end_date: "2026-01-02T00:00:00Z",
      include_tags: "incident",
      exclude_tags: "internal",
    });
    const request = page.waitForRequest((req) => {
      const url = new URL(req.url());
      return url.pathname === `/api/v1/${resource}` && url.searchParams.has("start_date");
    });
    await page.goto(`/${resource}?${filters}&assignee=__unassigned__,${analystA.username}`);
    const actual = new URL((await request).url()).searchParams;
    expect(actual.getAll("assignee").sort()).toEqual(["__unassigned__", analystA.username].sort());
    for (const [key, value] of filters) expect(actual.get(key)).toBe(value);

    await expect(filtersButton).toHaveAccessibleName("Filters, 6 active");
    await page.getByRole("button", { name: "Remove assignee Unassigned", exact: true }).click();
    await expect(filtersButton).toHaveAccessibleName("Filters, 5 active");
    await expect(page).toHaveURL((url) => url.searchParams.get("assignee") === analystA.username);
    await expect(page).toHaveURL((url) => url.searchParams.get("include_tags") === "incident");
  });
}

for (const { resource } of assigneeFilterRoutes) {
  test(resource + " applies priority filters to both queue requests and search", async ({ page }) => {
    await installProductionApiMocks(page);
    await page.route("**/api/v1/search/queue?*", (route) =>
      route.fulfill(jsonResponse({ results: [], total: 0, query: "priority marker" })),
    );
    await page.goto("/" + resource);
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const filterPanel = page.getByRole("dialog", { name: "Queue filters" });
    const trigger = filterPanel.getByRole("button", { name: /^Priority/ });
    await trigger.click();
    const high = page.getByRole("menuitemcheckbox", { name: "High", exact: true });
    const critical = page.getByRole("menuitemcheckbox", { name: "Critical", exact: true });
    await expect(high.locator("svg.lucide-chevron-up")).toBeVisible();
    await high.click();
    await expect(high).toBeChecked();

    const listRequest = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/v1/" + resource && url.searchParams.getAll("priority").length === 2;
    });
    await critical.click();
    await expect(critical).toBeChecked();
    expect(new URL((await listRequest).url()).searchParams.getAll("priority").sort()).toEqual(["CRITICAL", "HIGH"]);
    await expect(page).toHaveURL((url) => url.searchParams.get("priority") === "HIGH,CRITICAL");

    await page.reload();
    await expect(page.getByRole("button", { name: "Remove High priority" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove Critical priority" })).toBeVisible();
    const searchRequest = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/v1/search/queue" && url.searchParams.get("q") === "priority marker";
    });
    const search = page.getByRole("textbox", { name: "Search this queue" });
    await search.fill("priority marker");
    await search.press("Enter");
    expect(new URL((await searchRequest).url()).searchParams.getAll("priority").sort()).toEqual(["CRITICAL", "HIGH"]);

    await page.getByRole("button", { name: "Remove High priority" }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("priority") === "CRITICAL");
    await page.getByRole("button", { name: "Remove Critical priority" }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has("priority") && url.searchParams.get("search") === "priority marker");
  });
}

test("typed rolling bounds survive queue navigation, saving, and reapplying", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.clock.install();
  const savedFilters: Array<{ id: string }> = [];
  await page.route(/\/api\/v1\/saved-filters(?:\?|$)/, (route) => {
    if (route.request().method() === "POST") {
      const filter = { id: "rolling-queue-filter", ...route.request().postDataJSON() };
      savedFilters.push(filter);
      return route.fulfill(jsonResponse(filter, 201));
    }
    return route.fulfill(jsonResponse(savedFilters));
  });
  await page.goto("/cases");
  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.click();
  const panel = page.getByRole("dialog", { name: "Queue filters" });
  await panel.getByRole("button", { name: "Time All time" }).click();
  await page.getByText("Custom Range", { exact: true }).click();
  const start = page.getByRole("textbox", { name: "Start date" });
  const end = page.getByRole("textbox", { name: "End date" });
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await start.fill("-365d");
  await end.fill("2026-11-26");
  await apply.click();
  await expect(page.getByRole("alert").filter({ hasText: "Start and end dates must both be fixed or both be rolling." })).toBeVisible();
  await expect(start).toHaveValue("-365d");
  await expect(end).toHaveValue("2026-11-26");
  await expect(page).toHaveURL((url) => !url.searchParams.has("start_date"));
  await end.fill("-3d");

  const hasDateBounds = (url: URL) => url.searchParams.has("start_date") && url.searchParams.has("end_date");
  const rollingURL = (url: URL) => url.searchParams.get("start_date") === "-365d" && url.searchParams.get("end_date") === "-3d";
  const isQueueRequest = (url: URL) => url.pathname === "/api/v1/cases" && hasDateBounds(url);
  const queueResponse = page.waitForResponse((response) => isQueueRequest(new URL(response.url())));
  await apply.click();
  await expect(page.getByRole("dialog", { name: "Time range" })).toBeHidden();
  expect(rollingURL(new URL((await queueResponse).url()))).toBe(true);
  await expect(page).toHaveURL(rollingURL);
  const label = "365 days ago – 3 days ago";
  await expect(panel.getByRole("button", { name: "Time " + label })).toBeVisible();

  const [refresh] = await Promise.all([
    page.waitForRequest((request) => isQueueRequest(new URL(request.url())), { timeout: 7_000 }),
    page.clock.fastForward(65_000),
  ]);
  expect(rollingURL(new URL(refresh.url()))).toBe(true);

  await panel.getByRole("button", { name: "Save current filter" }).click();
  const dialog = page.getByRole("dialog", { name: "Save current filter" });
  await dialog.getByRole("textbox", { name: "Filter name" }).fill("Rolling case filter");
  await dialog.getByRole("button", { name: "Save filter" }).click();
  await expect(dialog).toBeHidden();
  expect(savedFilters).toMatchObject([{ filters: { date_range: { start: "-365d", end: "-3d" } } }]);

  await page.reload();
  await expect(page).toHaveURL(rollingURL);
  const chip = page.getByRole("button", { name: "Remove time filter: " + label });
  await expect(chip).toBeVisible();
  await chip.click();
  await filters.click();
  await panel.getByRole("button", { name: "Apply Rolling case filter" }).click();
  await expect(page).toHaveURL(rollingURL);
  await expect(chip).toBeVisible();
});

test("the Time filter and chip show both years for a fixed date range", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.goto("/cases?start_date=2025-11-29T12:00:00Z&end_date=2026-11-29T12:00:00Z");
  const summary = "Nov 29, 2025 – Nov 29, 2026";
  const chip = page.getByRole("button", { name: "Remove time filter: " + summary });
  await expect(chip).toHaveText(summary);

  await page.getByRole("button", { name: /^Filters/ }).click();
  const panel = page.getByRole("dialog", { name: "Queue filters" });
  const time = panel.getByRole("button", { name: "Time " + summary });
  const rangeLabel = time.getByText(summary, { exact: true });
  const assigneeLabel = panel.getByRole("button", { name: "Assignee Any" }).getByText("Any");
  await expect(rangeLabel).toBeVisible();
  await expect(rangeLabel).toHaveCSS("text-align", "right");
  const rightEdge = async (label: typeof rangeLabel) => label.evaluate((element) => element.getBoundingClientRect().right);
  expect(await rightEdge(rangeLabel)).toBeCloseTo(await rightEdge(assigneeLabel), 1);
  await time.click();
  const timePicker = page.getByRole("dialog", { name: "Time range" });
  const preset = timePicker.getByRole("button", { name: "Last 7 days" });
  const contentWidth = await timePicker.evaluate(el => el.clientWidth);
  await expect.poll(() => preset.evaluate(el => el.offsetWidth)).toEqual(contentWidth);
  await preset.click({ position: { x: contentWidth - 8, y: 10 } });
  await expect(panel.getByRole("button", { name: "Time Last 7 days" })).toBeVisible();
  await expect(page).toHaveURL((url) => url.searchParams.get("timeframe") === "-7d");
});

test("queue filters float over the compact list with independent sorting and clear controls", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.route(/\/api\/v1\/tasks(?:\?|$)/, (route) =>
    route.fulfill(jsonResponse({ ...emptyPage, items: [sampleTask], total: 1, pages: 1 })),
  );
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-width", "320"));
  await page.setViewportSize({ width: 1372, height: 900 });
  await page.goto("/tasks");

  const filters = page.getByRole("button", { name: /^Filters/ });
  const panel = page.getByRole("dialog", { name: "Queue filters" });
  const sort = page.getByRole("button", { name: /^Sort/ });
  const card = page.getByRole("link", { name: /Production smoke task/ });
  await expect(card).toBeVisible();
  await expect(filters).toHaveAccessibleName("Filters");
  const originalY = (await card.boundingBox())!.y;

  await sort.click();
  await page.getByRole("menuitem", { name: "Oldest first", exact: true }).click();
  await expect(sort).toHaveAccessibleName("Sort Oldest first");
  await filters.press("Enter");
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(320);
  expect((await card.boundingBox())!.y).toBeCloseTo(originalY, 0);

  await panel.getByRole("button", { name: "Time All time" }).click();
  await page.getByText("Last 7 days", { exact: true }).click();
  await expect(panel.getByRole("button", { name: "Time Last 7 days" })).toBeVisible();

  await panel.getByRole("button", { name: "Tags No tags" }).click();
  const tagInput = page.getByPlaceholder("Add include tag");
  await tagInput.fill("incident");
  await tagInput.press("Enter");
  await expect(page).toHaveURL((url) => url.searchParams.get("include_tags") === "incident");
  await tagInput.press("Escape");
  await expect(panel).toBeVisible();

  await panel.getByRole("button", { name: "Done", exact: true }).click();
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAccessibleName("Filters, 2 active");
  await page.getByRole("button", { name: "Remove include tag incident", exact: true }).click();
  await expect(filters).toHaveAccessibleName("Filters, 1 active");
  await filters.click();
  await panel.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(filters).toHaveAccessibleName("Filters");
  await expect(sort).toHaveAccessibleName("Sort Oldest first");
  await expect(page).toHaveURL((url) => url.searchParams.get("sort_order") === "asc" && !url.searchParams.has("timeframe"));
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(filters).toBeFocused();

  for (const width of [360, 800, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await filters.click();
    await expect(panel).toBeVisible();
    const bounds = (await panel.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await panel.getByRole("button", { name: "Done", exact: true }).click();
  }
});

const wideSplitRoutes = [
  { name: "Alerts", path: "/alerts/ALT-0000001", entity: "alert", railLabel: "Resize alert list", list: "alerts", item: sampleAlert },
  { name: "Cases list", path: "/cases", entity: "case", railLabel: "Resize case list", list: "cases", item: sampleCase },
  { name: "Tasks list", path: "/tasks", entity: "task", railLabel: "Resize task list", list: "tasks", item: sampleTask },
  { name: "Case detail", path: "/cases/CAS-0000001", entity: "case", railLabel: "Resize assistant pane" },
  { name: "Task detail", path: "/tasks/TSK-0000001", entity: "task", railLabel: "Resize assistant pane" },
] as const;

for (const split of wideSplitRoutes) {
  test(`wide ${split.name} divider tracks the pointer and saves the clamped width on release`, async ({ page }) => {
    const widthKey = "intercept-ai-pane-width";
    await installProductionApiMocks(page);
    if ("list" in split) {
      const prefix = split.item.human_id.split("-")[0];
      const items = Array.from({ length: 50 }, (_, index) => ({
        ...split.item,
        id: index + 1,
        human_id: `${prefix}-${String(index + 1).padStart(7, "0")}`,
        tags: ["smoke", "triage", "resize"],
      }));
      await page.route(new RegExp(`/api/v1/${split.list}(?:\\?|$)`), (route) =>
        route.fulfill(jsonResponse({ ...emptyPage, items, total: items.length, pages: 1 })),
      );
    }
    await page.addInitScript(({ key }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, "640");
    }, { key: widthKey });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(split.path);
    if ("list" in split) {
      const links = page.locator(`a[href^="/${split.list}/"]`);
      await expect(links).toHaveCount(50);
      if (split.path === `/${split.list}`) await links.first().click();
    }
    const timeline = page.getByLabel(`${split.entity} timeline content`);
    await expect(timeline).toBeVisible();
    await expect(page.locator('[class~="bg-p4/60"]').locator('..')).toHaveCSS("opacity", "0.45");

    const rail = page.getByRole("separator", { name: split.railLabel });
    const start = await rail.boundingBox();
    if (!start) throw new Error("Expected the wide split divider");

    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 80, y);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const tracking = await rail.boundingBox();
    expect(tracking?.x).toBeCloseTo(start.x - 80, 0);
    expect(await page.evaluate((key) => localStorage.getItem(key), widthKey)).toBe("640");

    await page.mouse.move(x + 140, y, { steps: 4 });
    await expect(rail).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), widthKey)).toBe("640");
    await page.mouse.up();
    expect(await page.evaluate((key) => localStorage.getItem(key), widthKey)).toBe("706");
    const detail = await timeline.boundingBox();
    expect(detail?.width).toBeGreaterThanOrEqual(600);

    await page.reload();
    await expect(rail).toHaveAttribute("aria-valuenow", "706");
    await rail.press("ArrowLeft");
    await expect(rail).toHaveAttribute("aria-valuenow", "690");
    expect(await page.evaluate((key) => localStorage.getItem(key), widthKey)).toBe("690");

    const beforeCancel = await rail.boundingBox();
    if (!beforeCancel) throw new Error("Expected the divider to remain visible after reload");
    const cancelX = beforeCancel.x + beforeCancel.width / 2;
    await page.mouse.move(cancelX, y);
    await page.mouse.down();
    await page.mouse.move(cancelX - 120, y);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect((await rail.boundingBox())?.x).toBe(beforeCancel.x);
    expect(await page.evaluate((key) => localStorage.getItem(key), widthKey)).toBe("690");

    if (!("list" in split)) {
      await rail.click();
      await expect(rail).toHaveCount(0);
      await expect(timeline).toBeVisible();
    }
  });
}

async function measureHeaderCollapse(page: Page, humanId: string, collapseTargets: Locator[]) {
  const entityId = page.getByRole("heading", { level: 1, name: humanId });
  const lastAction = collapseTargets.at(-1)!;
  const titleRow = page.locator("div.min-h-9").filter({ has: lastAction }).locator("..");
  const labelWidth = (button: Locator) => button.locator(":scope > span:not(:has(svg))").evaluate((label) => label.getBoundingClientRect().width);
  await expect(lastAction).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const { titleReserve, actionsWidth } = await lastAction.evaluate((button) => {
    const actions = button.closest("div.min-h-9")!;
    const row = actions.parentElement!;
    const rowStyle = getComputedStyle(row);
    return {
      titleReserve: Number.parseFloat(getComputedStyle(row.firstElementChild!).minWidth) + Number.parseFloat(rowStyle.columnGap),
      actionsWidth: Number.parseFloat(getComputedStyle(actions).width),
    };
  });
  const actionsBesideTitle = async () => {
    const id = (await entityId.boundingBox())!;
    const action = (await lastAction.boundingBox())!;
    return action.y < id.y + id.height && action.y + action.height > id.y;
  };

  for (const button of collapseTargets) await expect(button).toHaveCSS("height", "36px");
  for (const button of collapseTargets) expect(await labelWidth(button)).toBeGreaterThan(1);
  expect(await actionsBesideTitle()).toBe(true);

  const requiredWidths = [actionsWidth];
  for (const button of collapseTargets) {
    const fullWidth = await button.evaluate((element) => element.getBoundingClientRect().width);
    requiredWidths.push(requiredWidths.at(-1)! - (fullWidth - 36));
  }
  const setTitleRowWidth = (width?: number) => titleRow.evaluate((row, pixels) => {
    row.style.width = pixels === undefined ? "" : `${pixels}px`;
  }, width);
  const resizeToIcons = async (count: number) => {
    // Aim between adjacent layouts' minimum widths, so exactly count icons fit.
    const available = count === 0 ? requiredWidths[0] + 12 : (requiredWidths[count - 1] + requiredWidths[count]) / 2;
    await setTitleRowWidth(titleReserve + available);
    await expect.poll(async () => Promise.all(collapseTargets.map(async (button) => (await labelWidth(button)) <= 1)))
      .toEqual(collapseTargets.map((_, index) => index < count));
    for (const button of collapseTargets) await expect(button).toHaveCSS("height", "36px");
    expect(await actionsBesideTitle()).toBe(true);
  };

  return {
    resizeToIcons,
    reset: () => setTitleRowWidth(),
    shrinkPastInline: async () => {
      await setTitleRowWidth(titleReserve + requiredWidths.at(-1)! - 12);
      await expect.poll(actionsBesideTitle).toBe(false);
    },
  };
}

test("alert header collapses Link, Close, Assignee, and Escalate in that order", async ({ page }) => {
  await installProductionApiMocks(page);
  const assignee = "lead-investigator";
  await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, (route) => route.fulfill(jsonResponse({
    ...sampleAlert,
    assignee,
    triage_recommendation: {
      id: 1,
      alert_id: 1,
      created_at: now,
      created_by: "tidemark_ai",
      status: "PENDING",
      disposition: "NEEDS_INVESTIGATION",
      confidence: 0.8,
      request_escalate_to_case: true,
      suggested_status: "ESCALATED",
    },
  })));
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-width", "400"));
  await page.setViewportSize({ width: 1540, height: 1000 });
  await page.goto("/alerts/ALT-0000001");

  const assign = page.getByRole("button", { name: assignee, exact: true });
  const close = page.getByRole("button", { name: /^Close Alert/ });
  const link = page.getByRole("button", { name: "Link to Case", exact: true });
  const escalate = page.getByRole("button", { name: "Escalate to case", exact: true });
  const collapseTargets = [link, close, assign, escalate];
  const { resizeToIcons, shrinkPastInline } = await measureHeaderCollapse(page, sampleAlert.human_id, collapseTargets);
  for (const count of [1, 2, 3, 4]) await resizeToIcons(count);
  for (const button of collapseTargets) await expect(button).toHaveCSS("width", "36px");
  await expect(escalate.locator("svg.lucide-arrow-right")).toBeVisible();
  await shrinkPastInline();
  await resizeToIcons(4);

  await assign.press("Enter");
  await expect(page.getByRole("menuitem", { name: /Assign to me/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(assign).toBeFocused();
  await close.click();
  await expect(close).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("menuitem", { name: /Closed \(False Positive\)/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(close).toBeFocused();
  await link.click();
  await expect(page.getByRole("dialog").getByText("Link to Case", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await escalate.click();
  await expect(page.getByRole("menuitem", { name: /Use AI recommendation/ })).toBeVisible();
  await page.keyboard.press("Escape");
  for (const count of [3, 2, 1, 0]) await resizeToIcons(count);
});

for (const { entity, resource, sample, closedStatus } of [
  { entity: "Case", resource: "cases", sample: sampleCase, closedStatus: "CLOSED" },
  { entity: "Task", resource: "tasks", sample: sampleTask, closedStatus: "DONE" },
]) {
  test(`${entity} header shares compact inline actions and filter overflow`, async ({ page }) => {
    await installProductionApiMocks(page);
    const assignee = "lead-investigator-with-a-long-username@example.test";
    let status = sample.status;
    await page.route(new RegExp(`/api/v1/${resource}/1(?:\\?|$)`), (route) =>
      route.fulfill(jsonResponse({ ...sample, status, assignee })),
    );
    await page.setViewportSize({ width: 1650, height: 900 });
    await page.goto(`/${resource}/${sample.human_id}`);

    const assign = page.getByRole("button", { name: assignee, exact: true });
    const edit = page.getByRole("button", { name: "Edit", exact: true });
    const close = page.getByRole("button", { name: new RegExp(`^Close ${entity}`) });
    const controls = page.getByRole("button", { name: "Timeline controls" });
    const filters = page.getByRole("radio", { name: "All Items", exact: true });
    const detailHeader = await measureHeaderCollapse(page, sample.human_id, [edit, close, assign]);
    for (const count of [1, 2, 3]) await detailHeader.resizeToIcons(count);
    await detailHeader.reset();
    await page.setViewportSize({ width: 800, height: 900 });
    await expect(controls).toBeVisible();
    const assistant = page.getByRole("region", { name: "AI Assistant pane", exact: true });
    await activateFloatingPane(assistant, "left");
    await assistant.getByRole("button", { name: "Close AI Assistant" }).click();
    await expect(assign).toHaveCSS("width", "36px");
    for (const button of [assign, edit, close]) await expect(button).toHaveCSS("height", "36px");
    await expect(filters).toHaveCount(0);
    await controls.click();
    const filterMenu = page.getByRole("dialog", { name: "Timeline controls" });
    await expect(filterMenu.getByRole("radio", { name: "All Items", exact: true })).toBeVisible();
    await expect.poll(() => filterMenu.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await expect(filterMenu.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Inline controls keep their existing behavior and hit targets when compacted.
    await close.click();
    if (entity === "Case") {
      await expect(page.getByRole("dialog").getByText("Close Case", { exact: true }).first()).toBeVisible();
    } else {
      await expect(page.getByRole("menuitem", { name: "Mark as Done", exact: true })).toBeVisible();
    }
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 320, height: 900 });
    await expect(edit).toHaveCount(0);
    await controls.click();
    await expect(filterMenu.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
    await expect(filters).toBeVisible();
    await page.keyboard.press("Escape");

    status = closedStatus;
    await page.reload();
    const reopen = page.getByRole("button", { name: `Re-Open ${entity}`, exact: true });
    await controls.click();
    await expect(reopen).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 800, height: 900 });
    await expect(reopen).toHaveCSS("height", "36px");

    await page.setViewportSize({ width: 1980, height: 900 });
    const closedHeader = await measureHeaderCollapse(page, sample.human_id, [edit, assign, reopen]);
    for (const count of [2, 3]) await closedHeader.resizeToIcons(count);
    await page.route(new RegExp(`/api/v1/${resource}(?:\\?|$)`), (route) =>
      route.fulfill(jsonResponse({ ...emptyPage, items: [sample], total: 1, pages: 1 })),
    );
    await page.goto(`/${resource}`);
    await page.locator(`a[href="/${resource}/${sample.human_id}"]`).click();
    const view = page.getByRole("button", { name: `View ${entity}`, exact: true });
    const previewHeader = await measureHeaderCollapse(page, sample.human_id, [assign, view]);
    for (const count of [1, 2, 0]) await previewHeader.resizeToIcons(count);
  });
}

for (const { viewport, width, useAi } of [
  { viewport: "desktop", width: 1660, useAi: true },
  { viewport: "tablet", width: 800, useAi: true },
  { viewport: "mobile", width: 390, useAi: false },
]) {
  test(`alert escalation menu preserves the ${useAi ? "AI" : "manual"} flow on ${viewport}`, async ({ page }) => {
    await installProductionApiMocks(page);
    const recommendation = {
      id: 1,
      alert_id: 1,
      created_at: now,
      created_by: "tidemark_ai",
      status: "PENDING",
      disposition: "NEEDS_INVESTIGATION",
      request_escalate_to_case: true,
    };
    await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, (route) => route.fulfill(jsonResponse({
      ...sampleAlert,
      triage_recommendation: recommendation,
    })));
    const mutations: Record<string, unknown> = {};
    await page.route(/\/api\/v1\/alerts\/1\/(?:triage|triage-recommendation\/(?:accept|reject))$/, (route) => {
      const action = new URL(route.request().url()).pathname.split("/").pop()!;
      mutations[action] = route.request().postDataJSON();
      return route.fulfill(jsonResponse(
        action === "accept" ? { recommendation: { ...recommendation, status: "ACCEPTED" } }
          : action === "reject" ? { ...recommendation, status: "REJECTED" }
          : { ...sampleAlert, status: "ESCALATED" },
      ));
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/alerts/ALT-0000001");
    const escalate = page.getByRole("button", { name: "Escalate to case", exact: true });
    const timelineControls = page.getByRole("button", { name: "Timeline controls" });
    if (viewport === "tablet") {
      await expect(page.getByRole("button", { name: "Unassigned", exact: true })).toHaveCSS("width", "36px");
      await expect(page.getByRole("button", { name: /^Close Alert/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Link to Case", exact: true })).toBeVisible();
      await expect(escalate).toBeVisible();
      const allItems = page.getByRole("radio", { name: "All Items", exact: true });
      await expect(allItems).toHaveCount(0);
      await timelineControls.click();
      await expect(allItems).toBeVisible();
      await expect(page.getByRole("dialog", { name: "Timeline controls" }).getByRole("button", { name: "Escalate to case", exact: true })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 390, height: 900 });
      await expect(escalate).toHaveCount(0);
      await timelineControls.click();
      await expect(escalate).toBeVisible();
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width, height: 900 });
      await expect(escalate).toBeVisible();
    } else if (viewport === "mobile") {
      await expect(timelineControls).toBeVisible();
      await expect(escalate).toHaveCount(0);
      await timelineControls.click();
    }

    await escalate.press("Enter");
    const withAi = page.getByRole("menuitem", { name: "Use AI recommendation" });
    const manual = page.getByRole("menuitem", { name: "Escalate manually" });
    await expect(withAi).toHaveAccessibleName("Use AI recommendation Apply suggested changes");
    await expect(manual).toHaveAccessibleName("Escalate manually Reject the recommendation");
    expect(mutations).toEqual({});

    if (useAi) {
      await page.keyboard.press("Escape");
      await expect(escalate).toBeFocused();
      await escalate.press("ArrowDown");
      await expect(withAi).toBeFocused();
      await page.keyboard.press("Enter");
      await expect.poll(() => mutations).toEqual({
        accept: { apply_status: true, apply_priority: true, apply_assignee: true, apply_tags: true },
      });
    } else {
      await manual.click();
      const dialog = page.getByRole("dialog");
      const confirm = dialog.getByRole("button", { name: "Reject", exact: true });
      await expect(confirm).toBeDisabled();
      await expect(confirm).toHaveCSS("height", "32px");
      await expect(confirm.locator("svg.lucide-x")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toHaveCSS("height", "32px");
      expect(mutations).toEqual({});
      await dialog.getByRole("combobox").click();
      await page.getByRole("option", { name: "Prefer Manual Review" }).click();
      await confirm.click();
      await expect.poll(() => mutations).toEqual({
        reject: { category: "PREFER_MANUAL_REVIEW", reason: null },
        triage: {
          status: "ESCALATED",
          escalate_to_case: true,
          case_title: sampleAlert.title,
          case_description: sampleAlert.description,
        },
      });
    }
  });
}

test("wide chat history divider saves to its existing width preference", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => {
    localStorage.setItem("intercept-ai-pane-width", "512");
    if (localStorage.getItem("ai-chat-history-width") === null) {
      localStorage.setItem("ai-chat-history-width", "640");
    }
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ai-chat");
  const rail = page.getByRole("separator", { name: "Resize chat history" });
  await expect(rail).toHaveAttribute("aria-valuenow", "640");
  await rail.press("End");
  await expect(rail).toHaveAttribute("aria-valuenow", "706");
  expect(await page.evaluate(() => localStorage.getItem("ai-chat-history-width"))).toBe("706");
  expect(await page.evaluate(() => localStorage.getItem("intercept-ai-pane-width"))).toBe("512");
});

test("alert detail embeds triage, Analyst Context, and Description and exposes saved context", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => {
    localStorage.setItem("intercept.theme-preference", "system");
    localStorage.setItem("intercept.alert-detail.triage-recommendation.expansion", "expanded");
    localStorage.setItem("intercept.alert-detail.analyst-context.expansion", "expanded");
  });
  const contextBody = "Scheduled maintenance is in progress.";
  const entry = {
    id: 17,
    body: `# Test context\n\n${contextBody}`,
    author: "admin",
    criteria: [],
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, (route) => route.fulfill(jsonResponse({
    ...sampleAlert,
    context: { items: [entry], total_count: 1, omitted_count: 0 },
    triage_recommendation: {
      id: 1,
      alert_id: 1,
      created_at: now,
      created_by: "tidemark_ai",
      status: "PENDING",
      disposition: "NEEDS_INVESTIGATION",
      confidence: 0.8,
      request_escalate_to_case: true,
      suggested_status: "ESCALATED",
      suggested_priority: "MEDIUM",
      suggested_tags_add: ["network", "endpoint", "review"],
      reasoning_bullets: ["The evidence is incomplete.", "Check the daily baseline."],
      recommended_actions: [{ title: "Pull DNS telemetry" }, { title: "Compare with the daily baseline" }],
      applied_context_entries: [entry],
      context_snapshot_verified: true,
    },
  })));
  await page.setViewportSize({ width: 1696, height: 1000 });
  await page.goto("/alerts/ALT-0000001");
  const timeline = page.getByLabel("alert timeline content");
  const metadataCard = timeline.getByRole("heading", { name: sampleAlert.title, exact: true }).locator("..");
  const context = metadataCard.getByRole("region", { name: "Analyst Context" });
  const description = metadataCard.getByRole("region", { name: "Description" });
  const triageCard = metadataCard.getByRole("region", { name: "AI Triage Recommendation" });
  const triage = triageCard.getByRole("heading", { name: "AI Triage Recommendation" });
  const top = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().top);

  for (const width of [1696, 1000, 390, 1920]) {
    const colorScheme = width === 390 || width === 1920 ? "light" : "dark";
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    await expect(context).toBeVisible();
    await expect(triage).toBeVisible();
    await expect(description).toContainText(sampleAlert.description);
    expect(await top(triage)).toBeLessThan(await top(context));
    expect(await top(context)).toBeLessThan(await top(description));
    await expect(context.getByRole("link", { name: "View all context" })).toHaveCount(0);
    await expect(context.getByText(contextBody, { exact: true })).toHaveCount(1);
    await expect(context.getByText("Matched Context", { exact: true })).toHaveCount(0);
    await expect(context.getByRole("button", { name: /Expires in 7 days/ })).toBeVisible();
    const savedContextRow = triageCard.getByRole("button", { name: /^Context at Triage/ });
    await expect(savedContextRow).toContainText(contextBody);
    await expect(triageCard.getByText("1 context entry supplied", { exact: true })).toBeVisible();
    await expect(triageCard.getByRole("progressbar")).toHaveCount(0);
    const triageHeader = triageCard.locator("header");
    const confidence = triageHeader.getByText("80%", { exact: true });
    const action = triageCard.getByText("Investigate alert", { exact: true }).locator("..");
    await expect(confidence).toBeVisible();
    await expect(triageHeader.getByText("Needs Investigation", { exact: true })).toHaveCount(0);
    await expect(context.getByText("1 active", { exact: true }).locator("..")).toHaveCSS("height", "20px");
    await expect(triageHeader.getByText("Pending Review", { exact: true })).toHaveCount(0);
    await expect(action).toBeVisible();
    await expect(action).toHaveCSS("border-top-width", "1px");
    await expect(action).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await top(action)).toBeGreaterThan(await top(triage));
    // Measure both in the same frame because the narrow detail pane animates as a unit.
    const widthDelta = await action.evaluate((element) => {
      const header = element.closest("section")?.querySelector("header");
      if (!header) throw new Error("Expected the triage header");
      return element.getBoundingClientRect().width - header.getBoundingClientRect().width;
    });
    expect(widthDelta).toBeCloseTo(0, 0);
    if (width === 1920) {
      expect(Math.abs(await top(confidence) - await top(triage))).toBeLessThan(8);
      const contextToChevron = await triageHeader.getByText("1 context entry supplied", { exact: true }).evaluate((element) => {
        const chevron = element.closest("header")?.querySelector("button[aria-expanded]");
        if (!chevron) throw new Error("Expected the triage collapse button");
        return chevron.getBoundingClientRect().left - element.getBoundingClientRect().right;
      });
      expect(contextToChevron).toBeGreaterThanOrEqual(0);
      expect(contextToChevron).toBeLessThanOrEqual(16);
    }
    const reasonRow = triageCard.getByRole("button", { name: /^Reasoning/ });
    const changesRow = triageCard.getByRole("button", { name: /^Recommended Changes/ });
    const taskRow = triageCard.getByRole("button", { name: /^Recommended Tasks/ });
    for (const row of [reasonRow, changesRow, taskRow]) await expect(row).toHaveAttribute("aria-expanded", "false");
    const firstTask = taskRow.getByText("Pull DNS telemetry", { exact: true });
    const taskLabel = taskRow.getByText("Recommended Tasks", { exact: true });
    await expect(firstTask).toBeVisible();
    const accept = triageCard.getByRole("button", { name: "Accept Recommendation" });
    const reject = triageCard.getByRole("button", { name: "Reject", exact: true });
    const warningColor = colorScheme === "dark" ? "rgb(255, 118, 13)" : "rgb(160, 52, 12)";
    await expect(accept).toHaveCSS("height", "32px");
    await expect(reject).toHaveCSS("border-top-color", warningColor);
    await expect(reject.getByText("Reject", { exact: true })).toHaveCSS("color", warningColor);
    if (width === 390) expect(await top(firstTask)).toBeGreaterThan(await top(taskLabel));
    if (width === 1000 || width === 390) {
      const expandedStyle = await action.evaluate((element) => {
        const style = getComputedStyle(element);
        return { color: style.color, background: style.backgroundColor, border: style.borderTopColor };
      });
      const actionIcon = action.locator("svg.lucide-triangle-alert");
      const expandedIconColor = await actionIcon.evaluate((element) => getComputedStyle(element).color);
      await triageHeader.getByRole("button", { name: "Collapse triage recommendation" }).click();
      await expect(action).toBeVisible();
      await expect(triageCard.getByText("2 reasons", { exact: true })).toBeVisible();
      await expect(triageCard.getByText("The evidence is incomplete.", { exact: true })).toHaveCount(0);
      await expect(accept).toHaveCSS("height", "32px");
      await expect(action).toHaveCSS("height", "32px");
      const compactBanner = action.locator("..");
      await expect(compactBanner.getByRole("group", { name: "Recommendation preview" })).toBeVisible();
      await expect(compactBanner).toHaveCSS("border-top-width", "1px");
      await expect(compactBanner).toHaveCSS("border-top-color", expandedStyle.border);
      await expect(compactBanner).toHaveCSS("background-color", expandedStyle.background);
      await expect(action).toHaveCSS("color", expandedStyle.color);
      await expect(actionIcon).toHaveCSS("color", expandedIconColor);
      await expect(reject).toHaveCSS("border-top-color", warningColor);
      await expect(reasonRow).toHaveCount(0);
      await triageHeader.getByRole("button", { name: "Expand triage recommendation" }).click();
    }
    if (width === 1920) {
      expect(Math.abs(await top(firstTask) - await top(taskLabel))).toBeLessThan(5);
      await taskRow.press("Space");
      await expect(taskRow).toHaveAttribute("aria-expanded", "true");
      await expect(triageCard.getByText("Compare with the daily baseline", { exact: true })).toBeVisible();
      await expect(reasonRow).toHaveAttribute("aria-expanded", "false");
      await expect(changesRow).toHaveAttribute("aria-expanded", "false");
      await triageCard.getByRole("button", { name: "Reject", exact: true }).click();
      const rejection = page.getByRole("dialog");
      await expect(rejection.getByText("Select the reason for rejecting this AI triage recommendation.")).toBeVisible();
      await rejection.getByRole("button", { name: "Cancel" }).click();
      await expect(rejection).toHaveCount(0);
    }
    const scope = context.getByText("Global", { exact: true });
    expect(await top(scope)).toBeGreaterThan(await top(context.getByText(contextBody)));
  }
});

test("alert card expansion preferences are independent and follow the analyst across alerts and reloads", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.route("**/api/v1/features", (route) => route.fulfill(jsonResponse({ ai_triage_enabled: true })));
  let rerunQueued = false;
  await page.route("**/api/v1/alerts/2/triage-recommendation/enqueue", (route) => {
    expect(route.request().postDataJSON()).toEqual({ expected_recommendation_created_at: now });
    rerunQueued = true;
    return route.fulfill(jsonResponse({ status: "QUEUED" }));
  });
  await page.route(/\/api\/v1\/alerts\/[12](?:\?|$)/, (route) => {
    const alert = new URL(route.request().url()).pathname.endsWith("/1") ? sampleAlert : secondAlert;
    const entry = { id: 17, body: `# Test context\n\nContext for ${alert.human_id}.`, author: "admin", criteria: [] };
    return route.fulfill(jsonResponse({
      ...alert,
      context: { items: [entry], total_count: 1 },
      triage_context_changed: alert.id === secondAlert.id,
      triage_recommendation: {
        id: alert.id,
        alert_id: alert.id,
        created_at: now,
        created_by: "tidemark_ai",
        status: alert.id === secondAlert.id && rerunQueued ? "QUEUED" : "PENDING",
        disposition: alert.id === secondAlert.id ? "BENIGN" : "NEEDS_INVESTIGATION",
        confidence: 0.8,
        request_escalate_to_case: true,
        suggested_status: "ESCALATED",
        context_snapshot_verified: true,
        applied_context_entries: [{ ...entry, body: "Saved context from triage" }],
        reasoning_bullets: ["**More evidence** is needed. See the [triage guide](https://example.com).", "Check the daily baseline."],
      },
    }));
  });

  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(`/alerts/${sampleAlert.human_id}`);
  const timeline = page.getByLabel("alert timeline content");
  const context = timeline.getByRole("region", { name: "Analyst Context", exact: true });
  const triage = timeline.getByRole("region", { name: "AI Triage Recommendation", exact: true });
  const collapseContext = context.getByRole("button", { name: "Collapse analyst context" });
  const expandContext = context.getByRole("button", { name: "Expand analyst context" });
  const collapseTriage = triage.getByRole("button", { name: "Collapse triage recommendation" });
  const expandTriage = triage.getByRole("button", { name: "Expand triage recommendation" });
  const accept = triage.getByRole("button", { name: "Accept Recommendation" });
  const reject = triage.getByRole("button", { name: "Reject", exact: true });
  const rerun = triage.getByRole("button", { name: "Rerun", exact: true });
  const expectSeparatedReviewActions = async () => {
    await expect(rerun).toHaveCSS("height", "32px");
    const triageBounds = (await triage.boundingBox())!;
    const header = (await triage.locator("header").boundingBox())!;
    const rerunBounds = (await rerun.boundingBox())!;
    const rejectBounds = (await reject.boundingBox())!;
    const acceptBounds = (await accept.boundingBox())!;
    expect(rerunBounds.x).toBeCloseTo(header.x, 0);
    expect(acceptBounds.x + acceptBounds.width).toBeCloseTo(header.x + header.width, 0);
    expect(rejectBounds.x - (rerunBounds.x + rerunBounds.width)).toBeGreaterThan(8);
    expect(acceptBounds.x - (rejectBounds.x + rejectBounds.width)).toBeCloseTo(8, 0);
    for (const button of [rerunBounds, rejectBounds, acceptBounds]) {
      expect(triageBounds.y + triageBounds.height - (button.y + button.height)).toBeCloseTo(0, 0);
    }
  };
  const escalate = page.getByRole("button", { name: /^Escalate to Case$/i });
  const action = triage.getByText("Investigate alert", { exact: true }).locator("..");
  const openAlert = async (alert: typeof sampleAlert) => {
    await page.getByRole("link", { name: new RegExp(alert.title) }).click();
    await expect(page).toHaveURL(new RegExp(`/alerts/${alert.human_id}$`));
    await expect(context.getByText(new RegExp(`Context for ${alert.human_id}`))).toBeVisible();
  };

  await expect(expandTriage).toHaveAttribute("aria-expanded", "false");
  await expect(expandContext).toHaveAttribute("aria-expanded", "false");
  await expandTriage.click();
  await expect(collapseTriage).toHaveAttribute("aria-expanded", "true");
  await expect(expandContext).toHaveAttribute("aria-expanded", "false");
  await expect(escalate).toHaveAttribute("aria-haspopup", "menu");
  await expect(triage.getByText("Context changed since triage")).toHaveCount(0);
  await expectSeparatedReviewActions();
  const changes = triage.getByRole("button", { name: /^Recommended Changes/ });
  await expect(changes).toBeInViewport({ ratio: 1 });
  await expandContext.click();
  await openAlert(secondAlert);
  await expect(collapseContext).toHaveAttribute("aria-expanded", "true");
  await collapseContext.click();
  await expect(triage.getByText("Dismiss alert", { exact: true })).toBeVisible();
  await expect(escalate).not.toHaveAttribute("aria-haspopup");
  await expect(triage.getByText("Context changed since triage")).toHaveCount(0);
  await expect(accept).toBeVisible();
  await collapseTriage.press("Space");
  await expect(expandTriage).toBeFocused();
  await expect(triage.getByText("Dismiss alert", { exact: true })).toBeVisible();
  await expect(triage.getByText("Context changed since triage")).toHaveCount(0);
  await expectSeparatedReviewActions();
  await openAlert(sampleAlert);
  await page.reload();
  await expect(expandContext).toHaveAttribute("aria-expanded", "false");
  await expect(expandTriage).toHaveAttribute("aria-expanded", "false");
  await expect(action).toBeVisible();
  const reasonsBadge = triage.getByText("2 reasons", { exact: true });
  await reasonsBadge.hover();
  const reasonPreview = page.getByRole("tooltip");
  await expect(reasonPreview).toContainText("More evidence is needed. See the triage guide.");
  await expect(reasonPreview.getByRole("link")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(accept).toHaveCSS("height", "32px");
  await expect(reject).toHaveCSS("height", "32px");
  await expect(action).toHaveCSS("height", "32px");
  await expect(action).toHaveCSS("font-size", "20px");
  await expect(action.locator("svg.lucide-triangle-alert")).toHaveCSS("width", "20px");
  await expect(action.locator("svg.lucide-triangle-alert")).toHaveCSS("height", "20px");
  await expect(triage.getByRole("button", { name: /^Reasoning/ })).toHaveCount(0);
  const bannerBounds = (await action.locator("..").boundingBox())!;
  const acceptBounds = (await accept.boundingBox())!;
  const headerBounds = (await triage.locator("header").boundingBox())!;
  expect(bannerBounds.y).toBeGreaterThanOrEqual(headerBounds.y + headerBounds.height);
  expect(acceptBounds.y).toBeGreaterThanOrEqual(bannerBounds.y + bannerBounds.height);
  await expectSeparatedReviewActions();

  await expandTriage.click();
  await openAlert(secondAlert);
  await expect(expandContext).toHaveAttribute("aria-expanded", "false");
  await expect(accept).toHaveCSS("height", "32px");
  await expandContext.click();
  await page.reload();
  await expect(collapseContext).toHaveAttribute("aria-expanded", "true");
  await expect(collapseTriage).toHaveAttribute("aria-expanded", "true");
  const savedContext = triage.getByRole("button", { name: /^Context at Triage/ });
  const reasoning = triage.getByRole("button", { name: /^Reasoning/ });
  expect((await savedContext.boundingBox())!.y).toBeLessThan((await reasoning.boundingBox())!.y);
  await savedContext.click();
  const savedEntry = triage.getByRole("listitem").filter({ hasText: "Saved context from triage" });
  const savedBody = savedEntry.getByText("Saved context from triage", { exact: true });
  const savedAuthor = savedEntry.getByText("admin", { exact: true });
  await expect(savedBody).toBeVisible();
  const bodyBounds = (await savedBody.boundingBox())!;
  expect((await savedAuthor.boundingBox())!.x).toBeGreaterThanOrEqual(bodyBounds.x + bodyBounds.width + 8);
  await expectSeparatedReviewActions();
  await rerun.click();
  await expect(timeline.getByText("AI Triage In Progress")).toBeVisible();
});

const floatingQueues = [
  { entity: "Alert", resource: "alerts", sample: sampleAlert, prefix: "ALT" },
  { entity: "Case", resource: "cases", sample: sampleCase, prefix: "CAS" },
  { entity: "Task", resource: "tasks", sample: sampleTask, prefix: "TSK" },
] as const;

for (const { entity, resource, sample } of floatingQueues) {
  test(`${resource} searches the current queue and highlights matching list and detail text`, async ({ page }) => {
    await installProductionApiMocks(page);
    const oldRow = { ...sample, title: "Normal queue item" };
    const matchingRow = { ...sample, title: "Quartz detection", tags: ["quartz-tag"] };
    const detail = {
      ...matchingRow,
      description: "**Quartz** was observed",
      timeline_items: {
        "note-1": { id: "note-1", type: "note", timestamp: now, created_at: now, description: "Review **Quartz** in the note" },
      },
    };
    await page.route(new RegExp(`/api/v1/${resource}(?:\\?|$)`), (route) =>
      route.fulfill(jsonResponse({ ...emptyPage, items: [oldRow], total: 1, pages: 1 })));
    await page.route(new RegExp(`/api/v1/${resource}/(?:1|${sample.human_id})(?:\\?|$)`), (route) =>
      route.fulfill(jsonResponse(detail)));
    await page.route("**/api/v1/search/queue?*", (route) =>
      route.fulfill(jsonResponse({ results: [matchingRow], total: 1, skip: 0, limit: 50 })));
    await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-width", "320"));
    await page.emulateMedia({ colorScheme: resource === "cases" ? "light" : "dark" });
    await page.setViewportSize({ width: 1372, height: 900 });
    const initialFilters = "assignee=__unassigned__%2Canalyst&include_tags=quartz-tag&exclude_tags=noise&sort_by=updated_at&sort_order=asc&page=2";
    await page.goto(`/${resource}?${initialFilters}`);

    const search = page.getByRole("textbox", { name: "Search this queue" });
    const filter = page.getByRole("button", { name: /^Filters/ });
    const order = page.getByRole("button", { name: /^Sort/ });
    const checkbox = page.getByRole("checkbox", { name: `Select ${sample.human_id}` });
    await checkbox.press("Space");
    await expect(checkbox).toBeChecked();
    const [inputBox, filterBox, sortBox] = await Promise.all([search.boundingBox(), filter.boundingBox(), order.boundingBox()]);
    expect(inputBox!.x).toBeGreaterThan(filterBox!.x + filterBox!.width);
    expect(inputBox!.x + inputBox!.width).toBeLessThan(sortBox!.x);

    const request = page.waitForRequest((req) => new URL(req.url()).pathname === "/api/v1/search/queue");
    await search.fill("Quartz");
    const args = new URL((await request).url()).searchParams;
    expect(args.get("entity_type")).toBe(entity.toLowerCase());
    expect(args.getAll("assignee").sort()).toEqual(["__unassigned__", "analyst"]);
    expect(args.getAll("status")).toEqual([sample.status, "IN_PROGRESS"]);
    expect(args.get("include_tags")).toBe("quartz-tag");
    expect(args.get("exclude_tags")).toBe("noise");
    expect(args.get("sort_by")).toBe("updated_at");
    expect(args.get("sort_order")).toBe("asc");
    expect(args.get("skip")).toBe("0");
    expect(args.has("start_date")).toBe(false);
    const row = page.locator(`a[href^="/${resource}/${sample.human_id}"]`);
    await expect(row.locator("[data-search-highlight]").first()).toHaveText("Quartz");
    await expect(checkbox).not.toBeChecked();
    await expect(row).not.toContainText("observed");

    await page.setViewportSize({ width: 390, height: 900 });
    await row.click();
    const timeline = page.getByLabel(`${entity.toLowerCase()} timeline content`);
    await expect(timeline.locator("[data-search-highlight]").filter({ hasText: "Quartz" }).first()).toBeVisible();
    await expect(timeline.locator("strong [data-search-highlight]").filter({ hasText: "Quartz" })).toHaveCount(2);
    await expect(page).toHaveURL((url) => url.searchParams.get("search") === "Quartz");
    await page.getByRole("button", { name: "Back to list", exact: true }).click();
    await expect(search).toHaveValue("Quartz");
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has("search") && url.searchParams.get("sort_by") === "updated_at");
    await expect(row).toHaveText(/Normal queue item/);
    await expect(row.locator("[data-search-highlight]")).toHaveCount(0);
  });
}

test("a late queue search cannot replace newer results", async ({ page }) => {
  await installProductionApiMocks(page);
  let releaseSlow!: () => void;
  const slow = new Promise<void>((resolve) => { releaseSlow = resolve; });
  await page.route("**/api/v1/search/queue?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "older") await slow;
    await route.fulfill(jsonResponse({
      results: [{ ...sampleAlert, title: query === "older" ? "Older answer" : "Newest answer" }],
      total: 1, skip: 0, limit: 50,
    })).catch(() => { /* A superseded request can already be cancelled. */ });
  });
  await page.goto("/alerts");
  try {
    const search = page.getByRole("textbox", { name: "Search this queue" });
    const previous = page.waitForRequest((req) => new URL(req.url()).searchParams.get("q") === "older");
    await search.fill("older");
    await previous;
    await expect(page.getByRole("status").filter({ hasText: "Searching…" })).toBeVisible();
    await search.fill("newest");
    await expect(page.getByRole("link", { name: /Newest answer/ })).toBeVisible();
  } finally {
    releaseSlow();
  }
  await expect(page.getByRole("link", { name: /Newest answer/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Older answer/ })).toHaveCount(0);
});

test("a failed queue search can retry without showing unfiltered rows", async ({ page }) => {
  await installProductionApiMocks(page);
  let attempts = 0;
  await page.route("**/api/v1/search/queue?*", (route) => {
    attempts++;
    return route.fulfill(attempts === 1
      ? { status: 503, json: { detail: "Temporarily unavailable" } }
      : jsonResponse({ results: [], total: 0, skip: 0, limit: 50 }));
  });
  await page.goto("/alerts?search=no-match");
  await expect(page.getByRole("alert")).toContainText("Couldn’t search this queue.");
  await expect(page.getByRole("link", { name: /Production smoke alert/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No matching results", { exact: true })).toBeVisible();
  expect(attempts).toBe(2);
});

async function installFloatingQueueMocks(page: Page, { resource, sample, prefix }: typeof floatingQueues[number]) {
  await installProductionApiMocks(page);
  const second = { ...sample, id: 2, human_id: `${prefix}-0000002`, title: `Second ${resource} preview` };
  await page.route(new RegExp(`/api/v1/${resource}(?:\\?|$)`), (route) =>
    route.fulfill(jsonResponse({ ...emptyPage, items: [sample, second], total: 2, pages: 1 })),
  );
  await page.route(new RegExp(`/api/v1/${resource}/2(?:\\?|$)`), (route) =>
    route.fulfill(jsonResponse(second)),
  );
  return second;
}

const paneScale = (pane: Locator) => pane.evaluate((el) => el.getBoundingClientRect().width / el.clientWidth);

const paneActivator = (pane: Locator) => pane.getByRole("button", { name: /^Bring .* to front$/ });
async function activateFloatingPane(pane: Locator, edge: "left" | "right") {
  const button = paneActivator(pane);
  const bounds = (await button.boundingBox())!;
  await button.click({ position: { x: edge === "left" ? 30 : bounds.width - 30, y: 100 } });
}

test("floating panes require 1000 ms of continuous hover before changing the stack", async ({ page }) => {
  await installFloatingQueueMocks(page, floatingQueues[0]);
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/alerts/ALT-0000001");
  const list = page.getByRole("region", { name: "Alert list", exact: true });
  const button = paneActivator(list);
  await expect(button).toBeVisible();
  const edge = (await button.boundingBox())!;
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 60_000));

  const enter = () => page.mouse.move(edge.x + 30, edge.y + 100);
  await enter();
  await page.clock.runFor(600);
  await page.mouse.move(0, 0);
  await page.clock.runFor(1000);
  await expect(button).toBeVisible();

  await enter();
  await page.clock.runFor(999);
  await expect(button).toBeVisible();
  await page.clock.runFor(1);
  await expect(button).toHaveCount(0);
});

test("dropped graph nodes fit their rendered preview up to the automatic height limit", async ({ page }) => {
  await installProductionApiMocks(page);
  const actor = {
    id: "actor", type: "internal_actor", created_at: now, timestamp: now,
    name: "Gallery Analyst", title: "Analyst", org: "Synthetic QA", contact_email: "analyst@example.test",
    tags: ["reviewed"], description: "Analyst assigned to the investigation.", enrichment_status: "failed",
  };
  const long = {
    id: "long", type: "note", created_at: now, timestamp: now,
    description: Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1} of the incident report.`).join("\n\n"),
  };
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse({
    ...sampleCase, timeline_items: { actor, long },
  })));
  const nodes: Record<string, { id: string; item_id: string; position: { x: number; y: number } }> = {};
  await page.route("**/api/v1/cases/1/timeline-graph", route => {
    if (route.request().method() === "PATCH") {
      for (const op of route.request().postDataJSON().operations) {
        if (op.type === "add_node") nodes[op.node_id] = { id: op.node_id, item_id: op.item_id, position: op.position };
      }
    }
    return route.fulfill(jsonResponse({ entity_type: "case", entity_id: 1, revision: Object.keys(nodes).length, graph: { nodes, edges: {} } }));
  });
  await page.addInitScript(() => localStorage.setItem("intercept.timeline-node-detail.case.1.node-actor", "compact"));
  await page.setViewportSize({ width: 1650, height: 950 });
  await page.goto("/cases/CAS-0000001");
  await page.getByRole("radio", { name: "Graph", exact: true }).click();
  const picker = page.getByRole("group", { name: "Available timeline items" });
  await picker.evaluate(el => el.addEventListener("dragstart", () => el.setAttribute("data-native-drag", "true")));
  const canvas = page.locator(".react-flow__pane");
  for (const [id, name] of [["actor", /Gallery Analyst/], ["long", /Paragraph 1/]] as const) {
    const row = picker.getByRole("button", { name });
    const preview = page.locator("[data-graph-drag-preview]");
    const zone = page.locator("[data-graph-drop-zone]");
    const source = (await row.boundingBox())!;
    const surface = (await canvas.boundingBox())!;
    const start = { x: source.x + 20, y: source.y + 14 };
    const destination = { x: surface.x + 160, y: surface.y + 250 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 12, start.y, { steps: 4 });
    await expect(preview).toBeVisible();
    await expect(preview.locator('[role="radio"][aria-label="Full"]')).toBeChecked();
    await expect(zone).toHaveCount(0);
    await page.mouse.move(destination.x, destination.y, { steps: 8 });
    await expect(zone).toBeVisible();
    await expect(picker).not.toHaveAttribute("data-native-drag", "true");
    const landing = (await zone.boundingBox())!;
    const ghost = (await preview.boundingBox())!;
    expect(ghost.width * 2).toBeCloseTo(landing.width, 0);
    expect(ghost.height * 2).toBeCloseTo(landing.height, 0);
    expect(ghost.x + ghost.width / 2).toBeCloseTo(destination.x, 0);
    expect(ghost.y + ghost.height / 2).toBeCloseTo(destination.y, 0);
    await page.mouse.up();
    await expect(preview).toHaveCount(0);
    await expect(zone).toHaveCount(0);
    const nodeId = "node-" + id;
    const node = page.locator(`.react-flow__node[data-id="${nodeId}"]`);
    await expect.poll(() => nodes[nodeId]?.item_id).toBe(id);
    await expect(node.getByRole("radio", { name: "Full", exact: true })).toBeChecked();
    const landed = (await node.boundingBox())!;
    for (const axis of ["x", "y", "width", "height"] as const) {
      expect(landed[axis]).toBeCloseTo(landing[axis], 0);
    }
    const dimensions = await node.evaluate(el => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight]);
    expect(dimensions.map(value => value % 28)).toEqual([0, 0]);
    const position = nodes[nodeId].position;
    expect([position.x, position.y].every(value => value % 14 === 0)).toBe(true);
    const height = () => node.evaluate(el => (el as HTMLElement).offsetHeight);
    const overflow = () => node.locator(".nodrag.overflow-auto").evaluate(el => el.scrollHeight - el.clientHeight);
    if (id === "actor") {
      const fullHeight = await height();
      expect(fullHeight).toBeLessThan(560);
      await expect.poll(overflow).toBeLessThanOrEqual(1);
      await node.getByRole("radio", { name: "Compact", exact: true }).click();
      await expect.poll(height).toBeLessThan(fullHeight);
      expect((await height()) % 28).toBe(0);
      await expect.poll(overflow).toBeLessThanOrEqual(1);
    } else {
      await expect.poll(height).toBe(560);
      await expect.poll(overflow).toBeGreaterThan(100);
    }
  }
});

test("fit to content restores a saved node's automatic dimensions and current detail", async ({ page }) => {
  await installProductionApiMocks(page);
  const item = { id: "memo", type: "note", created_at: now, description: "Evidence reviewed." };
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse({
    ...sampleCase, timeline_items: { memo: item },
  })));
  let position = { x: 120, y: 80 };
  let manual: { width: number; height: number } | undefined = { width: 700, height: 660 };
  const operations: unknown[] = [];
  await page.route("**/api/v1/cases/1/timeline-graph", route => {
    if (route.request().method() === "PATCH") {
      for (const op of route.request().postDataJSON().operations) {
        operations.push(op);
        if (op.type === "move_node") position = op.position;
        if (op.type === "resize_node") manual = { width: op.width, height: op.height };
        if (op.type === "fit_node") manual = undefined;
      }
    }
    const node = { id: "node-memo", item_id: "memo", position, ...manual };
    return route.fulfill(jsonResponse({ entity_type: "case", entity_id: 1, revision: manual ? 1 : 2, graph: { nodes: { "node-memo": node }, edges: {} } }));
  });
  await page.setViewportSize({ width: 1650, height: 950 });
  await page.goto("/cases/CAS-0000001");
  const graph = page.getByRole("radio", { name: "Graph", exact: true });
  await graph.click();
  const node = page.locator('.react-flow__node[data-id="node-memo"]');
  const display = node.getByRole("group", { name: "Node display" });
  const compact = display.getByRole("radio", { name: "Compact" });
  const fit = display.getByRole("button", { name: "Fit to content" });
  await expect(display.getByRole("radio", { name: "Full" })).toBeChecked();
  await compact.click();
  await expect(node).toHaveCSS("height", "672px");
  // Resize from the top left by an odd number of movement cells. The
  // stock resizer should preserve the opposite corner on the doubled size grid.
  await node.getByTitle("Note", { exact: true }).click();
  const corner = node.locator(".react-flow__resize-control.handle.top.left");
  const handle = (await corner.boundingBox())!;
  const before = (await node.boundingBox())!;
  const zoom = before.width / 700;
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 43 * zoom, y + 43 * zoom, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => operations).toContainEqual(expect.objectContaining({ type: "resize_node" }));
  expect(manual!.height).toBeLessThan(672);
  expect(manual!.width % 28).toBe(0);
  expect(manual!.height % 28).toBe(0);
  expect(position.x + manual!.width).toBe(126 + 700);
  expect(position.y + manual!.height).toBe(84 + 672);
  operations.length = 0;
  await fit.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => operations).toEqual([{ type: "fit_node", node_id: "node-memo" }]);
  await expect(fit).toBeDisabled();
  const size = () => node.evaluate(el => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight]);
  await expect.poll(async () => (await size())[1]).toBeLessThan(560);
  const fitted = await size();
  expect(fitted[0]).toBeLessThan(700);
  await page.reload();
  await graph.click();
  await expect(compact).toBeChecked();
  await expect(fit).toBeDisabled();
  await expect.poll(size).toEqual(fitted);
});

test("the case timeline fits narrow screens with wide emails and attachments", async ({ page }) => {
  const longLine = "mailbody".repeat(25);
  const attachmentName = `${"attachment".repeat(16)}.pdf`;
  await page.clock.setFixedTime(new Date(Date.parse(now) + 29 * 60_000));
  await installProductionApiMocks(page);
  await page.route("**/api/v1/cases/1?*", (route) => route.fulfill(jsonResponse({
    ...sampleCase,
    timeline_items: {
      email: {
        id: "email", type: "email", timestamp: now, created_at: now,
        flagged: true,
        subject: "Example email", sender: "sender@example.com", recipient: "recipient@example.com",
        message_id: `<${"messageid".repeat(15)}@example.com>`,
        description: `    ${longLine}\n      Indented second line`,
        replies: {
          "first-reply": {
            id: "first-reply", type: "note", timestamp: now, created_at: now,
            flagged: true,
            created_by: "analyst", description: "First email reply", parent_id: "email",
            replies: {
              "nested-reply": {
                id: "nested-reply", type: "note", timestamp: now, created_at: now,
                highlighted: true,
                created_by: "analyst", description: "Nested email reply", parent_id: "first-reply",
              },
            },
          },
          "second-reply": {
            id: "second-reply", type: "note", timestamp: now, created_at: now,
            flagged: true, highlighted: true,
            created_by: "analyst", description: "Second email reply", parent_id: "email",
          },
          "plain-reply": {
            id: "plain-reply", type: "note", timestamp: now, created_at: now,
            created_by: "analyst", description: "Unmarked email reply", parent_id: "email",
          },
        },
      },
      attachment: {
        id: "attachment", type: "attachment", timestamp: now, created_at: now,
        file_name: attachmentName, mime_type: "application/pdf", file_size: 1024,
      },
      "second-attachment": {
        id: "second-attachment", type: "attachment", timestamp: now, created_at: now,
        file_name: "Second attachment.pdf", mime_type: "application/pdf", file_size: 1024,
      },
      task: {
        id: "task", type: "task", timestamp: now, created_at: now,
        highlighted: true,
        tags: ["evidence"],
        task_id: 1, task_human_id: "TSK-0000001", title: "Review evidence", status: "TODO",
      },
      link: {
        id: "link", type: "link", timestamp: now, created_at: now,
        url: "https://example.test/evidence", tags: ["evidence"],
      },
    },
  })));
  await page.setViewportSize({ width: 468, height: 900 });
  await page.goto("/cases/CAS-0000001");

  const timeline = page.getByLabel("case timeline content");
  const preformatted = timeline.locator("pre").filter({ hasText: longLine });
  await expect(timeline.getByText("Example email", { exact: true })).toBeVisible();
  await expect(timeline.getByText(attachmentName, { exact: true }).first()).toBeVisible();
  await expect(preformatted).toBeVisible();
  expect(await preformatted.textContent()).toContain(`${longLine}\n  Indented second line`);
  await page.evaluate(() => document.fonts.ready);

  for (const width of [468, 360, 1000, 1600, 2400]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => timeline.evaluate((node) => node.scrollWidth - node.clientWidth), {
      message: `Timeline should not scroll horizontally at ${width}px`,
    }).toBeLessThanOrEqual(1);
    expect(await preformatted.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  }

  const detail = page.getByRole("group", { name: "Timeline detail" });
  const compactDetail = detail.getByRole("radio", { name: "Compact" });
  const rowDetail = detail.getByRole("radio", { name: "Row" });
  const flaggedItem = timeline.locator("#timeline-item-email");
  const highlightedItem = timeline.locator("#timeline-item-task");
  const flagHatch = await flaggedItem.evaluate(item => getComputedStyle(item).backgroundImage);
  const highlightHatch = await highlightedItem.evaluate(item => getComputedStyle(item).backgroundImage);
  expect(flagHatch).toContain("repeating-linear-gradient");
  expect(highlightHatch).toContain("repeating-linear-gradient");
  expect(highlightHatch).not.toBe(flagHatch);
  const attachment = timeline.locator("#timeline-item-attachment");
  const attachmentIcon = attachment.locator("[data-timeline-type-icon]").first();
  const emailIcon = flaggedItem.locator("[data-timeline-type-icon]").first();
  const highlightedIcon = highlightedItem.locator("[data-timeline-type-icon]").first();
  const replyIds = ["first-reply", "nested-reply", "second-reply", "plain-reply"];
  const expectSharedAppearance = async () => {
    const lightReply = await page.locator("html").getAttribute("data-theme") === "light";
    const railColor = await attachment.locator("[data-timeline-main-rail]").evaluate(rail => getComputedStyle(rail).backgroundColor);
    const guideColor = await flaggedItem.locator("[data-timeline-thread-stem]").first().evaluate(guide => getComputedStyle(guide).backgroundColor);
    expect(railColor).toBe(lightReply ? "rgb(18, 25, 0)" : "rgb(84, 109, 7)");
    expect(guideColor).toBe(lightReply ? "rgb(67, 43, 168)" : "rgb(95, 64, 235)");
    await expect(attachmentIcon).toHaveCSS("border-top-color", railColor);
    await expect(attachmentIcon).toHaveCSS("background-color", "rgb(18, 25, 0)");
    await expect(attachmentIcon.locator("svg")).toHaveCSS("color", "rgb(208, 255, 0)");
    await expect(emailIcon).toHaveClass(/bevel-tr-lg/);
    await expect(emailIcon).toHaveCSS("border-top-width", "1px");
    await expect(emailIcon).toHaveCSS("border-top-color", guideColor);
    await expect(emailIcon).toHaveCSS("background-color", "rgb(51, 0, 18)");
    await expect(emailIcon.locator("svg")).toHaveCSS("color", "rgb(255, 0, 85)");
    await expect(highlightedIcon).toHaveCSS("background-color", "rgb(0, 25, 25)");
    await expect(highlightedIcon.locator("svg")).toHaveCSS("color", "rgb(0, 255, 217)");
    await expect(highlightedIcon).toHaveCSS("border-top-color", "rgb(0, 114, 103)");
    await expect(flaggedItem).toHaveCSS("background-image", flagHatch);
    await expect(highlightedItem).toHaveCSS("background-image", highlightHatch);
    for (const [id, hatch, glyphColor, fillColor, borderColor] of [
      ["first-reply", flagHatch, "rgb(255, 0, 85)", "rgb(51, 0, 18)", "rgb(153, 2, 65)"],
      ["nested-reply", highlightHatch, "rgb(0, 255, 217)", "rgb(0, 25, 25)", "rgb(0, 114, 103)"],
      ["second-reply", flagHatch, "rgb(0, 255, 217)", "rgb(0, 25, 25)", "rgb(0, 114, 103)"],
      ["plain-reply", "none", "rgb(129, 124, 253)", "rgb(23, 16, 50)", guideColor],
    ]) {
      const reply = timeline.locator(`#timeline-item-${id}`);
      const icon = reply.locator("[data-timeline-type-icon]");
      await expect(reply).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(reply).toHaveCSS("background-image", hatch);
      await expect(reply.locator("[data-timeline-branch]")).toHaveCSS("background-color", guideColor);
      await expect(icon).toHaveCSS("background-color", fillColor);
      await expect(icon).toHaveCSS("border-top-width", "1px");
      await expect(icon).toHaveCSS("border-top-color", borderColor);
      await expect(icon.locator("svg")).toHaveCSS("color", glyphColor);
    }
  };
  const expectConnectedBranches = async () => {
    await expect(timeline.locator("[data-timeline-branch]")).toHaveCount(replyIds.length);
    await expect.poll(() => timeline.evaluate((root, replyIds) => {
      const parent = root.querySelector("#timeline-item-email")!;
      const rail = parent.querySelector("[data-timeline-main-rail]")!.getBoundingClientRect();
      const start = parent.querySelector("[data-timeline-thread-stem]")!.getBoundingClientRect();
      const parentIcon = parent.querySelector("[data-timeline-type-icon]")!.getBoundingClientRect();
      const replies = replyIds.map(id => {
        const item = root.querySelector(`#timeline-item-${id}`)!;
        return {
          icon: item.querySelector("[data-timeline-type-icon]")!.getBoundingClientRect(),
          elbow: item.querySelector("[data-timeline-branch]")!.getBoundingClientRect(),
          stem: item.querySelector("[data-timeline-thread-stem]")!.getBoundingClientRect(),
        };
      });
      return Math.max(
        Math.abs(start.left - (rail.left + rail.width / 2 + 6)),
        Math.abs(rail.width - 1.5),
        Math.abs(parentIcon.width - 28),
        Math.abs((parentIcon.left + parentIcon.width / 2) - (rail.left + rail.width / 2)),
        Math.abs(start.width - 1),
        Math.abs(start.bottom - replies[0].stem.top),
        ...replies.map(({ icon, elbow, stem }, index) => Math.max(
          Math.abs(stem.left - start.left),
          Math.abs(elbow.height - 1),
          Math.abs(elbow.right - icon.left),
          Math.abs(icon.left - replies[0].icon.left),
          Math.abs(stem.bottom - (replies[index + 1]?.stem.top ?? elbow.bottom)),
        )),
      );
    }, replyIds)).toBeLessThanOrEqual(0.5);
  };
  const groupSimilar = page.getByRole("radio", { name: "Group Similar Items", exact: true });
  const sortControl = page.getByRole("button", { name: "Sort Oldest first", exact: true });
  const groupStyle = await groupSimilar.evaluate(button => {
    const frame = getComputedStyle(button.parentElement!);
    const label = getComputedStyle(button.querySelector(":scope > span:not(:has(svg))")!);
    return { borderColor: frame.borderTopColor, height: frame.height, fontSize: label.fontSize, fontWeight: label.fontWeight };
  });
  await expect(sortControl).toHaveCSS("border-top-color", groupStyle.borderColor);
  await expect(sortControl).toHaveCSS("height", groupStyle.height);
  const sortLabel = sortControl.locator(":scope > span:not(:has(svg))");
  await expect(sortLabel).toHaveCSS("font-size", groupStyle.fontSize);
  await expect(sortLabel).toHaveCSS("font-weight", groupStyle.fontWeight);
  await groupSimilar.click();
  const groupedCards = timeline.locator("#timeline-item-attachment [data-timeline-card], #timeline-item-second-attachment [data-timeline-card]");
  const expectGroupedCardsToFill = async () => {
    await expect(groupedCards).toHaveCount(2);
    await expect.poll(() => groupedCards.evaluateAll(([first, second]) => {
      const a = first.getBoundingClientRect();
      const b = second.getBoundingClientRect();
      const group = first.closest("[id^='timeline-item-']")!;
      if (!group.contains(second)) return Infinity;
      return Math.max(Math.abs(a.right - b.right), Math.abs(a.width - b.width), Math.abs(group.getBoundingClientRect().right - a.right));
    })).toBeLessThanOrEqual(0.5);
  };
  await expectGroupedCardsToFill();
  await expectConnectedBranches();
  await expectSharedAppearance();

  await compactDetail.click();
  await expect(compactDetail).toBeChecked();
  await expectGroupedCardsToFill();
  await expectConnectedBranches();
  await expectSharedAppearance();
  const emailFooter = timeline.locator("[data-timeline-card]")
    .filter({ has: page.getByText("Example email", { exact: true }) }).locator("[data-timeline-description]");
  await expect(emailFooter).toBeHidden();
  const footers = timeline.locator(":is(#timeline-item-task, #timeline-item-link) [data-timeline-description]");
  await expect(footers).toHaveCount(2);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => footers.evaluateAll((sections) => Math.max(...sections.flatMap((section) => {
      const card = section.closest("[data-timeline-card]")!;
      const border = getComputedStyle(card);
      const frame = card.getBoundingClientRect();
      const footer = section.getBoundingClientRect();
      const tags = card.querySelector('[aria-label="Tags"]')!.getBoundingClientRect();
      return [
        Math.abs(footer.height - 41), // 24 px control, 8 px padding on each side, 1 px divider.
        Math.abs(footer.top - tags.bottom - parseFloat(border.paddingTop)),
        Math.abs(footer.left - (frame.left + parseFloat(border.borderLeftWidth))),
        Math.abs(footer.right - (frame.right - parseFloat(border.borderRightWidth))),
        Math.abs(footer.bottom - (frame.bottom - parseFloat(border.borderBottomWidth))),
      ];
    })))).toBeLessThanOrEqual(0.5);
  }

  await page.setViewportSize({ width: 2400, height: 900 });
  await rowDetail.click();
  await expect(rowDetail).toBeChecked();
  await expectConnectedBranches();
  await expectSharedAppearance();
  const table = timeline.getByRole("table", { name: "Timeline items" });
  const timeHeader = table.getByRole("columnheader", { name: "Time", exact: true });
  const authorHeader = table.getByRole("columnheader", { name: "Author", exact: true });
  const relativeTime = flaggedItem.getByRole("cell").nth(1).getByRole("button");
  await expect(table.locator("#timeline-item-email [data-timeline-type-icon] + span")).toHaveText("Email");
  await expect(timeHeader).toHaveCSS("width", "112px");
  expect(await authorHeader.evaluate(cell => cell.getBoundingClientRect().width)).toBeCloseTo(120, 1);
  await expect.poll(() => table.evaluate((node) => {
    const parent = node.parentElement!;
    return Math.abs(parent.clientWidth - node.getBoundingClientRect().width);
  })).toBeLessThanOrEqual(0.5);
  await flaggedItem.getByRole("cell").nth(2).click();
  await expect(flaggedItem.getByRole("button", { name: "Collapse Email details" })).toBeVisible();
  await expect.poll(() => table.locator("[data-timeline-card]").evaluate((card) => {
    const cell = card.closest("td")!;
    const style = getComputedStyle(cell);
    return Math.abs(cell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - card.getBoundingClientRect().width);
  })).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(emailIcon).toBeVisible();
  await expect(timeHeader).toHaveCSS("width", "96px");
  await expect(relativeTime).toHaveText("29 minutes ago");
  expect(await relativeTime.evaluate(button => button.scrollWidth - button.clientWidth)).toBeLessThanOrEqual(1);
  await expect.poll(() => timeline.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectSharedAppearance();

  const controls = page.getByRole("button", { name: "Timeline controls" });
  await controls.click();
  await sortControl.click();
  await page.getByRole("menuitem", { name: "Newest recorded first", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sort Newest recorded first", exact: true })).toBeVisible();
  await compactDetail.click();
  await expect(compactDetail).toBeChecked();
  await expect(table).toHaveCount(0);
});

for (const { entity, path } of [
  { entity: "Case", path: "/cases/CAS-0000001" },
  { entity: "Task", path: "/tasks/TSK-0000001" },
]) {
  test(`the narrow ${entity} detail and AI assistant float over each other`, async ({ page }) => {
    await installProductionApiMocks(page);
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto(path);

    const assistant = page.getByRole("region", { name: "AI Assistant pane", exact: true });
    const detail = page.getByRole("region", { name: `${entity} detail`, exact: true });
    const rail = page.getByRole("separator", { name: "Resize assistant pane" });
    const timeline = page.getByLabel(`${entity.toLowerCase()} timeline content`);
    await expect(timeline).toBeVisible();
    await expect(rail).toHaveCount(0);
    await expect.poll(() => paneScale(assistant)).toBeCloseTo(0.98, 2);
    await expect.poll(() => paneScale(detail)).toBeCloseTo(1, 2);

    const timelineWidth = await detail.evaluate((element) => element.clientWidth);
    await expect(assistant.getByRole("textbox", { name: /Ask me anything/ })).toHaveCount(0);
    await activateFloatingPane(assistant, "left");
    await expect.poll(() => paneScale(assistant)).toBeCloseTo(1, 2);
    await expect.poll(() => paneScale(detail)).toBeCloseTo(0.98, 2);
    expect(await detail.evaluate((element) => element.clientWidth)).toBe(timelineWidth);
    await activateFloatingPane(detail, "right");
    await expect.poll(() => paneScale(detail)).toBeCloseTo(1, 2);

    await paneActivator(assistant).focus();
    await expect.poll(() => paneScale(assistant)).toBeCloseTo(0.98, 2);
    await page.keyboard.press("Enter");
    await expect(assistant).toBeFocused();
    await expect.poll(() => paneScale(assistant)).toBeCloseTo(1, 2);
    await page.setViewportSize({ width: 800, height: 900 });
    await expect(assistant).toBeVisible();
    await expect(detail).toBeVisible();

    await page.setViewportSize({ width: 1600, height: 900 });
    await expect(rail).toBeVisible();
    await expect(assistant).toHaveCount(0);
    await expect(timeline).toBeVisible();

    await page.setViewportSize({ width: 700, height: 900 });
    await page.reload();
    await expect(timeline).toBeVisible();
    await expect(assistant).toHaveCount(0);
    await expect(rail).toHaveCount(0);
  });
}

for (const queue of floatingQueues) {
  const { entity, resource, sample, prefix } = queue;
  test(`the ${resource} preview stays in front until the mouse visits it and returns to the list`, async ({ page }) => {
    await installFloatingQueueMocks(page, queue);
    await page.setViewportSize({ width: 920, height: 700 });
    await page.goto(`/${resource}`);
    const list = page.getByRole("region", { name: `${entity} list`, exact: true });
    const detail = page.getByRole("region", { name: `${entity} detail`, exact: true });
    const row = list.getByRole("link", { name: new RegExp(sample.title) });
    // Click where the list will still be exposed after the preview opens.
    await row.click({ position: { x: 32, y: 40 } });
    await expect(detail).toBeFocused();
    await page.waitForTimeout(1300);
    await expect(paneActivator(list)).toBeVisible();

    await detail.hover();
    await paneActivator(list).hover({ position: { x: 30, y: 100 } });
    await expect(paneActivator(detail)).toBeVisible();
  });

  test(`the ${resource} queue fits at the minimum split width`, async ({ page }) => {
    const title = `${sample.title}: ${"long-title".repeat(12)}`;
    const assignee = "on-call-investigator-with-a-long-username";
    const tags = ["needs-review", "tag-with-an-unbroken-identifier".repeat(3), "follow-up"];
    await installFloatingQueueMocks(page, {
      ...queue, sample: { ...sample, title, tags, assignee },
    });
    await page.emulateMedia({ colorScheme: resource === "cases" ? "light" : "dark" });
    await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-width", "320"));
    await page.setViewportSize({ width: 1372, height: 900 });
    await page.goto(`/${resource}`);

    const link = page.getByRole("link", { name: new RegExp(sample.title) });
    const rail = page.getByRole("separator", { name: `Resize ${entity.toLowerCase()} list` });
    await expect(rail).toHaveAttribute("aria-valuenow", "320");
    const scrollArea = page.getByRole("checkbox", { name: `Select visible ${resource}` })
      .locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' overflow-auto ')][1]");
    const status = link.locator('[data-queue-indicator="status"]');
    const priority = link.locator('[data-queue-indicator="priority"]');
    await expect(status).toHaveText(resource === "tasks" ? "TDO" : "NEW", { useInnerText: true });
    await expect(priority).toHaveText("P4", { useInnerText: true });
    await expect(link.getByTitle(title, { exact: true })).toBeVisible();
    await expect(link.getByTitle(assignee, { exact: true })).toBeVisible();
    await expect(link.getByTitle(/^2026-01-01/)).toBeVisible();
    const rowCheckbox = page.getByRole("checkbox", { name: `Select ${sample.human_id}` });
    await rowCheckbox.press("Space");
    await expect(rowCheckbox).toBeChecked();
    await rowCheckbox.press("Space");
    await expect(rowCheckbox).not.toBeChecked();

    const expectQueueToFit = async () => {
      await expect.poll(() => scrollArea.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      const cardBounds = (await link.boundingBox())!;
      for (const item of [status, priority]) {
        const bounds = (await item.boundingBox({ timeout: 5000 }))!;
        expect(bounds.x + bounds.width).toBeLessThan(cardBounds.x + cardBounds.width);
      }
    };

    await expectQueueToFit();
    const lastTagAction = link.getByRole("button", { name: "Include follow-up", exact: true });
    const lastTagBounds = (await lastTagAction.boundingBox({ timeout: 5000 }))!;
    const cardBounds = (await link.boundingBox())!;
    expect(lastTagBounds.x + lastTagBounds.width).toBeLessThan(cardBounds.x + cardBounds.width);

    for (const width of [360, 800, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      if (width === 1920) await rail.press("End");
      await expectQueueToFit();
    }
  });

  test(`the ${resource} placeholder logo fits the exposed strip only in floating mode`, async ({ page }) => {
    await installFloatingQueueMocks(page, queue);
    await page.setViewportSize({ width: 1131, height: 1253 });
    await page.goto(`/${resource}`);

    const list = page.getByRole("region", { name: `${entity} list`, exact: true });
    const detail = page.getByRole("region", { name: `${entity} detail`, exact: true });
    const logo = page.getByRole("img", { name: "Intercept Logo" });
    for (const viewport of [{ width: 1131, height: 1253 }, { width: 800, height: 480 }]) {
      await page.setViewportSize(viewport);
      await expect(logo).toHaveCSS("rotate", "90deg");
      await expect.poll(async () => {
        const [image, queuePane, detailPane] = await Promise.all([
          logo.boundingBox(), list.boundingBox(), detail.boundingBox(),
        ]);
        return !!(image && queuePane && detailPane && image.height > image.width &&
          image.x > queuePane.x + queuePane.width && image.x + image.width < detailPane.x + detailPane.width &&
          image.y > detailPane.y && image.y + image.height < detailPane.y + detailPane.height);
      }).toBe(true);
    }

    await page.setViewportSize({ width: 1920, height: 900 });
    await expect(logo).toHaveCSS("rotate", "none");
    await page.setViewportSize({ width: 700, height: 900 });
    await expect(logo).toHaveCount(0);
  });

  test(`narrow ${resource} view keeps the queue and detail reachable`, async ({ page }) => {
    const second = await installFloatingQueueMocks(page, queue);
    const timeline = page.getByLabel(`${entity.toLowerCase()} timeline content`);
    const itemLinks = page.locator(`a[href^="/${resource}/${prefix}-"]`);
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto(`/${resource}?sort_by=updated_at`);

    const list = page.getByRole("region", { name: `${entity} list`, exact: true });
    const detail = page.getByRole("region", { name: `${entity} detail`, exact: true });
    const placeholder = detail.getByRole("img", { name: "Intercept Logo" });
    await expect(placeholder).toBeVisible();
    await expect.poll(() => paneScale(detail)).toBeCloseTo(0.98, 2);
    await expect.poll(() => paneScale(list)).toBeCloseTo(1, 2);
    const placeholderBounds = (await detail.boundingBox())!;
    await detail.hover({ position: { x: placeholderBounds.width - 30, y: 100 } });
    expect(await paneScale(detail)).toBeCloseTo(0.98, 2);
    const initialQueue = (await list.elementHandle())!;
    const dimensions = await list.evaluate((node) => [node.clientWidth, node.clientHeight]);

    await itemLinks.first().click();
    await expect(detail).toBeFocused();
    await expect.poll(() => paneScale(list)).toBeCloseTo(0.98, 2);
    await expect(placeholder).toHaveCount(0);
    expect(await list.evaluate((node, initial) => node === initial, initialQueue)).toBe(true);
    expect(await list.evaluate((node) => [node.clientWidth, node.clientHeight])).toEqual(dimensions);
    await initialQueue.dispose();

    // Clicking either exposed edge brings that pane forward immediately.
    await activateFloatingPane(list, "left");
    await expect.poll(() => paneScale(list)).toBeCloseTo(1, 2);
    await expect.poll(() => paneScale(detail)).toBeCloseTo(0.98, 2);
    await activateFloatingPane(detail, "right");
    await expect.poll(() => paneScale(detail)).toBeCloseTo(1, 2);

    await paneActivator(list).press("Space");
    await expect(list).toBeFocused();
    await list.getByRole("link", { name: new RegExp(second.title) }).focus();
    await expect.poll(() => paneScale(list)).toBeCloseTo(1, 2);
    await page.keyboard.press("Enter");
    const previewPath = resource === "alerts" ? `/alerts/${second.human_id}` : `/${resource}`;
    await expect(page).toHaveURL((url) => url.pathname === previewPath && url.searchParams.get("sort_by") === "updated_at");
    await expect(detail).toBeFocused();
    await expect(detail.getByRole("heading", { name: second.title, exact: true })).toBeVisible();

    await page.setViewportSize({ width: 800, height: 900 });
    await expect(list).toBeVisible();
    await expect(detail).toBeVisible();

    if (resource !== "alerts") {
      // The floating preview doesn't replace the full-detail route.
      await detail.getByRole("button", { name: `View ${entity}`, exact: true }).click();
      await expect(page).toHaveURL((url) => url.pathname === `/${resource}/${second.human_id}`);
      await page.goto(`/${resource}`);
      await itemLinks.first().dblclick();
      await expect(page).toHaveURL((url) => url.pathname === `/${resource}/${sample.human_id}`);
      await page.setViewportSize({ width: 700, height: 900 });
      await page.goto(`/${resource}`);
      await itemLinks.first().click();
      await expect(page).toHaveURL((url) => url.pathname === `/${resource}/${sample.human_id}`);
      await expect(timeline).toBeVisible();
      await expect(list).toHaveCount(0);
      return;
    }

    await page.setViewportSize({ width: 700, height: 900 });
    await expect(list).toHaveCount(0);
    await expect(itemLinks).toHaveCount(0);
    await expect(timeline).toBeVisible();

    await page.setViewportSize({ width: 1920, height: 900 });
    await expect(itemLinks.first()).toBeVisible();
    await expect(timeline).toBeVisible();
    await expect(list).toHaveCount(0);
  });

  test(`the narrow ${resource} overlay can bring the selection summary and list to the front`, async ({ page }) => {
    await installFloatingQueueMocks(page, queue);
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto(`/${resource}`);
    await page.getByRole("checkbox", { name: `Select visible ${resource}` }).press("Space");
    const list = page.getByRole("region", { name: `${entity} list`, exact: true });
    const summary = page.getByRole("region", { name: "Selection summary" });
    await list.getByRole("button", { name: "Review selection" }).click();
    await expect(page.getByRole("region", { name: `${entity} detail`, exact: true })).toBeFocused();
    await expect(summary.getByRole("heading")).toHaveText(`2 ${resource} selected`);
    await summary.getByRole("button", { name: "Back to list" }).click();
    await expect(list).toBeFocused();
    await expect(list.getByRole("checkbox", { name: `Select visible ${resource}` })).toBeChecked();
  });
}

test.describe("floating queue on touch", () => {
  test.use({ hasTouch: true });

  test("the exposed case queue edge brings the list back", async ({ page }) => {
    await installFloatingQueueMocks(page, floatingQueues[1]);
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto("/cases");
    await page.getByRole("link", { name: new RegExp(sampleCase.title) }).tap();
    const list = page.getByRole("region", { name: "Case list", exact: true });
    await expect.poll(() => paneScale(list)).toBeCloseTo(0.98, 2);
    await paneActivator(list).tap({ position: { x: 30, y: 100 } });
    await expect.poll(() => paneScale(list)).toBeCloseTo(1, 2);
  });
});

test("alert Bulk Action sends one update with status, assignee, suggested tag and note", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.route("**/api/v1/features", (route) => route.fulfill(jsonResponse({
    case_closure_recommended_tags: ["Reviewed"],
  })));
  const updates: unknown[] = [];
  await page.route("**/api/v1/alerts/bulk-actions", async (route) => {
    updates.push(route.request().postDataJSON());
    await route.fulfill(jsonResponse({ updated_count: 2, updated_alerts: [sampleAlert, secondAlert] }));
  });
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/alerts");
  await page.getByRole("checkbox", { name: "Select visible alerts" }).press("Space");
  const summary = page.getByRole("region", { name: "Selection summary" });
  await expect(summary.getByRole("heading")).toHaveText("2 alerts selected");
  await expect(summary.getByRole("listitem").filter({ hasText: "ALT-0000002" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Duplicate", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bulk", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Bulk Action" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await expect(apply).toBeDisabled();
  await dialog.getByRole("combobox").filter({ hasText: "No status selected" }).click({ timeout: 5000 });
  const statuses = page.getByRole("listbox");
  await expect(statuses.getByRole("option", { name: "Closed (Duplicate)" })).toHaveCount(0);
  for (const label of ["New", "In Progress", "Escalated", "Closed (Benign Positive)"]) {
    await expect(statuses.getByRole("option", { name: label, exact: true }).locator("svg[aria-hidden=true]")).toHaveCount(1);
  }
  await statuses.getByRole("option", { name: "Closed (Benign Positive)" }).click({ timeout: 5000 });
  await dialog.getByRole("combobox").filter({ hasText: "No assignee selected" }).click({ timeout: 5000 });
  await page.getByRole("option", { name: "Assign to me" }).click({ timeout: 5000 });
  await dialog.getByRole("button", { name: "Reviewed", exact: true }).click({ timeout: 5000 });
  await expect(dialog.getByRole("button", { name: "Reviewed", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Reviewed" })).toHaveCount(0);
  await dialog.getByText("Reviewed", { exact: true }).filter({ visible: true }).click();
  await expect(dialog.getByRole("button", { name: "Remove Reviewed" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search", exact: true })).toHaveCount(0);
  await dialog.getByRole("textbox", { name: "Analyst note" }).fill("  Reviewed both alerts.  ");
  await apply.click();

  await expect(dialog).toHaveCount(0);
  expect(updates).toEqual([{
    action: "update",
    alert_ids: [1, 2],
    status: "CLOSED_BP",
    assignee: "admin",
    tags: ["Reviewed"],
    note: "Reviewed both alerts.",
  }]);
});

test("read-only alert tags can open universal search", async ({ page }) => {
  await installProductionApiMocks(page);
  const session = apiResponse("/api/v1/auth/session") as { user: typeof adminUser };
  await page.route("**/api/v1/auth/session", (route) => route.fulfill(jsonResponse({
    ...session,
    user: { ...adminUser, role: "AUDITOR" },
  })));
  await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, (route) => route.fulfill(jsonResponse({
    ...sampleAlert,
    tags: ["phishing"],
  })));

  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/alerts/ALT-0000001");
  const detail = page.getByLabel("alert timeline content");
  await expect(detail.getByRole("button", { name: "Remove phishing" })).toHaveCount(0);
  await detail.getByRole("link", { name: "phishing", exact: true }).click({ timeout: 5000 });

  await expect(page.getByRole("textbox", { name: "Search", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove phishing" })).toBeVisible();
});

for (const { resource, singular, sample, buttonLabel, status, forbiddenStatus } of [
  { resource: "cases", singular: "case", sample: sampleCase, buttonLabel: "Closed", status: "CLOSED", forbiddenStatus: "Done" },
  { resource: "tasks", singular: "task", sample: sampleTask, buttonLabel: "Done", status: "DONE", forbiddenStatus: "Closed" },
] as const) {
  test(`${resource} share Bulk Action and replace the previous detail with a selection summary`, async ({ page }) => {
    await installProductionApiMocks(page);
    const prefix = sample.human_id.slice(0, 3);
    const second = { ...sample, id: 2, human_id: `${prefix}-0000002`, title: `Second ${singular}` };
    const previous = { ...sample, id: 3, human_id: `${prefix}-0000003`, title: `Previously opened ${singular}` };
    await page.route(`**/api/v1/${resource}?**`, (route) => route.fulfill(jsonResponse({
      ...emptyPage, items: [sample, second, previous], pages: 1, total: 3,
    })));
    await page.route(`**/api/v1/${resource}/3**`, (route) => route.fulfill(jsonResponse(previous)));
    const updates: unknown[] = [];
    await page.route(`**/api/v1/${resource}/bulk-actions`, async (route) => {
      updates.push(route.request().postDataJSON());
      await route.fulfill(jsonResponse({ updated_count: 2 }));
    });
    await page.setViewportSize({ width: 1920, height: 1000 });
    await page.goto(`/${resource}`);
    await page.getByRole("link", { name: new RegExp(previous.title) }).click();
    const detail = page.getByLabel(`${singular} timeline content`);
    await expect(detail).toBeVisible();

    await page.getByRole("checkbox", { name: `Select ${sample.human_id}` }).press("Space");
    await page.getByRole("checkbox", { name: `Select ${second.human_id}` }).press("Space");
    const summary = page.getByRole("region", { name: "Selection summary" });
    await expect(summary.getByRole("heading")).toHaveText(`2 ${resource} selected`);
    await expect(summary.getByRole("listitem").filter({ hasText: sample.human_id })).toBeVisible();
    await expect(summary.getByRole("listitem").filter({ hasText: second.human_id })).toBeVisible();
    await expect(summary.getByText(previous.human_id)).toHaveCount(0);
    await expect(detail).toHaveCount(0);

    await summary.getByRole("button", { name: `Deselect ${second.human_id}` }).click();
    await expect(summary).toHaveCount(0);
    await expect(detail).toBeVisible();
    await page.getByRole("checkbox", { name: `Select ${second.human_id}` }).press("Space");
    await summary.getByRole("button", { name: "Bulk Action" }).click();
    const dialog = page.getByRole("dialog", { name: "Bulk Action" });
    await dialog.getByRole("combobox").filter({ hasText: "No status selected" }).click();
    await expect(page.getByRole("option", { name: forbiddenStatus, exact: true })).toHaveCount(0);
    await page.getByRole("option", { name: buttonLabel, exact: true }).click();
    if (resource === "cases") await expect(dialog.getByText(/closes open linked alerts as Unresolved/)).toBeVisible();
    await dialog.getByRole("combobox").filter({ hasText: "No assignee selected" }).click();
    await page.getByRole("option", { name: "Assign to me" }).click();
    await dialog.getByRole("button", { name: "Resolved", exact: true }).click();
    await dialog.getByRole("textbox", { name: "Analyst note" }).fill("Reviewed as a group");
    await dialog.getByRole("button", { name: "Apply" }).click();

    await expect(summary).toHaveCount(0);
    await expect(detail).toBeVisible();
    expect(updates).toEqual([{
      entity_ids: [sample.id, second.id], status, assignee: "admin", tags: ["Resolved"], note: "Reviewed as a group",
    }]);
  });
}

test("the shared selection summary keeps checked tasks across pages and works on mobile", async ({ page }) => {
  await installProductionApiMocks(page);
  const second = { ...sampleTask, id: 2, human_id: "TSK-0000002", title: "Task on page two" };
  await page.route("**/api/v1/tasks?**", (route) => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get("page")) || 1;
    return route.fulfill(jsonResponse({
      ...emptyPage, items: [pageNumber === 2 ? second : sampleTask], page: pageNumber, pages: 2, total: 2,
    }));
  });
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto("/tasks");
  await page.getByRole("checkbox", { name: `Select ${sampleTask.human_id}` }).press("Space");
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.getByRole("checkbox", { name: `Select ${second.human_id}` }).press("Space");
  await page.getByRole("button", { name: "Review selection" }).click();
  const summary = page.getByRole("region", { name: "Selection summary" });
  await expect(summary.getByRole("heading")).toHaveText("2 tasks selected");
  await expect(summary.getByText(sampleTask.title)).toBeVisible();
  await expect(summary.getByText(second.title)).toBeVisible();
  await summary.getByRole("button", { name: "Back to list" }).click();
  await expect(page.getByRole("checkbox", { name: `Select ${second.human_id}` })).toBeChecked();
});

test("MCP consent keeps its capability out of request URLs and posts FastMCP fields", async ({ page, baseURL }) => {
  const consentContext = {
    transaction_id: "transaction-123",
    csrf_token: "csrf-456",
    client_name: "Claude Desktop",
    client_id: "client-789",
    client_uri: "https://claude.ai/",
    redirect_uri: "http://127.0.0.1:6274/oauth/callback",
    scopes: ["mcp:access"],
    verified_domain: null,
  };
  let contextRequest:
    | { url: string; body: unknown; cookieHeader: string | null }
    | undefined;
  let consentDecision: Record<string, string> | undefined;

  if (!baseURL) throw new Error("Playwright baseURL is required");
  await page.context().addCookies([
    { name: "intercept_session", value: "existing-session", url: baseURL },
    { name: "XSRF-TOKEN", value: "app-csrf-token", url: baseURL },
  ]);

  await page.route("**/api/v1/auth/session", async (route) => {
    await route.fulfill(jsonResponse({ detail: "Not authenticated" }, 401));
  });
  await page.route("**/api/v1/mcp/oauth/consent/oidc", async (route) => {
    const request = route.request();
    contextRequest = {
      url: request.url(),
      body: request.postDataJSON(),
      cookieHeader: await request.headerValue("cookie"),
    };
    await route.fulfill(jsonResponse(consentContext));
  });
  await page.route(/^https?:\/\/[^/]+\/mcp\/consent$/, async (route) => {
    consentDecision = Object.fromEntries(
      new URLSearchParams(route.request().postData() ?? ""),
    );
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: {
        "Cache-Control": "no-store",
      },
      body: "<!doctype html><title>Consent forwarded</title><p>Consent forwarded</p>",
    });
  });

  const response = await page.goto(
    "/oauth/mcp/consent#txn_id=transaction-123&csrf_token=csrf-456",
    { waitUntil: "domcontentloaded" },
  );

  expect(response?.status()).toBeLessThan(400);
  await expect(
    page.getByRole("heading", { name: "Authorize MCP access" }),
  ).toBeVisible();
  await expect(page.getByText("Claude Desktop wants to connect")).toBeVisible();
  await expect(page.getByText(consentContext.redirect_uri).first()).toBeVisible();

  expect(contextRequest).toEqual({
    url: expect.stringMatching(/\/api\/v1\/mcp\/oauth\/consent\/oidc$/),
    body: { transaction_id: "transaction-123", csrf_token: "csrf-456" },
    cookieHeader: null,
  });

  await page.getByRole("button", { name: "Authorize" }).click();
  await expect(page.getByText("Consent forwarded")).toBeVisible();

  expect(consentDecision).toEqual({
    txn_id: "transaction-123",
    csrf_token: "csrf-456",
    submit: "true",
    action: "approve",
  });
});

test("profile positions triage and context independently on alert details", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.emulateMedia({ colorScheme: "dark" });
  await installProductionApiMocks(page);
  await page.route(/\/api\/v1\/alerts\/[12](?:\?|$)/, (route) => {
    const alert = new URL(route.request().url()).pathname.endsWith("/1") ? sampleAlert : secondAlert;
    return route.fulfill(jsonResponse({
      ...alert,
      context: { items: [{ id: 17, body: "Scheduled maintenance is in progress.", author: "admin" }] },
      triage_recommendation: {
        id: alert.id, alert_id: alert.id, created_at: now, created_by: "tidemark_ai",
        status: "PENDING", disposition: "NEEDS_INVESTIGATION", confidence: 0.8,
        reasoning_bullets: ["Compare the alert with the maintenance window."],
      },
    }));
  });

  const settings = page.locator("#profile-alert-detail-layout");
  const triageSetting = settings.getByRole("combobox", { name: "AI Triage Recommendation" });
  const contextSetting = settings.getByRole("combobox", { name: "Analyst Context" });
  const openSettings = async () => {
    await page.goto("/profile");
    await page.getByRole("button", { name: "Alert Detail Layout", exact: true }).click();
  };
  const select = (control: Locator, position: string) => control.selectOption({ label: position });
  const expectPlacement = async (
    alert: typeof sampleAlert,
    triagePosition: "before" | "embed" | "after",
    contextPosition: "before" | "embed" | "after",
  ) => {
    const timeline = page.getByLabel("alert timeline content");
    const info = timeline.getByRole("heading", { name: alert.title, exact: true }).locator("..");
    await expect(info.getByRole("region", { name: "Description" })).toBeVisible();
    const checkPanel = async (name: string, position: "before" | "embed" | "after") => {
      const panel = timeline.getByRole("region", { name, exact: true });
      await expect(panel).toHaveCount(1);
      await expect(panel).toBeVisible();
      await expect(info.getByRole("region", { name, exact: true })).toHaveCount(position === "embed" ? 1 : 0);
      await expect(panel).toHaveCSS("box-shadow", "none");

      if (position !== "embed") {
        await expect(panel).toHaveCSS("border-left-width", "1px");
        await expect(panel).toHaveCSS("border-right-width", "1px");
        await expect(panel).toHaveCSS("border-bottom-width", "1px");
        const neutralBorder = await info.evaluate((element) => getComputedStyle(element).borderLeftColor);
        await expect(panel).toHaveCSS("border-left-color", neutralBorder);
        const infoBounds = (await info.boundingBox())!;
        const panelBounds = (await panel.boundingBox())!;
        if (position === "before") {
          expect(panelBounds.y + panelBounds.height).toBeLessThan(infoBounds.y);
        } else {
          expect(panelBounds.y).toBeGreaterThan(infoBounds.y + infoBounds.height);
        }
      } else {
        await expect(panel).toHaveCSS("border-left-width", "0px");
      }
    };
    await checkPanel("AI Triage Recommendation", triagePosition);
    await checkPanel("Analyst Context", contextPosition);
  };
  const timeline = page.getByLabel("alert timeline content");
  const triage = timeline.getByRole("region", { name: "AI Triage Recommendation", exact: true });
  const context = timeline.getByRole("region", { name: "Analyst Context", exact: true });
  const checkCollapse = async () => {
    const panels = [
      {
        panel: triage,
        name: "triage recommendation",
        details: triage.getByRole("button", { name: /^Reasoning/ }),
        summary: triage.getByRole("group", { name: "Recommendation preview" }),
      },
      {
        panel: context,
        name: "analyst context",
        details: context.getByText("Global", { exact: true }),
        summary: context.getByText("Scheduled maintenance is in progress.", { exact: true }),
      },
    ];
    for (const { panel, name, details, summary } of panels) {
      const expand = panel.getByRole("button", { name: `Expand ${name}` });
      const collapse = panel.getByRole("button", { name: `Collapse ${name}` });
      await expect(expand).toHaveAttribute("aria-expanded", "false");
      await expect(details).toBeHidden();
      await expect(summary).toBeVisible();
      await expand.click();
      await expect(collapse).toHaveAttribute("aria-expanded", "true");
      await expect(details).toBeVisible();
      await collapse.click();
      await expect(expand).toHaveAttribute("aria-expanded", "false");
      await expect(details).toBeHidden();
      await expect(summary).toBeVisible();
    }
  };

  await openSettings();
  await expect(triageSetting).toHaveValue("embed");
  await expect(contextSetting).toHaveValue("embed");
  await select(triageSetting, "Before");
  await expect(contextSetting).toHaveValue("embed");
  await select(contextSetting, "After");

  await page.goto(`/alerts/${sampleAlert.human_id}`);
  await expectPlacement(sampleAlert, "before", "after");
  await checkCollapse();
  await page.reload();
  await expectPlacement(sampleAlert, "before", "after");
  await page.getByRole("link", { name: new RegExp(secondAlert.title) }).click();
  await expectPlacement(secondAlert, "before", "after");

  await openSettings();
  await expect(triageSetting).toHaveValue("before");
  await expect(contextSetting).toHaveValue("after");
  await select(triageSetting, "After");
  await select(contextSetting, "Before");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`/alerts/${sampleAlert.human_id}`);
  await expectPlacement(sampleAlert, "after", "before");
  await checkCollapse();

  const otherAccount = await page.context().newPage();
  await installProductionApiMocks(otherAccount);
  await otherAccount.route("**/api/v1/auth/session", (route) => route.fulfill(jsonResponse({
    ...apiResponse("/api/v1/auth/session") as Record<string, unknown>,
    user: { ...adminUser, id: "second-user-id", username: "another-analyst" },
  })));
  await otherAccount.goto("/profile");
  const otherSettings = otherAccount.locator("#profile-alert-detail-layout");
  await expect(otherSettings.getByRole("combobox", { name: "AI Triage Recommendation" })).toHaveValue("embed");
  await expect(otherSettings.getByRole("combobox", { name: "Analyst Context" })).toHaveValue("embed");
  await otherAccount.close();

  await openSettings();
  await select(triageSetting, "Before");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/alerts/${sampleAlert.human_id}`);
  await expectPlacement(sampleAlert, "before", "before");
  const triageBounds = (await triage.boundingBox())!;
  const contextBounds = (await context.boundingBox())!;
  expect(triageBounds.y + triageBounds.height).toBeLessThan(contextBounds.y);
  await checkCollapse();

  await page.setViewportSize({ width: 1920, height: 1000 });
  await openSettings();
  await select(triageSetting, "Embed");
  await select(contextSetting, "Embed");
  await page.goto(`/alerts/${sampleAlert.human_id}`);
  await expectPlacement(sampleAlert, "embed", "embed");
});

test("User Interface settings update queue and Shared Filter badges", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.setViewportSize({ width: 1440, height: 1200 });
  const key = "sidebar.badge_counts";
  let settings = {
    include_assigned: false,
    alerts: ["NEW", "IN_PROGRESS"],
    cases: ["NEW", "IN_PROGRESS"],
    tasks: ["TODO", "IN_PROGRESS"],
  };
  const setting = () => ({
    id: 24,
    key,
    value: JSON.stringify(settings),
    value_type: "JSON",
    category: "user_interface",
    local_only: false,
    source: "database",
  });
  const pin = {
    id: "overdue-cases",
    name: "Overdue cases",
    queue: "cases",
    scope: "organization",
    navigation_icon: "Bookmark",
    navigation_position: 0,
    filters: { date_range: { start: "-365d", end: "-3d", preset: "custom" } },
  };

  await page.route("**/api/v1/admin/settings", (route) => route.fulfill(jsonResponse([setting()])));
  await page.route(`**/api/v1/admin/settings/${key}`, (route) => {
    expect(route.request().method()).toBe("PUT");
    settings = JSON.parse(route.request().postDataJSON().value);
    return route.fulfill(jsonResponse(setting()));
  });
  await page.route("**/api/v1/dashboard/sidebar-badge-counts", (route) => route.fulfill(jsonResponse({
    settings,
    cases: { open: 20, unassigned: 4, count: settings.include_assigned ? 20 : 4 },
    pinned_shared_filters: [{
      filter: pin,
      counts: { open: 5, unassigned: 0, count: settings.include_assigned ? 5 : 0 },
    }],
  })));

  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "User Interface", exact: true })).toBeVisible();
  const section = page.locator("#sidebar-badge-settings");
  const assigned = section.getByRole("checkbox", { name: "Include assigned items" });
  const inProgress = section.getByRole("group", { name: "Cases" }).getByRole("checkbox", { name: "In Progress" });
  const save = section.getByRole("button", { name: "Save Sidebar Badges" });
  const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Overdue cases", exact: true }) });
  const casesLink = nav.getByRole("link", { name: "Cases", exact: true });
  const pinLink = nav.getByRole("link", { name: "Overdue cases", exact: true });
  await expect(casesLink).toHaveText("4");
  await expect(pinLink).toHaveText("");
  await expect(save).toBeDisabled();
  await section.getByText("Include assigned items", { exact: true }).click();
  await section.getByRole("group", { name: "Cases" }).getByText("In Progress", { exact: true }).click();
  await expect(assigned).toBeChecked();
  await expect(inProgress).not.toBeChecked();
  await save.click();

  await expect(casesLink).toHaveText("20");
  await expect(pinLink).toHaveText("5");
  expect(settings).toMatchObject({ include_assigned: true, cases: ["NEW"] });

  await page.reload();
  await expect(assigned).toBeChecked();
  await expect(inProgress).not.toBeChecked();
  await expect(pinLink).toHaveText("5");

  for (const width of [390, 768, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(save).toBeVisible();
    await expect.poll(() => section.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
});

test("Shared Filters stay with their queues when reordered and moved into navigation menus", async ({ page, context }) => {
  await installProductionApiMocks(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 1200 });
  const filter = {
    id: "89330fd9-d93c-49b0-965d-27ab90ca35a8",
    name: "Identity queue",
    queue: "alerts",
    scope: "organization",
    filters: { include_tags: ["identity"], status: ["NEW", "IN_PROGRESS"] },
    navigation_icon: null as string | null,
    navigation_position: null as number | null,
  };
  const existingPin = {
    ...filter,
    id: "65b68b30-bac7-4bc2-a87c-f034b170cbaa",
    name: "Malware queue",
    navigation_icon: "Shield",
    navigation_position: 0,
  };
  const personal = { ...filter, id: "personal", name: "Personal queue", scope: "personal" };
  const firstCase = { ...existingPin, id: "first-case", name: "Priority cases", queue: "cases", navigation_icon: "NotebookPen" };
  const secondCase = { ...firstCase, id: "second-case", name: "Review cases", navigation_position: 1 };
  const task = { ...existingPin, id: "first-task", name: "Review tasks", queue: "tasks", navigation_icon: "SquareCheck", filters: { status: ["TODO"] } };
  let memberSocket: WebSocketRoute | undefined;
  const notifyMember = () => memberSocket?.send(JSON.stringify({
    type: "event",
    payload: { entity_type: "saved_filter_navigation", entity_id: 0, event_type: "saved_filter_navigation_updated" },
  }));
  const dashboardResponse = () => ({
    alerts: { open: 4, unassigned: 3 },
    cases: { open: 8, unassigned: 5 },
    tasks: { open: 4, unassigned: 2 },
    pinned_shared_filters: [existingPin, filter, firstCase, secondCase, task]
      .filter((entry) => entry.navigation_position !== null)
      .sort((a, b) => a.queue.localeCompare(b.queue) || a.navigation_position! - b.navigation_position!)
      .map((entry) => ({ filter: entry, counts: { open: 2, unassigned: 1 } })),
  });

  await page.route(/\/api\/v1\/saved-filters\?queue=alerts$/, (route) => route.fulfill(jsonResponse([filter, existingPin, personal])));
  await page.route("**/api/v1/saved-filters?queue=cases", (route) => route.fulfill(jsonResponse([firstCase, secondCase])));
  await page.route("**/api/v1/saved-filters?queue=tasks", (route) => route.fulfill(jsonResponse([task])));
  await page.route(`**/api/v1/saved-filters/${filter.id}/navigation`, (route) => {
    expect(route.request().method()).toBe("PUT");
    filter.navigation_icon = route.request().postDataJSON().icon_name;
    filter.navigation_position = filter.navigation_icon ? 1 : null;
    notifyMember();
    return route.fulfill(jsonResponse(filter));
  });
  await page.route("**/api/v1/saved-filters/navigation/order?queue=alerts", (route) => {
    expect(route.request().postDataJSON()).toEqual({ filter_ids: [filter.id, existingPin.id] });
    filter.navigation_position = 0;
    existingPin.navigation_position = 1;
    notifyMember();
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/saved-filters/navigation/order?queue=cases", (route) => {
    expect(route.request().postDataJSON()).toEqual({ filter_ids: [secondCase.id, firstCase.id] });
    secondCase.navigation_position = 0;
    firstCase.navigation_position = 1;
    notifyMember();
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/dashboard/sidebar-badge-counts", (route) => route.fulfill(jsonResponse(dashboardResponse())));
  await page.route(/\/api\/v1\/alerts\?/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    const scoped = params.getAll("include_tags").includes("identity");
    const items = scoped ? [sampleAlert] : [sampleAlert, secondAlert];
    return route.fulfill(jsonResponse({ ...emptyPage, items, total: items.length, pages: 1 }));
  });

  const memberPage = await context.newPage();
  await memberPage.setViewportSize({ width: 390, height: 844 });
  await installProductionApiMocks(memberPage, false);
  await memberPage.routeWebSocket("**/api/v1/ws", (ws) => { memberSocket = ws; });
  const session = apiResponse("/api/v1/auth/session") as { user: typeof adminUser };
  await memberPage.route("**/api/v1/auth/session", (route) => route.fulfill(jsonResponse({
    ...session, user: { ...session.user, id: "member-id", role: "ANALYST" },
  })));
  await memberPage.route("**/api/v1/dashboard/sidebar-badge-counts", (route) => route.fulfill(jsonResponse({
    ...dashboardResponse(),
    alerts: { open: 120, unassigned: 110 },
  })));
  await memberPage.goto("/alerts");
  await expect.poll(() => Boolean(memberSocket)).toBe(true);
  const memberNav = memberPage.getByRole("navigation");
  const mobileAlertsTrigger = memberNav.getByRole("button", { name: "Alerts", exact: true });
  await expect(mobileAlertsTrigger).toHaveText("99+");
  const mobileChevron = mobileAlertsTrigger.locator("svg.lucide-chevron-up");
  await expect(mobileChevron).toHaveCSS("top", "-2px");
  await expect(mobileChevron).toHaveCSS("z-index", "0");
  const mobileAlertBadge = mobileAlertsTrigger.getByText("99+", { exact: true });
  await expect(mobileAlertBadge).toHaveCSS("z-index", "10");
  await expect(mobileAlertBadge).toHaveCSS("right", "1px");
  await expect(mobileAlertBadge).toHaveCSS("top", "2px");
  const chevronBounds = (await mobileChevron.boundingBox())!;
  const badgeBounds = (await mobileAlertBadge.boundingBox())!;
  expect(chevronBounds.x + chevronBounds.width).toBeLessThanOrEqual(badgeBounds.x);
  await mobileAlertsTrigger.click();
  const mobileAlertsMenu = memberPage.getByRole("menu", { name: "Alerts" });
  const mobilePin = mobileAlertsMenu.getByRole("menuitem", { name: filter.name, exact: true });
  await expect(mobileAlertsMenu).toHaveAttribute("data-side", "top");
  await expect(mobileAlertsMenu.getByRole("menuitem").last()).toHaveAccessibleName("Alerts");
  await expect(mobileAlertsMenu.getByRole("separator")).toBeVisible();
  await expect(mobileAlertsMenu.getByRole("menuitem", { name: existingPin.name })).toBeVisible();
  await expect(mobilePin).toHaveCount(0);
  await page.bringToFront();

  await page.goto("/admin");
  await page.getByRole("link", { name: /Shared Filters/ }).click();
  await expect(page).toHaveURL(/\/admin\/shared-filters$/);
  await expect(page.getByText(personal.name)).toHaveCount(0);
  const alertsSection = page.getByRole("region", { name: "Alerts" });
  const casesSection = page.getByRole("region", { name: "Cases" });
  const tasksSection = page.getByRole("region", { name: "Tasks" });
  const pinnedList = alertsSection.getByRole("list", { name: "Pinned filters" });
  const unpinnedList = alertsSection.getByRole("list", { name: "Unpinned filters" });
  await expect(tasksSection.getByRole("link", { name: task.name })).toHaveAttribute("href", /\/tasks\?status=TODO/);
  await casesSection.getByRole("button", { name: `Move ${secondCase.name} up` }).click();
  await expect(casesSection.getByRole("list").getByRole("link").first()).toHaveAccessibleName(secondCase.name);
  await expect(pinnedList.getByRole("link", { name: existingPin.name })).toBeVisible();
  await expect(unpinnedList.getByRole("link", { name: filter.name })).toBeVisible();
  await expect(pinnedList.getByRole("button", { name: `Move ${existingPin.name} up` })).toBeDisabled();
  const pinButton = page.getByRole("button", { name: `Pin ${filter.name}` });
  await pinButton.click();
  const dialog = page.getByRole("dialog", { name: "Pin to navigation" });
  const iconTrigger = dialog.getByRole("button", { name: "Icon Bell" });
  await iconTrigger.click();
  const iconOption = dialog.getByRole("button", { name: "AArrowDown", exact: true });
  await expect.poll(async () => {
    const bounds = await dialog.boundingBox();
    if (!bounds) return false;
    return iconOption.evaluate((option, dialogBounds) => {
      const { x, y, width, height } = option.getBoundingClientRect();
      const centerY = y + height / 2;
      const outsideDialog = centerY < dialogBounds.y || centerY > dialogBounds.y + dialogBounds.height;
      return outsideDialog && option.contains(document.elementFromPoint(x + width / 2, centerY));
    }, bounds);
  }, { message: "An icon outside the dialog bounds can receive pointer input" }).toBe(true);
  await page.keyboard.press("Escape");
  await expect(iconTrigger).toBeFocused();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("dialog", { name: "Choose an icon" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await pinButton.click();
  await iconTrigger.click();
  await page.getByPlaceholder("Search icons...").fill("MSTeamsIcon");
  await page.getByRole("button", { name: "MSTeamsIcon", exact: true }).click();
  await page.getByRole("button", { name: "Pin to navigation" }).click();
  const nav = page.getByRole("navigation");
  const pin = nav.getByRole("link", { name: filter.name, exact: true });
  await expect(pin).toHaveText("1");
  await expect(mobilePin.getByText("1", { exact: true })).toBeVisible();
  await expect(mobilePin).toBeInViewport();
  const desktopAlertBadge = nav.getByRole("link", { name: "Alerts", exact: true }).getByText("3", { exact: true });
  await expect(desktopAlertBadge).toHaveCSS("top", "2px");
  await expect(desktopAlertBadge).toHaveCSS("right", "1px");
  await expect.poll(() => filter.navigation_icon).toBe("MSTeamsIcon");
  await expect(unpinnedList).toHaveCount(0);
  const pinNames = /^(Identity queue|Malware queue)$/;
  const sidebarPins = nav.getByRole("link", { name: pinNames });
  const memberPins = mobileAlertsMenu.getByRole("menuitem", { name: pinNames });
  await expect(pinnedList.getByRole("link").first()).toHaveAccessibleName(existingPin.name);
  await expect(sidebarPins.first()).toHaveAccessibleName(existingPin.name);
  await pinnedList.getByRole("button", { name: `Move ${filter.name} up` }).click();
  await expect(pinnedList.getByRole("link").first()).toHaveAccessibleName(filter.name);
  await expect(sidebarPins.first()).toHaveAccessibleName(filter.name);
  await expect(memberPins.first()).toHaveAccessibleName(filter.name);

  const queueLinks = nav.getByRole("link", { name: /^(Alerts|Cases|Tasks|Identity queue|Malware queue|Priority cases|Review cases|Review tasks)$/ });
  await expect(queueLinks).toHaveCount(8);
  expect(await queueLinks.evaluateAll((links) => links.map((link) => link.getAttribute("aria-label")))).toEqual([
    "Alerts", filter.name, existingPin.name, "Cases", secondCase.name, firstCase.name, "Tasks", task.name,
  ]);
  const casesLink = nav.getByRole("link", { name: "Cases", exact: true });
  const firstCasePin = nav.getByRole("link", { name: secondCase.name });
  const lastCasePin = nav.getByRole("link", { name: firstCase.name });
  await expect(firstCasePin.locator("svg")).toBeVisible();
  const parentBounds = (await casesLink.boundingBox())!;
  const pinBounds = (await firstCasePin.boundingBox())!;
  const parentIcon = (await casesLink.locator("svg").boundingBox())!;
  const pinIcon = (await firstCasePin.locator("svg").boundingBox())!;
  expect(pinBounds.width).toBe(parentBounds.width);
  expect(pinIcon.x + pinIcon.width / 2 - (parentIcon.x + parentIcon.width / 2)).toBeCloseTo(4);
  await expect(casesLink).toHaveCSS("border-width", "1px");
  const casesGroup = casesLink.locator("..");
  await expect(casesGroup.getByRole("link")).toHaveCount(3);
  const groupBackground = await casesGroup.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(groupBackground).not.toBe("rgba(0, 0, 0, 0)");

  const parentGuide = await casesLink.evaluate((node) => {
    const { borderBottomColor, borderBottomWidth, borderTopWidth } = getComputedStyle(node);
    const guide = getComputedStyle(node, "::before");
    return {
      borderColor: borderBottomColor,
      borderWidth: parseFloat(borderBottomWidth),
      color: guide.backgroundColor,
      top: parseFloat(guide.top) + parseFloat(borderTopWidth),
      height: parseFloat(guide.height),
    };
  });
  expect(parentGuide.color).not.toBe(groupBackground);
  expect(parentGuide.borderColor).toBe(parentGuide.color);
  expect(parentGuide.borderWidth).toBe(1);
  await expect(casesLink).toHaveCSS("border-color", parentGuide.color);
  await expect(casesLink).toHaveCSS("background-color", /^color\(srgb /);
  await expect(casesLink).not.toHaveCSS("background-color", groupBackground);
  await expect(casesLink).not.toHaveCSS("background-color", parentGuide.color);
  expect(parentGuide.top).toBeCloseTo(parentBounds.height);
  expect(parentBounds.y + parentGuide.top + parentGuide.height).toBeCloseTo(pinBounds.y);
  expect(await firstCasePin.evaluate((node) => getComputedStyle(node, "::after").backgroundColor)).toBe(parentGuide.color);
  const branchHeights = await Promise.all([firstCasePin, lastCasePin].map((link) =>
    link.evaluate((node) => parseFloat(getComputedStyle(node, "::before").height)),
  ));
  expect(branchHeights[0]).toBeGreaterThan(pinBounds.height);
  expect(branchHeights[1]).toBeCloseTo(pinBounds.height / 2 + 1);
  expect(await mobilePin.evaluate((node) => getComputedStyle(node, "::before").content)).toBe("none");

  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(pin).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "Cases" })).toHaveText("5");
  await expect(nav.getByRole("button", { name: "Tasks" })).toHaveText("2");
  const desktopCasesTrigger = nav.getByRole("button", { name: "Cases" });
  await expect(desktopCasesTrigger.locator("svg.lucide-chevron-right")).toBeVisible();
  await desktopCasesTrigger.click();
  const casesMenu = page.getByRole("menu", { name: "Cases" });
  await expect(casesMenu).toHaveAttribute("data-side", "right");
  const caseMenuItems = casesMenu.getByRole("menuitem");
  await expect(caseMenuItems.nth(0)).toHaveAttribute("href", "/cases");
  await expect(caseMenuItems.nth(1)).toHaveAccessibleName(secondCase.name);
  await expect(caseMenuItems.nth(2)).toHaveAccessibleName(firstCase.name);
  await expect(caseMenuItems.nth(1).locator("svg")).toBeVisible();
  await expect(caseMenuItems.nth(1).getByText("1", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 1200 });
  await expect(queueLinks).toHaveCount(8);
  const scopedRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/api/v1/alerts" && url.searchParams.getAll("include_tags").includes("identity");
  });
  await pin.click();
  await scopedRequest;
  await expect(pin).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(sampleAlert.title, { exact: true })).toBeVisible();
  await expect(page.getByText(secondAlert.title, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(pin).toHaveAttribute("aria-current", "page");

  await page.goto("/admin/alert-filters");
  await expect(page).toHaveURL(/\/admin\/shared-filters$/);
  await page.getByRole("button", { name: `Edit pin for ${filter.name}` }).click();
  await page.getByRole("button", { name: "Unpin", exact: true }).click();
  await expect(pin).toHaveCount(0);
  await expect(mobilePin).toHaveCount(0);
  await expect(unpinnedList.getByRole("button", { name: `Pin ${filter.name}` })).toBeVisible();

  await memberPage.keyboard.press("Escape");
  const mobileTasksTrigger = memberNav.getByRole("button", { name: "Tasks", exact: true });
  await mobileTasksTrigger.click();
  const mobileTasksMenu = memberPage.getByRole("menu", { name: "Tasks" });
  const mobileTaskPin = mobileTasksMenu.getByRole("menuitem", { name: task.name });
  await mobileTaskPin.click();
  await expect(memberPage).toHaveURL((url) => url.pathname === "/tasks"
    && url.searchParams.get("status") === "TODO" && url.searchParams.get("saved_filter") === task.id);
  await mobileTasksTrigger.click();
  await expect(mobileTaskPin).toHaveAttribute("aria-current", "page");
  await expect(mobileTasksMenu.getByRole("menuitem").last()).toHaveAccessibleName("Tasks");
  await mobileTasksMenu.getByRole("menuitem", { name: "Tasks", exact: true }).click();
  await expect(memberPage).toHaveURL(/\/tasks$/);

  await memberPage.goto("/admin/shared-filters");
  await expect(memberPage.getByRole("button", { name: `Edit pin for ${existingPin.name}` })).toHaveCount(0);
  await expect(memberPage.getByRole("heading", { name: "Access Denied" })).toBeVisible();
});

test("case preview fits item types on one row and exposes overflow through More", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  const types = ["note", "alert", "case", "task", "link", "email", "ttp", "attachment",
    "process", "system", "observable", "network_traffic", "registry_change", "forensic_artifact",
    "internal_actor", "external_actor", "threat_actor", "ai_agent"];
  const timeline_items = Object.fromEntries(types.map(type => [type, {
    id: type, type, description: type, created_by: "admin", created_at: now,
    ...(["alert", "case", "task"].includes(type) && { [`${type}_id`]: 2 }),
  }]));
  await page.route(/\/api\/v1\/cases(?:\?|$)/, route => route.fulfill(jsonResponse({
    ...emptyPage, items: [sampleCase], total: 1, pages: 1,
  })));
  await page.route(/\/api\/v1\/cases\/1(?:\?|$)/, route => route.fulfill(jsonResponse({ ...sampleCase, timeline_items })));
  await page.setViewportSize({ width: 1921, height: 1253 });
  await page.goto("/cases");
  await page.locator(`a[href="/cases/${sampleCase.human_id}"]`).click();

  const group = page.getByRole("group", { name: "Item type", exact: true });
  const radios = group.getByRole("radio");
  const more = group.getByRole("button", { name: "More item types" });
  const menu = page.getByRole("menu", { name: "More item types" });
  await expect(more).toBeVisible();
  for (const width of [1921, 1600]) {
    await page.setViewportSize({ width, height: 1253 });
    await expect.poll(() => radios.evaluateAll(nodes => new Set(nodes.map(el => el.getBoundingClientRect().top)).size)).toBe(1);
    await expect.poll(() => group.getByRole("radiogroup").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const visibleCount = await radios.count();
    await more.click();
    await expect(menu.getByRole("menuitem")).toHaveCount(types.length + 1 - visibleCount);
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  }
  await more.press("Enter");
  const option = menu.getByRole("menuitem").last();
  const label = (await option.innerText()).trim();
  await option.click();
  const selected = group.getByRole("radio", { name: label, exact: true });
  await expect(selected).toBeChecked();
  await expect(menu).toBeHidden();
  await page.setViewportSize({ width: 1921, height: 1253 });
  await expect(selected).toBeChecked();
  await group.getByRole("radio", { name: "All Items", exact: true }).click();
  await expect(group.getByRole("radio", { name: "All Items", exact: true })).toBeChecked();
  await more.click();
  await page.setViewportSize({ width: 3840, height: 1253 });
  await expect(menu).toBeHidden();
  await expect(radios).toHaveCount(types.length + 1);
  await expect(more).toBeHidden();
});

test("item notes, header commands and tag overflow follow the card density", async ({ page }) => {
  const tags = Array.from({ length: 30 }, (_, index) => `investigation-tag-${index}`);
  await installProductionApiMocks(page);
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse({
    ...sampleCase,
    timeline_items: {
      process: {
        id: "process", type: "process", created_by: "admin", created_at: now, timestamp: now,
        process_name: "example.exe", description: "Analyst **narrative** for this process.", tags,
      },
      parent: {
        id: "parent-12345678901234567890123456789012", type: "note", created_by: "second analyst",
        created_at: now, timestamp: now, description: "Parent note", replies: {
          reply: { id: "reply", type: "note", created_by: "third analyst", created_at: "2025-12-11T00:00:00Z",
            description: "Revised evidence", audit: { edited: true }, parent_id: "parent-12345678901234567890123456789012" },
        },
      },
    },
  })));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cases/CAS-0000001");
  const item = page.locator("#timeline-item-process");
  const density = page.getByRole("group", { name: "Timeline detail" });
  await density.getByRole("radio", { name: "Row" }).click();
  await expect(item.getByText("Analyst narrative for this process.", { exact: true })).toBeVisible();

  const assertAttributionAlignment = async () => {
    const headers = page.locator("[data-timeline-attribution]");
    await expect(headers).toHaveCount(3);
    await expect(page.locator("#timeline-item-reply [data-timeline-attribution]").getByText("(edited)").locator("..")).toContainText("third analyst");
    await expect.poll(() => headers.evaluateAll(nodes => {
      const columns = ["button[aria-label^='Copy item ID'] span", "[title^='Click to copy:'] > span", "[data-timeline-age]"];
      return Math.max(...columns.map(selector => {
        const positions = nodes.map(node => node.querySelector(selector)!.getBoundingClientRect().left);
        return Math.max(...positions) - Math.min(...positions);
      }));
    })).toBeLessThanOrEqual(1);
  };
  for (const [mode, padding] of [["Compact", "12px"], ["Full", "16px"]]) {
    await density.getByRole("radio", { name: mode }).click();
    await expect(item.locator("[data-timeline-item-body]")).toHaveCSS("padding-bottom", padding);
    await expect(item.getByLabel("Item note").locator("strong")).toHaveText("narrative");
    await assertAttributionAlignment();
    const actions = item.getByRole("group", { name: "Item actions" });
    await expect(actions.getByRole("button", { name: "Flag", exact: true })).toBeVisible();
    await expect(actions.getByRole("button", { name: "More item actions" })).toBeHidden();
    for (const width of [850, 630, 468, 360, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await assertAttributionAlignment();
    }
    await expect(actions.getByRole("button", { name: "Reply" })).toBeVisible();
    await actions.getByRole("button", { name: "More item actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Edit", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    const tagRow = item.getByRole("group", { name: "Tags" });
    const visible = await tagRow.getByRole("link").count();
    await tagRow.getByRole("button", { name: `+${tags.length - visible} more`, exact: true }).click();
    await expect(tagRow.getByRole("link")).toHaveCount(tags.length);
    await tagRow.getByRole("button", { name: "Show fewer" }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
  }
});

test("Reply on thread focuses the inline editor after the last reply in every density", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  const note = (id: string, description: string) => ({
    id, type: "note", created_by: "admin", timestamp: now, created_at: now, description,
  });
  const children = Object.fromEntries(Array.from({ length: 30 }, (_, i) => {
    const child = { ...note(`child-${i}`, `Thread reply ${i}`), parent_id: "parent" };
    return [child.id, child];
  }));
  const caseDetail = { ...sampleCase, status: "IN_PROGRESS", timeline_items: {
    groupMember: note("member", "Shared evidence"),
    parent: { ...note("parent", "Shared evidence"), replies: children },
    next: note("next", "Next standalone item"),
  } };
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse(caseDetail)));
  await page.route(/\/api\/v1\/cases\/1\/timeline(?:\?|$)/, route => {
    const body = route.request().postDataJSON();
    children[body.id] = { ...body, created_by: "admin" };
    return route.fulfill(jsonResponse(caseDetail));
  });

  await page.goto("/cases/CAS-0000001");
  const density = page.getByRole("group", { name: "Timeline detail" });
  const quick = page.getByPlaceholder(/plain text for quick note/);
  await quick.fill("Unsent top-level note");
  const editor = page.getByRole("region", { name: "Reply to Note thread" });
  const input = editor.getByRole("combobox");

  for (const mode of ["Row", "Compact", "Full"]) {
    await density.getByRole("radio", { name: mode, exact: true }).click();
    if (mode === "Full") await page.getByRole("radio", { name: "Group Similar Items", exact: true }).click();
    const openReply = async (itemId: string, label: string) => {
      const item = page.locator(`#timeline-item-${itemId}`);
      if (mode === "Row") {
        await item.getByRole("button", { name: "Actions for Note" }).click();
        await page.getByRole("menuitem", { name: label, exact: true }).click();
      } else {
        await item.getByRole("button", { name: label, exact: true }).first().click();
      }
      await expect(input).toBeFocused();
      await expect(editor).toBeInViewport({ ratio: 1 });
      await expect(quick).toBeHidden();
    };

    await openReply("parent", "Reply on thread");
    await expect.poll(() => editor.evaluate(el => {
      const last = document.getElementById("timeline-item-child-29")!;
      const next = document.getElementById("timeline-item-next")!;
      return last.getBoundingClientRect().bottom <= el.getBoundingClientRect().top
        && el.getBoundingClientRect().bottom <= next.getBoundingClientRect().top;
    })).toBe(true);
    await input.fill("Thread draft");
    await openReply("child-1", "Reply on thread");
    await expect(input).toHaveValue("Thread draft");
    await openReply("child-29", "Reply");
    if (mode === "Full") {
      let holdRequest!: (route: Route) => void;
      const pendingRequest = new Promise<Route>(resolve => { holdRequest = resolve; });
      await page.route(/\/api\/v1\/cases\/1\/timeline(?:\?|$)/, holdRequest, { times: 1 });
      await input.press("Enter");
      const request = await pendingRequest;
      const newReply = page.locator(`#timeline-item-${request.request().postDataJSON().id}`);
      await expect(newReply.getByText("Thread draft", { exact: true })).toBeVisible();
      await expect(editor).toHaveCount(0);
      await expect(quick).toBeHidden();
      await request.fulfill({ status: 503, json: { detail: "Temporarily unavailable" } });
      await expect(input).toBeEnabled();
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("Thread draft");
      await expect(quick).toBeHidden();
      const posted = page.waitForRequest(request => request.method() === "POST" && new URL(request.url()).pathname.endsWith("/cases/1/timeline"));
      await input.press("Enter");
      expect((await posted).postDataJSON()).toMatchObject({ parent_id: "parent", description: "Thread draft" });
      await expect(page.getByText("Thread draft", { exact: true })).toBeVisible();
      await expect(editor).toHaveCount(0);
      await expect(quick).toBeVisible();
      await openReply("parent", "Reply on thread");
      await editor.getByRole("button", { name: "Add timeline item" }).click();
      await page.getByRole("menuitem", { name: /AI agent activity/i }).click();
      await page.getByRole("combobox").filter({ hasText: "Choose an activity" }).click();
      await page.getByRole("option", { name: "File read" }).click();
      const activityPosted = page.waitForRequest(request => request.method() === "POST" && new URL(request.url()).pathname.endsWith("/cases/1/timeline"));
      await page.getByRole("button", { name: "Add AI agent activity", exact: true }).click();
      expect((await activityPosted).postDataJSON()).toMatchObject({ parent_id: "parent", type: "ai_agent" });
    } else if (mode === "Compact") {
      await editor.getByRole("button", { name: "Cancel" }).click();
    } else {
      await input.press("Escape");
    }
    await expect(editor).toHaveCount(0);
    await expect(quick).toBeVisible();
    await expect(quick).toHaveValue("Unsent top-level note");
  }
});

test("analysts can add and edit a single AI agent event", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  const items: Record<string, Record<string, unknown>> = {};
  const detail = () => ({ ...sampleCase, status: "IN_PROGRESS", timeline_items: items });
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse(detail())));
  await page.route(/\/api\/v1\/cases\/1\/timeline(?:\/[^/?]+)?(?:\?|$)/, route => {
    const body = route.request().postDataJSON();
    items[body.id] = { ...body, created_by: "admin", created_at: now };
    return route.fulfill(jsonResponse(detail()));
  });
  await page.goto("/cases/CAS-0000001");
  await page.getByRole("button", { name: "Add timeline item" }).click();
  await page.getByRole("menuitem", { name: /AI agent activity/i }).click();
  const add = page.getByRole("button", { name: "Add AI agent activity", exact: true });
  await expect(add).toBeDisabled();
  await page.getByRole("combobox").filter({ hasText: "Choose an activity" }).click();
  await page.getByRole("option", { name: "File read" }).click();
  await page.getByRole("textbox", { name: "Harness", exact: true }).fill("custom_harness");
  await page.getByRole("textbox", { name: "File path", exact: true }).fill("/reports/example.json");
  await page.getByRole("textbox", { name: "Source event ID", exact: true }).fill("source-4711");
  const code = page.getByRole("textbox", { name: "Exit code", exact: true });
  await code.fill("1.5");
  await expect(add).toBeDisabled();
  await code.fill("0");
  await add.click();
  await expect.poll(() => Object.keys(items).length).toBe(1);
  const id = Object.keys(items)[0];
  const card = page.locator(`#timeline-item-${id}`);
  await expect(card.getByText("custom_harness", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(code).toHaveValue("0");
  await expect(page.getByRole("textbox", { name: "File path" })).toHaveValue("/reports/example.json");
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Reviewed by an analyst");
  await code.fill("");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect.poll(() => items[id]).toMatchObject({
    id, type: "ai_agent", activity: "file_read", harness: "custom_harness", source_event_id: "source-4711",
    file_path: "/reports/example.json", description: "Reviewed by an analyst", exit_code: null,
  });
  await expect(card.getByText("Reviewed by an analyst")).toBeVisible();
});

test("one Fullscreen footer action selects among previews on the same timeline card", async ({ page }) => {
  await installProductionApiMocks(page);
  const code = ["```python", ...Array(16).fill("print('evidence')"), "```"].join("\n");
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse({
    ...sampleCase, timeline_items: {
      tree: { id: "tree", type: "process_tree", hostname: "Fixture Host", timestamp: now,
        description: code, processes: [{ id: "root", process_name: "collector", process_id: 42 }] },
    },
  })));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/cases/CAS-0000001");
  const opener = page.locator("#timeline-item-tree [data-timeline-description]").getByRole("button", { name: "Fullscreen", exact: true });
  for (const [preview, title] of [["Process tree", "Process tree · Fixture Host"], ["Code · python", "Code — python"]]) {
    await opener.click();
    await page.getByRole("menuitem", { name: preview, exact: true }).click();
    await expect(page.getByRole("dialog", { name: title, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
  }
});

test("agent session import, transcript views, edit and JSON export", async ({ page }, testInfo) => {
  await installProductionApiMocks(page);
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  await page.setViewportSize({ width: 1440, height: 1000 });
  const items: Record<string, Record<string, unknown>> = {};
  const detail = () => ({ ...sampleCase, status: "IN_PROGRESS", timeline_items: items });
  await page.route("**/api/v1/cases/1?*", route => route.fulfill(jsonResponse(detail())));
  await page.route(/\/api\/v1\/cases\/1\/timeline(?:\/[^/?]+)?(?:\?|$)/, route => {
    const body = route.request().postDataJSON();
    items[body.id] = { ...body, created_by: "admin", created_at: now };
    return route.fulfill(jsonResponse(detail()));
  });
  const session = {
    id: "session-57", harness: "Codex CLI", agent: "Report assistant", source: "Audit log", model: "test-model",
    user: "Analyst", started: "09:31:02", ended: "09:37:40",
    entries: [
      { id: "1", time: "09:31:02", type: "user", text: "Review the collected report." },
      { id: "2", time: "09:32:00", type: "tool", kind: "read", tool: "read_file", target: "/report.json", outcome: "Failed", exit: 2, output: "Missing report\nPath: /report.json\nSource: archive\nRetry: skipped\nEnd of diagnostics" },
      { id: "3", time: "09:37:40", type: "assistant", text: "The requested report was missing." },
      { id: "4", type: "assistant", text: "Archive entry. ".repeat(40) + "End of archive message." },
      { id: "5", type: "assistant", text: "The manifest lists a second collection." },
      { id: "6", type: "assistant", text: "Its timestamps match the requested window." },
      { id: "7", type: "assistant", text: "Request that collection before closing the investigation." },
    ],
  };
  await page.goto("/cases/CAS-0000001");
  await page.getByRole("button", { name: "Add timeline item" }).click();
  await expect(page.getByRole("menuitem", { name: /agent/i })).toHaveCount(1);
  await page.getByRole("menuitem", { name: /AI agent activity/i }).click();
  await page.getByRole("radio", { name: "Import session" }).click();
  const json = page.getByRole("textbox", { name: "Session JSON", exact: true });
  const add = page.getByRole("button", { name: "Add session", exact: true });
  await json.fill(JSON.stringify({ ...session, entries: [session.entries[0], session.entries[0]] }));
  await expect(page.getByRole("alert").filter({ hasText: "repeats the ID" })).toBeVisible();
  await expect(add).toBeDisabled();
  await page.getByLabel("Session JSON file").setInputFiles({
    name: "session.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(session)),
  });
  await page.getByRole("textbox", { name: "Analyst note" }).fill("Analyst verified the source log.");
  await add.click();
  await expect.poll(() => Object.keys(items).length).toBe(1);
  const id = Object.keys(items)[0];
  expect(items[id]).toMatchObject({ id, type: "ai_agent_session", session, description: "Analyst verified the source log." });
  const item = page.locator(`#timeline-item-${id}`);
  const density = page.getByRole("group", { name: "Timeline detail" });
  for (const size of ["Row", "Compact", "Full"]) {
    await density.getByRole("radio", { name: size, exact: true }).click();
    await expect(item).toContainText("Analyst verified the source log.");
    await expect(item).toContainText("1 prompt · 1 tool call");
    await expect(item.getByRole("region", { name: "Session transcript" })).toHaveCount(size === "Full" ? 1 : 0);
    if (size === "Compact") {
      const opener = item.locator("[data-timeline-description]").getByRole("button", { name: "Fullscreen", exact: true });
      await opener.click();
      await expect(page.getByRole("dialog")).toContainText(session.entries[6].text!);
      await page.keyboard.press("Escape");
      await expect(opener).toBeFocused();
    }
  }
  const transcript = item.getByRole("region", { name: "Session transcript" });
  await transcript.locator("summary").click();
  await expect(transcript).toContainText("Showing first 6 of 7 entries");
  await expect(transcript).toContainText("Retry: skipped…");
  await expect(transcript).not.toContainText("End of archive message.");
  await expect(transcript).not.toContainText("End of diagnostics");
  await expect(transcript).not.toContainText(session.entries[6].text!);
  await transcript.getByRole("switch", { name: "Show tool calls" }).click();
  const hidden = transcript.getByRole("button", { name: "1 tool call hidden · 1 failed" });
  await expect(hidden).toBeVisible();
  await hidden.click();
  await testInfo.attach("session-full", { body: await item.screenshot(), contentType: "image/png" });
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(transcript).toBeVisible();
  expect(await transcript.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await item.locator("[data-timeline-description]").getByRole("button", { name: "Fullscreen", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: /Session transcript/ });
  await expect(viewer).toContainText("End of archive message.");
  await viewer.locator("summary").click();
  await expect(viewer.getByText(/End of diagnostics/)).toBeVisible();
  expect(await viewer.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await viewer.getByRole("button", { name: "Close viewer" }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const downloadEvent = page.waitForEvent("download");
  await item.getByRole("button", { name: "Export JSON" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("session-57.session.json");
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString())).toEqual(session);
  await item.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(json).toHaveValue(JSON.stringify(session, null, 2));
  await expect(page.getByRole("radio", { name: "Single event" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Analyst note" }).fill("Review completed.");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(item).toContainText("Review completed.");
  expect(items[id].session).toEqual(session);
});

test("profile timeline density applies across entity types and preserves local choices", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.addInitScript(() => localStorage.setItem("intercept-ai-pane-collapsed", "true"));
  let preference = "full";
  await page.route("**/api/v1/auth/session", route => route.fulfill(jsonResponse({
    ...apiResponse("/api/v1/auth/session") as object,
    user: { ...adminUser, default_timeline_density: preference },
  })));
  await page.route("**/api/v1/auth/preferences/timeline-density", route => {
    preference = route.request().postDataJSON().default_timeline_density;
    return route.fulfill({ status: 204 });
  });
  const settings = page.getByRole("group", { name: "Default timeline density" });
  const timeline = page.getByRole("group", { name: "Timeline detail" });
  await page.goto("/profile");
  await expect(settings.getByRole("radio", { name: "Full" })).toBeChecked();
  await settings.getByRole("radio", { name: "Compact" }).click();
  await expect.poll(() => preference).toBe("compact");
  await page.goto("/cases/CAS-0000001");
  await expect(timeline.getByRole("radio", { name: "Compact" })).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("intercept.timeline-detail.case.1"))).toBeNull();
  await timeline.getByRole("radio", { name: "Full" }).click();
  await page.goto("/profile");
  await expect(settings.getByRole("radio", { name: "Compact" })).toBeChecked();
  await settings.getByRole("radio", { name: "Row" }).click();
  await expect.poll(() => preference).toBe("row");
  for (const path of ["/alerts/ALT-0000001", "/tasks/TSK-0000001", "/cases/CAS-0000001"]) {
    await page.goto(path);
    await expect(timeline.getByRole("radio", { name: path.startsWith("/cases") ? "Full" : "Row" })).toBeChecked();
  }
});

test("profile colours preview live and named themes can be loaded on a fresh device", async ({ page }) => {
  await installProductionApiMocks(page);
  let themes: import("../src/types/generated").NamedTheme[] = [];
  await page.route("**/api/v1/personal-themes*", async route => {
    if (route.request().method() === "PUT") {
      themes = [route.request().postDataJSON()];
      await route.fulfill({ status: 204 });
    } else if (route.request().method() === "DELETE") {
      themes = [];
      await route.fulfill({ status: 204 });
    } else await route.fulfill(jsonResponse(themes));
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/profile");
  const appearance = page.locator("#profile-appearance");
  const colour = appearance.getByLabel("Brand", { exact: true });
  await expect(appearance.getByText(/Editing the light palette/)).toBeVisible();
  const originalLight = await colour.inputValue();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(appearance.getByText(/Editing the dark palette/)).toBeVisible();
  await colour.fill("#426687");
  const brand = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--color-brand-primary"));
  await expect.poll(brand).toBe("66 102 135");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(colour).toHaveValue(originalLight);
  await colour.fill("#269db5");
  await expect.poll(brand).toBe("38 157 181");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(brand).toBe("66 102 135");
  await appearance.getByRole("textbox", { name: "Theme name" }).fill("Night shift");
  await appearance.getByRole("button", { name: "Save theme", exact: true }).click();
  await expect(appearance.getByText("Saved “Night shift” to your account.")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect.poll(brand).toBe("");
  await appearance.getByRole("combobox").filter({ hasText: "Intercept" }).click();
  await page.getByRole("option", { name: "Night shift (saved)" }).click();
  await expect.poll(brand).toBe("66 102 135");
  await expect(colour).toHaveValue("#426687");
  for (const width of [390, 944, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    const fits = await appearance.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    expect(fits).toBe(true);
  }
  await appearance.getByRole("button", { name: "Delete saved theme" }).click();
  await appearance.getByRole("button", { name: "Confirm delete" }).click();
  await expect(appearance.getByText("Deleted “Night shift” from your saved themes.")).toBeVisible();
});

test("filled alert controls choose their label and icon colour from the active fill", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.route("**/api/v1/dashboard/sidebar-badge-counts", route => route.fulfill(jsonResponse({
    alerts: { open: 55, unassigned: 55 }, pinned_shared_filters: [],
  })));
  await page.route(/\/api\/v1\/alerts\/1(?:\?|$)/, route => route.fulfill(jsonResponse({
    ...sampleAlert, timeline_items: { note: { id: "note", type: "note", description: "Example", created_at: now } },
  })));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript((accountId) => {
    localStorage.setItem("intercept-ai-pane-collapsed", "true");
    localStorage.setItem(`intercept.palette-preference.${accountId}`, JSON.stringify({
      version: 1, method: "tokens",
      draft: {
        preset: "Iris", seed: "#FF65C9", accent: "#FF65C9", surface: "#291429",
        light: { "brand-600": "#AD006C", "accent-2-600": "#A12E61" },
        dark: { "brand-600": "#FF65C9", "accent-2-600": "#FF95B9" },
      },
    }));
  }, adminUser.id);
  await page.goto("/alerts/ALT-0000001");
  const action = page.getByRole("button", { name: "Escalate to Case", exact: true });
  const selected = page.getByRole("radio", { name: "All Items", exact: true });
  const badge = page.getByRole("navigation").getByText("55", { exact: true });

  async function checkContrast(control: Locator) {
    const ratios = await control.evaluate(el => {
      function luminance(rgb: string) {
        const [r, g, b] = rgb.match(/\d+/g)!.map(channel => {
          const n = Number(channel) / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      const fill = luminance(getComputedStyle(el).backgroundColor);
      const labels = el.matches("span") ? [el] : [...el.querySelectorAll("span, svg")];
      return labels.filter(child => child.getClientRects().length).map(child => {
        const ink = luminance(getComputedStyle(child).color);
        return (Math.max(ink, fill) + 0.05) / (Math.min(ink, fill) + 0.05);
      });
    });
    expect(ratios.length).toBeGreaterThan(0);
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  }

  for (const mode of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: mode });
    await page.mouse.move(0, 0);
    const fill = mode === "light" ? "rgb(173, 0, 108)" : "rgb(255, 101, 201)";
    await expect(action).toHaveCSS("background-color", fill);
    await expect(selected).toBeEnabled();
    await expect(selected).toHaveCSS("background-color", fill);
    await expect(badge).toHaveCSS("background-color", mode === "light" ? "rgb(161, 46, 97)" : "rgb(255, 149, 185)");
    await checkContrast(badge);
    await action.focus();
    await checkContrast(action);
    await checkContrast(selected);
    await action.hover();
    await checkContrast(action);
    await page.mouse.down();
    await checkContrast(action);
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  await page.evaluate(accountId => {
    localStorage.removeItem(`intercept.palette-preference.${accountId}`);
    window.dispatchEvent(new Event("storage"));
  }, adminUser.id);
  await expect(page.locator("html")).not.toHaveAttribute("data-palette");
  await checkContrast(badge);
});

test("selected case text uses the active palette highlight", async ({ page }) => {
  await installProductionApiMocks(page);
  await page.goto("/cases/CAS-0000001");
  const description = page.getByText(sampleCase.description, { exact: true }).first();
  await expect(description).toBeVisible();

  async function selectionColours() {
    return description.evaluate(el => {
      const selection = window.getSelection()!;
      selection.selectAllChildren(el);
      const style = getComputedStyle(el, "::selection");
      return { text: selection.toString(), fill: style.backgroundColor, ink: style.color };
    });
  }

  await expect.poll(selectionColours).toEqual({
    text: sampleCase.description, fill: "rgb(0, 255, 217)", ink: "rgb(10, 10, 10)",
  });

  await page.evaluate(id => {
    localStorage.setItem(`intercept.palette-preference.${id}`, JSON.stringify({
      version: 1, method: "tokens",
      draft: {
        preset: "Iris", seed: "#FF65C9", accent: "#FF65C9", surface: "#291429",
        dark: { "accent-1-600": "#072557" }, light: { "accent-1-600": "#C5E7FA" },
      },
    }));
    window.dispatchEvent(new Event("storage"));
  }, adminUser.id);
  for (const mode of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: mode });
    const fill = mode === "dark" ? "rgb(7, 37, 87)" : "rgb(197, 231, 250)";
    await expect.poll(selectionColours).toMatchObject({ text: sampleCase.description, fill });
  }
});
