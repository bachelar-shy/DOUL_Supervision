import { expect, test } from "@playwright/test";

test("Fieldwire task board: real status groups, filters, list and task details", async ({ page }, testInfo) => {
  await page.goto("/#/issues");
  const workspace = page.locator('[data-ui-component="field-task-list"]');
  await expect(workspace).toBeVisible();
  const toolbar = page.locator('[data-ui-component="workbench-list-toolbar"]');
  await expect(toolbar.getByRole("searchbox", { name: "업무 검색" })).toBeVisible();
  const view = toolbar.getByRole("group", { name: "업무 보기 방식" });
  const isPhone = testInfo.project.name === "mobile";
  if (!isPhone) {
    await expect(workspace.locator('[data-ui-component="field-task-board"]')).toBeVisible();
  } else {
    await expect(workspace.locator('[data-ui-component="field-task-rows"]')).toBeVisible();
  }
  await view.getByRole("button", { name: "목록" }).click();
  await expect(workspace.locator('[data-ui-component="field-task-rows"]')).toBeVisible();

  await toolbar.getByRole("button", { name: /^필터/ }).click();
  const filters = page.getByRole("group", { name: "업무 필터" });
  await expect(filters).toBeVisible();
  await expect(filters.getByRole("combobox", { name: "업무 상태 필터" })).toBeVisible();
  await expect(filters.getByRole("combobox", { name: "업무 담당자 필터" })).toBeVisible();
  await expect(filters.getByRole("combobox", { name: "업무 위치 필터" })).toBeVisible();
  await expect(filters.getByRole("combobox", { name: "업무 기한 필터" })).toBeVisible();
  await filters.getByRole("combobox", { name: "업무 기한 필터" }).selectOption("unplanned");
  await expect(toolbar.getByRole("button", { name: "필터 (1)" })).toBeVisible();
  await filters.getByRole("button", { name: "필터 초기화" }).click();
  await expect(toolbar.getByRole("button", { name: "필터" })).toBeVisible();

  await toolbar.getByRole("searchbox", { name: "업무 검색" }).fill("NO_MATCH_FIELDWIRE_4818");
  await expect(workspace.locator(".field-task-empty")).toBeVisible();
  await toolbar.getByRole("searchbox", { name: "업무 검색" }).fill("");
  const cards = workspace.locator(".field-task-card");
  if (await cards.count()) {
    const firstTitle = await cards.first().locator(".field-task-card-body strong").innerText();
    await cards.first().click();
    const detail = page.locator('[data-ui-component="field-task-detail"]');
    await expect(detail).toBeVisible();
    await expect(detail.getByRole("heading", { name: firstTitle })).toBeVisible();
    await expect(detail.getByRole("dialog", { name: "업무 상세" })).toHaveCount(0);
    await expect(detail.getByRole("region", { name: "업무 점검표" })).toBeVisible();
    await expect(detail.getByRole("region", { name: "작업 활동" })).toBeVisible();
    await expect(detail.getByRole("complementary", { name: "업무 속성 및 처리" })).toBeVisible();
    const filter = detail.getByRole("combobox", { name: "작업 활동 필터" });
    await filter.selectOption("discussion");
    await expect(detail.getByRole("region", { name: "업무별 대화" })).toBeVisible();
    await filter.selectOption("evidence");
    await expect(detail.getByRole("region", { name: "업무별 대화" })).toHaveCount(0);
    await expect(detail.getByRole("heading", { name: /연결된 증빙/ })).toBeVisible();
    await filter.selectOption("all");
    if (process.env.DOUL_LAYOUT_SHOTS === "1") {
      await page.screenshot({ path: testInfo.outputPath("task-detail.png") });
    }
    await detail.getByRole("button", { name: "업무 상세 닫기" }).click();
    await expect(detail).toHaveCount(0);
  }
  await view.getByRole("button", { name: "보드" }).click();
  await expect(workspace.locator('[data-ui-component="field-task-board"]')).toBeVisible();
  if (process.env.DOUL_LAYOUT_SHOTS === "1") {
    await page.screenshot({ path: testInfo.outputPath("task-board.png") });
  }
});

test("Fieldwire correction board uses actual task attributes without editing approvals", async ({ page }) => {
  await page.goto("/#/actions");
  const workspace = page.locator('[data-ui-component="field-task-list"]');
  await expect(workspace).toBeVisible();
  const view = page.getByRole("group", { name: "업무 보기 방식" });
  await view.getByRole("button", { name: "목록" }).click();
  const tasks = workspace.locator(".field-task-card");
  if (await tasks.count()) {
    await tasks.first().click();
    const detail = page.locator('[data-ui-component="field-task-detail"]');
    await expect(detail.getByRole("complementary", { name: "업무 속성 및 처리" })).toBeVisible();
    await expect(detail.getByRole("heading", { name: "감리 업무 처리" })).toBeVisible();
    await expect(detail.getByRole("heading", { name: "업무 속성" })).toBeVisible();
    await expect(detail.getByRole("button", { name: "업무 상세 닫기" })).toBeVisible();
  }
});

