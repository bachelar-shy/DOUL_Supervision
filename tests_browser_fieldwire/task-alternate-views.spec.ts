import { expect, test } from "@playwright/test";
import { measuredDistanceLabel } from "../apps/web/src/data/drawing-markup-toolkit";

test("Fieldwire-style task views: board, calendar, gantt, analytics and current filters", async ({ page }) => {
  await page.goto("/#/issues");
  const group = page.getByRole("group", { name: "업무 보기 방식" });
  const toolbar = page.locator('[data-ui-component="workbench-list-toolbar"]');
  await expect(group).toBeVisible();

  await group.getByRole("button", { name: "달력" }).click();
  const calendar = page.locator('[data-ui-component="field-task-calendar"]');
  await expect(calendar).toBeVisible();
  await expect(calendar.getByRole("grid", { name: "업무 달력" })).toBeVisible();
  await calendar.getByRole("group", { name: "달력 기간" }).getByRole("button", { name: "주" }).click();
  await expect(calendar.getByRole("gridcell")).toHaveCount(7);
  await calendar.getByRole("group", { name: "달력 기간" }).getByRole("button", { name: "일" }).click();
  await expect(calendar.getByRole("gridcell")).toHaveCount(1);
  await calendar.getByRole("button", { name: "이전 기간" }).click();
  await calendar.getByRole("button", { name: "다음 기간" }).click();
  await calendar.getByRole("group", { name: "달력 기간" }).getByRole("button", { name: "월" }).click();
  expect(await calendar.getByRole("gridcell").count()).toBeGreaterThan(27);

  await group.getByRole("button", { name: "간트" }).click();
  const gantt = page.locator('[data-ui-component="field-task-gantt"]');
  await expect(gantt).toBeVisible();
  await expect(gantt.getByRole("heading", { name: /5주/ })).toBeVisible();
  await gantt.getByRole("button", { name: "간트 다음 기간" }).click();
  await gantt.getByRole("button", { name: "간트 이전 기간" }).click();

  await group.getByRole("button", { name: "분석" }).click();
  const analytics = page.locator('[data-ui-component="field-task-analytics"]');
  await expect(analytics).toBeVisible();
  await expect(analytics.getByRole("region", { name: "우선순위별 작업" })).toBeVisible();
  await expect(analytics.getByRole("region", { name: "상태별 작업" })).toBeVisible();
  await expect(analytics.locator(".fw-analytics-kpi")).toHaveCount(5);
  await toolbar.getByRole("searchbox", { name: "업무 검색" }).fill("INVALID_239E4");
  await expect(analytics.getByText("집계할 작업이 없습니다.")).toBeVisible();
  await expect(analytics.locator(".fw-analytics-kpi").first()).toContainText("0");

  await toolbar.getByRole("searchbox", { name: "업무 검색" }).fill("");
  await group.getByRole("button", { name: "목록" }).click();
  await expect(page.locator('[data-ui-component="field-task-rows"]')).toBeVisible();
  await group.getByRole("button", { name: "보드" }).click();
  await expect(page.locator('[data-ui-component="field-task-board"]')).toBeVisible();
});

test("registered task dates create interval bars and single-date milestones, not invented spans", async ({ page }) => {
  await page.route("**/workspace", async route => {
    const response = await route.fetch();
    const body = await response.json();
    const sample = body.items?.find((item: { machine: string }) => item.machine === "issue");
    if (!sample) return route.fulfill({ response });
    const now = new Date();
    const local = (days: number) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12, 0);
      return d.toISOString();
    };
    const additional = [
      { id: "00000000-0000-4000-8000-000000009010", title: "기간등록 작 업", startAt: local(1), dueAt: local(7) },
      { id: "00000000-0000-4000-8000-000000009011", title: "단일마감 작 업", dueAt: local(3) },
    ].map((data: Record<string,string>) => ({
      ...sample,
      actions: [],
      record: { ...sample.record, ...data, workName: data.title, priority: "P1", status: "in_progress" },
    }));
    await route.fulfill({ response, json: { ...body, items: [...body.items, ...additional] } });
  });
  await page.goto("/#/issues");
  const view = page.getByRole("group", { name: "업무 보기 방식" });
  await view.getByRole("button", { name: "간트" }).click();
  const gantt = page.locator('[data-ui-component="field-task-gantt"]');
  await expect(gantt).toBeVisible();
  await expect(gantt.locator('[data-bar-type="range"]')).toHaveCount(1);
  expect(await gantt.locator('[data-bar-type="milestone"]').count()).toBeGreaterThanOrEqual(1);
  await expect(gantt.getByText("기간등록 작 업")).toBeVisible();
  await expect(gantt.getByText("단일마감 작 업")).toBeVisible();
  await view.getByRole("button", { name: "달력" }).click();
  const calendar = page.locator('[data-ui-component="field-task-calendar"]');
  await expect(calendar.getByRole("button", { name: /기간등록 작 업/ })).toHaveCount(2);
});

test("work details load authorized audit events and show dedicated history filter", async ({ page }) => {
  await page.goto("/#/issues");
  const group = page.getByRole("group", { name: "업무 보기 방식" });
  await group.getByRole("button", { name: "목록" }).click();
  const card = page.locator('[data-ui-component="field-task-rows"] .field-task-card').first();
  await expect(card).toBeVisible();
  await card.click();
  const detail = page.getByRole("dialog", { name: "업무 상세", exact: true });
  await expect(detail).toBeVisible();
  const audit = detail.getByRole("region", { name: "공식 변경이력" });
  await expect(audit).toBeVisible();
  await expect(audit.getByRole("heading", { name: /공식 변경이력/ })).toBeVisible();
  const activity = detail.getByRole("combobox", { name: "작업 활동 필터" });
  await activity.selectOption("history");
  await expect(audit).toBeVisible();
  await expect(detail.getByRole("region", { name: "업무별 대화" })).toHaveCount(0);
  await activity.selectOption("discussion");
  await expect(audit).toHaveCount(0);
  await expect(detail.getByRole("region", { name: "업무별 대화" })).toBeVisible();
});


test("drawing measurement uses calibrated image aspect and refuses uncalibrated numbers", async () => {
  const points = [{ x: 0.2, y: 0.2 }, { x: 0.2, y: 0.4 }];
  expect(measuredDistanceLabel(points, 10000, 0.5)).toBe("1000.0 mm");
  expect(measuredDistanceLabel(points, 10000, 2)).toBe("4000.0 mm");
  expect(measuredDistanceLabel(points, null, 0.5)).toBeNull();
  expect(measuredDistanceLabel(points, 0, 0.5)).toBeNull();
  expect(measuredDistanceLabel(points, 10000, Number.NaN)).toBeNull();
  expect(measuredDistanceLabel([], 10000, 0.5)).toBeNull();
});