test("Fieldwire task board renders 50 items per column and filters authoritative dates", async ({ page }) => {
  await page.route("**/workspace", async route => {
    const response = await route.fetch();
    const body = await response.json();
    const source = body.items?.find((item: { machine: string }) => item.machine === "issue");
    if (!source) return route.fulfill({ response });
    const person = body.participants?.find((p: { actorGroup: string }) => p.actorGroup === "CON");
    const past = new Date(Date.now() - 10 * 86400000).toISOString();
    const future = new Date(Date.now() + 10 * 86400000).toISOString();
    const generated = Array.from({ length: 120 }, (_, i) => ({
      ...source, actions: [],
      record: {
        ...source.record, id: "FW-MOCK-" + String(i + 1).padStart(4, "0"),
        title: "시정확인 항목 " + String(i + 1),
        status: "in_progress",
        responsiblePartyId: person?.partyId || "UNASSIGNED",
        dueAt: i % 2 ? future : past,
        priority: i % 2 ? "P2" : "P1",
      },
    }));
    // Keep the original issue outside the overdue bucket so only the 60
    // generated past-due items are counted, independent of demo seed dates.
    const stableItems = body.items.map((item: { machine: string; record: Record<string, unknown> }) =>
      item.machine === "issue" ? { ...item, record: { ...item.record, dueAt: future } } : item,
    );
    await route.fulfill({ response, json: { ...body, items: [...stableItems, ...generated] } });
  });
  await page.goto("/#/issues");
  const workspace = page.locator('[data-ui-component="field-task-list"]');
  await expect(workspace).toBeVisible();
  await page.getByRole("group", { name: "업무 보기 방식" }).getByRole("button", { name: "보드" }).click();
  await page.getByRole("combobox", { name: "작업 보드 그룹" }).selectOption("status");
  const column = workspace.locator(".field-task-column").filter({
    has: page.locator('[data-task-id="FW-MOCK-0001"]'),
  }).first();
  await expect(column.locator(".field-task-card")).toHaveCount(50);
  await column.getByRole("button", { name: /다음 50건 보기/ }).click();
  await expect(column.locator(".field-task-card")).toHaveCount(100);
  await column.getByRole("button", { name: /다음 50건 보기/ }).click();
  await expect(column.locator(".field-task-card")).toHaveCount(121);

  await page.getByRole("button", { name: /^필터/ }).click();
  const filters = page.getByRole("group", { name: "업무 필터" });
  await filters.getByRole("combobox", { name: "업무 기한 필터" }).selectOption("overdue");
  await expect(workspace.locator(".field-task-card")).toHaveCount(60);
  await expect(workspace.locator(".field-task-card .late").first()).toBeVisible();
  await filters.getByRole("combobox", { name: "업무 기한 필터" }).selectOption("all");
  await page.getByRole("group", { name: "업무 보기 방식" }).getByRole("button", { name: "목록" }).click();
  await expect(workspace.locator(".field-task-card")).toHaveCount(100);
  await workspace.getByRole("button", { name: /다음 100건 보기/ }).click();
  await expect(workspace.locator(".field-task-card")).toHaveCount(121);
});

test("REA Fieldwire reference: centered 63/37 task modal at 1200px viewport", async ({ page }, testInfo) => {
  const desktop = testInfo.project.name !== "mobile";
  await page.setViewportSize(desktop ? { width: 1200, height: 747 } : { width: 390, height: 844 });
  await page.goto("/#/issues");
  const workspace = page.locator('[data-ui-component="field-task-list"]');
  await expect(workspace).toBeVisible();
  await page.getByRole("group", { name: "업무 보기 방식" }).getByRole("button", { name: "목록" }).click();
  const first = workspace.locator(".field-task-card").first();
  await expect(first).toBeVisible();
  await first.click();
  const modal = page.getByRole("dialog", { name: "업무 상세", exact: true });
  await expect(modal).toBeVisible();
  const left = modal.getByRole("main", { name: "업무 활동 내역" });
  const right = modal.getByRole("complementary", { name: "업무 속성 및 처리" });
  await expect(left).toBeVisible();
  await expect(right).toBeVisible();
  const bounds = await modal.boundingBox();
  const leftBounds = await left.boundingBox();
  const rightBounds = await right.boundingBox();
  expect(bounds).toBeTruthy();
  expect(leftBounds).toBeTruthy();
  expect(rightBounds).toBeTruthy();
  if (desktop) {
    expect(bounds!.width).toBeGreaterThanOrEqual(790);
    expect(bounds!.width).toBeLessThanOrEqual(855);
    expect(Math.abs(bounds!.x - (1200 - bounds!.width) / 2)).toBeLessThanOrEqual(10);
    expect(leftBounds!.width / (leftBounds!.width + rightBounds!.width)).toBeGreaterThan(0.61);
    expect(leftBounds!.width / (leftBounds!.width + rightBounds!.width)).toBeLessThan(0.66);
  } else {
    expect(bounds!.width).toBeGreaterThanOrEqual(370);
    expect(bounds!.width).toBeLessThanOrEqual(390);
  }
  await modal.getByRole("button", { name: "업무 상세 닫기" }).click();
  await expect(modal).toHaveCount(0);
  await expect(first).toBeVisible();
});
