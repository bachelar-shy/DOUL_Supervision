import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

function makePdf(pages = 3): Buffer {
  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n")];
  const offsets: number[] = [0];
  let position = chunks[0].length;
  const contents = new Map<number, string>();
  contents.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const ids: string[] = [];
  for (let index = 0; index < pages; index++) {
    const id = 3 + 2 * index;
    ids.push(id + " 0 R");
    contents.set(id, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] " +
      "/Resources << /Font << /F1 " + (3 + 2 * pages) + " 0 R >> >> /Contents " + (id + 1) + " 0 R >>");
    const text = "BT /F1 24 Tf 72 500 Td (DT-" + String(index + 1).padStart(2, "0") + ") Tj ET";
    contents.set(id + 1, "<< /Length " + Buffer.byteLength(text) + " >>\nstream\n" + text + "\nendstream");
  }
  contents.set(2, "<< /Type /Pages /Kids [" + ids.join(" ") + "] /Count " + pages + " >>");
  contents.set(3 + 2 * pages, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (let n = 1; n <= contents.size; n++) {
    offsets[n] = position;
    const block = Buffer.from(n + " 0 obj\n" + contents.get(n) + "\nendobj\n");
    chunks.push(block); position += block.length;
  }
  const xrefPosition = position;
  chunks.push(Buffer.from("xref\n0 " + (contents.size + 1) + "\n0000000000 65535 f \n"));
  for (let n = 1; n <= contents.size; n++)
    chunks.push(Buffer.from(String(offsets[n]).padStart(10, "0") + " 00000 n \n"));
  chunks.push(Buffer.from("trailer\n<< /Size " + (contents.size + 1) +
    " /Root 1 0 R >>\nstartxref\n" + xrefPosition + "\n%%EOF\n"));
  return Buffer.concat(chunks);
}

async function login(page: Page, role: "ADM" | "CON" | "SUP" | "OWN") {
  await page.goto("/");
  const chooser = page.locator('[data-ui-component="test-role-login"]');
  await expect(chooser).toBeVisible();
  await chooser.locator('button[data-test-role="' + role + '"]').click();
  await expect(page.getByRole("button", { name: "로그아웃", exact: true })).toBeVisible();
  await page.goto("/#/drawings");
  await expect(page.locator('[data-ui-component="drawing-sheet-workspace"]')).toBeVisible();
}

async function selectPinTool(view: Locator, label: string) {
  if (await view.evaluate(() => window.innerWidth < 768)) {
    const rail = view.getByRole("complementary", { name: "현재 도면의 검측·현장상황·이슈" });
    if (await rail.count()) await rail.getByRole("button", { name: "이슈 패널 닫기" }).click();
  }
  await view.getByRole("button", { name: "핀 도구" }).click();
  await view.getByRole("button", { name: label, exact: true }).click();
}

async function selectMarkupTool(view: Locator, label: string) {
  if (await view.evaluate(() => window.innerWidth < 768)) {
    const rail = view.getByRole("complementary", { name: "현재 도면의 검측·현장상황·이슈" });
    if (await rail.count()) await rail.getByRole("button", { name: "이슈 패널 닫기" }).click();
  }
  await view.getByRole("button", { name: "마크업 도구" }).click();
  await view.getByRole("button", { name: label, exact: true }).click();
}

async function placePinOnVisibleImage(view: Locator, xRatio: number, yRatio: number) {
  const frame = view.locator(".drawing-board-image-frame");
  const box = await frame.boundingBox();
  if (!box) throw new Error("Cannot locate current drawing image");
  // The mobile image shrinks to fit. Absolute desktop offsets can hit the
  // viewport behind the image and are not a usable field interaction.
  await frame.click({position: {
    x: Math.round(box.width * xRatio),
    y: Math.round(box.height * yRatio),
  }});
}

test("one PDF creates three independent thumbnail sheets and Fieldwire-like pane proportions", async ({ page }, testInfo) => {
  await login(page, "CON");
  const view = page.locator('[data-ui-component="drawing-sheet-workspace"]');
  await expect(view.getByRole("button", { name: "새 도면(PDF)" })).toBeVisible();
  const uniqueFolder = testInfo.project.name + "-3장-계단상세-" + randomUUID();
  await view.locator('input[type="file"]').setInputFiles({
    name: uniqueFolder + ".pdf", mimeType: "application/pdf", buffer: makePdf(3),
  });
  await expect(view.getByText(/PDF 3장이 분리 대상으로 등록되었습니다/)).toBeVisible();
  const folder = view.locator(".drawing-sheet-folder").filter({ hasText: uniqueFolder });
  await expect(folder).toBeVisible();
  await expect(folder.locator("button.drawing-sheet-card")).toHaveCount(3);
  await expect(folder.locator("button.drawing-sheet-card").first().locator("img")).toBeVisible({ timeout: 20000 });
  await folder.locator("button.drawing-sheet-card").nth(1).click();
  await expect(view).toHaveAttribute("data-view", "viewer");
  await expect(view.locator(".drawing-board-image-frame img")).toBeVisible({ timeout: 15000 });
  // The plan, not the document, owns Windows mouse wheel zoom. Keep the point
  // under the mouse anchored while drawing pins and annotations move with it.
  if (testInfo.project.name === "desktop") {
    const viewport = view.locator(".drawing-board-viewport");
    const frame = view.locator(".drawing-board-image-frame");
    const before = await frame.boundingBox();
    if (!before) throw new Error("Drawing image frame missing");
    const pointer = { x: before.x + before.width * .62, y: before.y + before.height * .58 };
    const pointBefore = { x: (pointer.x - before.x) / before.width, y: (pointer.y - before.y) / before.height };
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page.mouse.move(pointer.x, pointer.y);
    await page.mouse.wheel(0, -160);
    await expect.poll(async () => Number(await viewport.getAttribute("data-zoom"))).toBeGreaterThan(1);
    const after = await frame.boundingBox();
    if (!after) throw new Error("Drawing image frame lost after wheel zoom");
    expect(after.width).toBeGreaterThan(before.width);
    expect(Math.abs((pointer.x - after.x) / after.width - pointBefore.x)).toBeLessThan(.02);
    expect(Math.abs((pointer.y - after.y) / after.height - pointBefore.y)).toBeLessThan(.02);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    const previousZoom = await viewport.getAttribute("data-zoom");
    const toolBox = await view.locator(".drawing-board-tools").boundingBox();
    if (!toolBox) throw new Error("Drawing toolbar missing");
    await page.mouse.move(toolBox.x + 12, toolBox.y + 12);
    await page.mouse.wheel(0, -80);
    expect(await viewport.getAttribute("data-zoom")).toBe(previousZoom);
    await page.mouse.move(pointer.x, pointer.y);
    await page.mouse.wheel(0, 160);
    await expect.poll(async () => Number(await viewport.getAttribute("data-zoom"))).toBeCloseTo(1, 2);
  }
  const rail = view.getByRole("complementary", { name: "현재 도면의 검측·현장상황·이슈" });
  if (testInfo.project.name === "phone") {
    await expect(rail).toHaveCount(0);
    await view.getByRole("button", { name: "이슈 목록" }).click();
  }
  await expect(rail).toBeVisible();
  const box = await rail.boundingBox();
  if (testInfo.project.name === "phone") {
    const workspaceBox = await view.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual((workspaceBox?.width ?? 0) - 2);
    expect(box?.height).toBeLessThanOrEqual(310);
    const plan = await view.locator(".drawing-board-viewport").boundingBox();
    expect((box?.y ?? 0) - (plan?.y ?? 0)).toBeGreaterThanOrEqual(130);
    await rail.getByRole("button", { name: "이슈 패널 펼치기" }).click();
    const large = await rail.boundingBox();
    expect((large?.height ?? 0)).toBeGreaterThan((box?.height ?? 0) + 120);
    await rail.getByRole("button", { name: "이슈 패널 줄이기" }).click();
    await view.getByRole("button", { name: "이슈 목록" }).click();
  } else {
    expect(box?.width).toBeGreaterThanOrEqual(215);
    expect(box?.width).toBeLessThanOrEqual(245);
  }
  const main = await view.locator(".drawing-sheet-board").boundingBox();
  expect(main?.width).toBeGreaterThan(testInfo.project.name === "phone" ? 320 : 600);
  await expect(view.getByRole("toolbar", { name: "도면 탐색과 작업 도구" })).toBeVisible();
  await view.getByRole("button", { name: "확대", exact: true }).click();
  await view.getByRole("button", { name: "도면 맞춤" }).click();
  await view.getByRole("button", { name: "다음 도면" }).click();
  await expect(view.locator(".drawing-board-current-label")).toContainText("Sheet-003");
  await view.getByRole("button", { name: "이전 도면" }).click();
  await expect(view.locator(".drawing-board-current-label")).toContainText("Sheet-002");
  await view.getByRole("button", { name: "도면 빠른 전환" }).click();
  await expect(view.getByRole("group", { name: "도면 빠른 전환 목록" })).toBeVisible();
  await view.getByRole("searchbox", { name: "빠른 도면 검색" }).fill("Sheet-003");
  await view.locator(".drawing-sheet-jump-list > button").filter({ hasText: uniqueFolder }).filter({ hasText: "Sheet-003" }).click();
  await expect(view.locator(".drawing-board-current-label")).toContainText("Sheet-003");
  await view.getByRole("button", { name: "이전 도면" }).click();
  await expect(view.locator(".drawing-board-current-label")).toContainText("Sheet-002");

  await view.getByRole("button", { name: "도면 더보기" }).click();
  await view.getByRole("button", { name: "도면번호·도면명 수정" }).click();
  const modal = view.getByRole("dialog", { name: "도면 정보 수정" });
  await modal.getByLabel("도면번호").fill("DT-05A");
  await modal.getByLabel("도면명").fill("계단 2 상세도");
  await modal.getByRole("button", { name: "저장" }).click();
  await expect(view.locator(".drawing-board-current-label")).toContainText("DT-05A");
  await selectPinTool(view, "지적·이슈 핀 추가");
  await placePinOnVisibleImage(view, .55, .55);
  const form = view.getByRole("form", { name: "도면 마크업 핀 작성" });
  await expect(form.getByText("도면 위치 선택 완료", { exact: false })).toBeVisible();
  await form.getByRole("textbox", { name: "내용" }).fill("보 부위 간섭 확인 필요 - 합성 테스트");
  await form.getByRole("button", { name: "핀 저장" }).click();
  await expect(rail.locator(".drawing-issue-row")).toHaveCount(1);
  await expect(view.locator(".drawing-sheet-marker.issue")).toHaveCount(1);
  await rail.locator(".drawing-issue-row").click();
  await expect(view.getByRole("dialog", { name: /도면 이슈 상세/ })).toBeVisible();
  await view.getByRole("button", { name: "이슈 상세 닫기" }).click();
  await expect(view.locator(".drawing-sheet-marker.issue.active")).toHaveCount(1);

  // On the same sheet, inspection and site-status markers must appear beside the issue.
  for (const pinCase of [
    { button: "검측 핀 추가", label: "합성 검측 위치 확인", marker: "inspection" },
    { button: "현장상황 핀 추가", label: "합성 현장상황 위치 기록", marker: "site" },
  ]) {
    await selectPinTool(view, pinCase.button);
    const coordinate = pinCase.marker === "inspection" ? { x: .37, y: .66 } : { x: .68, y: .35 };
    await placePinOnVisibleImage(view, coordinate.x, coordinate.y);
    const pinForm = view.getByRole("form", { name: "도면 마크업 핀 작성" });
    await expect(pinForm.getByText("도면 위치 선택 완료", { exact: false })).toBeVisible();
    await pinForm.getByRole("textbox", { name: "내용" }).fill(pinCase.label);
    await pinForm.getByRole("button", { name: "핀 저장" }).click();
    await expect(view.locator(".drawing-sheet-marker." + pinCase.marker)).toHaveCount(1);
    await expect(rail.locator(".drawing-issue-row").getByText(pinCase.label, { exact: true })).toBeVisible();
  }
  await expect(rail.locator(".drawing-issue-row")).toHaveCount(3);
  await rail.getByRole("button", { name: "검측 1" }).click();
  await expect(rail.locator(".drawing-issue-row")).toHaveCount(1);
  await expect(view.locator(".drawing-sheet-marker.inspection")).toHaveCount(1);
  await expect(view.locator(".drawing-sheet-marker.issue")).toHaveCount(0);
  await rail.getByRole("button", { name: "전체 3" }).click();
  await expect(view.locator(".drawing-sheet-marker.issue")).toHaveCount(1);
  if (testInfo.project.name === "phone") await rail.getByRole("button", { name: "이슈 패널 펼치기" }).click();
  await rail.getByRole("searchbox", { name: "현재 도면 이슈 검색" }).fill("간섭");
  await expect(rail.locator(".drawing-issue-row")).toHaveCount(1);
  await expect(view.locator(".drawing-sheet-marker")).toHaveCount(1);
  await rail.getByRole("searchbox", { name: "현재 도면 이슈 검색" }).fill("");
  if (testInfo.project.name === "phone") await rail.getByRole("button", { name: "이슈 패널 줄이기" }).click();
  await view.getByRole("button", { name: "도면 표시 항목" }).click();
  await view.getByRole("group", { name: "도면 표시 레이어" }).getByRole("checkbox", { name: /이슈·검측 핀/ }).uncheck();
  await expect(view.locator(".drawing-sheet-marker")).toHaveCount(0);
  await view.getByRole("group", { name: "도면 표시 레이어" }).getByRole("checkbox", { name: /이슈·검측 핀/ }).check();
  await expect(view.locator(".drawing-sheet-marker")).toHaveCount(3);
  await view.getByRole("button", { name: "도면 표시 항목" }).click();
  if (process.env.DOUL_LAYOUT_SHOTS === "1") {
    const rects = await page.evaluate(() => {
      const selectors = [".drawing-sheet-workspace", ".drawing-sheet-viewer", ".drawing-sheet-board",
        ".drawing-board-viewport", ".drawing-board-tools", ".drawing-sheet-issue-rail", ".drawing-board-bottom",
        ".main-shell", ".app-shell", "main"];
      return Object.fromEntries(selectors.map(selector => {
        const element = document.querySelector(selector);
        const rect = element?.getBoundingClientRect();
        return [selector, rect ? {top:Math.round(rect.top),bottom:Math.round(rect.bottom),
          width:Math.round(rect.width),height:Math.round(rect.height)} : null];
      }));
    });
    console.log("LAYOUT_GEOMETRY", testInfo.project.name, JSON.stringify(rects));
    await page.screenshot({ path: testInfo.outputPath("redesigned-plan-view.png") });
  }
  // A markup is a separate, durable overlay rather than an edit of the source PDF.
  await selectMarkupTool(view, "사각형");
  const overlay = view.locator("svg.drawing-board-markup-layer");
  const dimensions = await overlay.boundingBox();
  expect(dimensions).not.toBeNull();
  if (!dimensions) throw new Error("Markup overlay bounds unavailable");
  await page.mouse.move(dimensions.x + dimensions.width * 0.2, dimensions.y + dimensions.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(dimensions.x + dimensions.width * 0.6, dimensions.y + dimensions.height * 0.5, {steps: 4});
  await page.mouse.up();
  await expect(overlay.locator(":scope > g")).toHaveCount(1);
  await expect(overlay.locator("g > rect")).toHaveCount(1);
  await view.getByRole("button", { name: "마크업 실행취소" }).click();
  await expect(overlay.locator(":scope > g")).toHaveCount(0);
  await view.getByRole("button", { name: "마크업 다시 실행" }).click();
  await expect(overlay.locator(":scope > g")).toHaveCount(1);

  // The revision cloud is a curved SVG path, not the former dashed rectangle.
  await selectMarkupTool(view, "수정구름");
  await page.mouse.move(dimensions.x + dimensions.width * 0.15, dimensions.y + dimensions.height * 0.62);
  await page.mouse.down();
  await page.mouse.move(dimensions.x + dimensions.width * 0.54, dimensions.y + dimensions.height * 0.82, { steps: 7 });
  await page.mouse.up();
  await expect(overlay.locator(":scope > g")).toHaveCount(2);
  await expect(overlay.locator("g > path")).toHaveCount(1);
  const cloudPath = await overlay.locator("g > path").getAttribute("d");
  expect(cloudPath).toMatch(/Q [\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+/);

  // Fieldwire markup parity: uncalibrated measurements cannot be stored.
  // Calibrated length is saved as text; deleting a markup is reversible.
  await selectMarkupTool(view, "거리 측정");
  const lineWidth = view.getByRole("combobox", { name: "마크업 선 굵기" });
  await lineWidth.selectOption("4");
  const measureWidth = view.getByRole("spinbutton", { name: "도면 전체 폭(mm)" });
  const bounds = await overlay.boundingBox();
  if (!bounds) throw new Error("Measured sheet unavailable");
  const draw = async () => {
    await page.mouse.move(bounds.x + bounds.width * .68, bounds.y + bounds.height * .50);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * .83, bounds.y + bounds.height * .60, {steps:8});
    await page.mouse.up();
  };
  await draw();
  // Uncalibrated measurement is rejected; on phones the issue rail stays collapsed.
  await expect(overlay.locator(":scope > g")).toHaveCount(2);
  await measureWidth.fill("40000");
  await draw();
  await expect(overlay.locator(":scope > g")).toHaveCount(3);
  await expect(overlay.locator("g > text").filter({hasText:/mm/})).toHaveCount(1);
  await view.getByRole("button", { name: "이동 도구" }).click();
  await view.getByRole("button", { name: "전체 도면" }).click();
  await view.locator(".drawing-sheet-folder").filter({ hasText: uniqueFolder })
    .locator(".drawing-sheet-card").filter({ hasText: "DT-05A" }).click();
  await expect(view.locator("svg.drawing-board-markup-layer > g")).toHaveCount(3);
  await expect(view.locator("svg.drawing-board-markup-layer g > text").filter({hasText:/mm/})).toHaveCount(1);
  await selectMarkupTool(view, "마크업 삭제");
  const afterReload = view.locator("svg.drawing-board-markup-layer");
  const fresh = await afterReload.boundingBox();
  if (!fresh) throw new Error("Reloaded markup overlay unavailable");
  await page.mouse.click(fresh.x + fresh.width * .755, fresh.y + fresh.height * .55);
  await expect(view.locator("svg.drawing-board-markup-layer > g")).toHaveCount(2);
  await view.getByRole("button", { name: "마크업 실행취소" }).click();
  await expect(view.locator("svg.drawing-board-markup-layer > g")).toHaveCount(3);
  await view.getByRole("button", { name: "마크업 다시 실행" }).click();
  await expect(view.locator("svg.drawing-board-markup-layer > g")).toHaveCount(2);

  // Each visible markup tool creates a real, reversible persisted record.
  for (const [toolName, selector] of [
    ["자유선", "g > polyline"],
    ["직선", "g > line"],
    ["화살표", "g > polyline"],
    ["원·타원", "g > ellipse"],
    ["문자", "g > text"],
  ] as const) {
    await selectMarkupTool(view, toolName);
    if (toolName === "문자") await view.getByRole("textbox", { name: "마크업 문자" }).fill("현장 확인 필요");
    const drawingBounds = await view.locator("svg.drawing-board-markup-layer").boundingBox();
    if (!drawingBounds) throw new Error(toolName + " overlay bounds unavailable");
    await page.mouse.move(drawingBounds.x + drawingBounds.width * .32, drawingBounds.y + drawingBounds.height * .54);
    await page.mouse.down();
    if (toolName !== "문자") {
      await page.mouse.move(drawingBounds.x + drawingBounds.width * .45,
        drawingBounds.y + drawingBounds.height * .57, {steps:8});
    }
    await page.mouse.up();
    await expect(overlay.locator(":scope > g")).toHaveCount(3);
    await expect(view.locator("svg.drawing-board-markup-layer " + selector).first()).toBeVisible();
    await view.getByRole("button", { name: "마크업 실행취소" }).click();
    await expect(overlay.locator(":scope > g")).toHaveCount(2);
  }
  await view.getByRole("button", { name: "이동 도구" }).click();


  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await login(page, "CON");
  await expect(view).toHaveAttribute("data-view", "catalog");
  await view.locator(".drawing-sheet-folder").filter({ hasText: uniqueFolder }).locator(".drawing-sheet-card").filter({ hasText: "DT-05A" }).click();
  if (testInfo.project.name === "phone") await view.getByRole("button", { name: "이슈 목록" }).click();
  await expect(view.locator(".drawing-markup-rail-count")).toContainText("2개");
  await expect(view.locator("svg.drawing-board-markup-layer g > path")).toHaveCount(1);
  await expect(rail.locator(".drawing-issue-row")).toHaveCount(3);
  for (const label of ["보 부위 간섭 확인 필요 - 합성 테스트", "합성 검측 위치 확인", "합성 현장상황 위치 기록"]) {
    await expect(rail.getByText(label, { exact: false })).toBeVisible();
  }
});

test("owner reads only the intended sheet but cannot upload or create issue", async ({ page }, testInfo) => {
  await login(page, "ADM");
  const view = page.locator('[data-ui-component="drawing-sheet-workspace"]');
  // Other browser cases intentionally retain their drawings. Identify only
  // the PDF uploaded by this case, not the full project's cumulative count.
  const folderName = testInfo.project.name + "-owner-permissions-" + randomUUID();
  await view.locator('input[type="file"]').setInputFiles({
    name: folderName + ".pdf", mimeType: "application/pdf", buffer: makePdf(1),
  });
  const folder = view.locator(".drawing-sheet-folder").filter({ hasText: folderName });
  await expect(folder.locator(".drawing-sheet-card")).toHaveCount(1);
  await expect(folder.locator(".drawing-sheet-card img")).toBeVisible({ timeout: 20000 });
  await folder.locator(".drawing-sheet-card").click();
  await expect(view.locator(".drawing-board-image-frame img")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await login(page, "OWN");
  await expect(view.getByRole("button", { name: "새 도면(PDF)" })).toHaveCount(0);
  const ownerFolder = view.locator(".drawing-sheet-folder").filter({ hasText: folderName });
  await expect(ownerFolder.locator(".drawing-sheet-card")).toHaveCount(1);
  await ownerFolder.locator(".drawing-sheet-card").click();
  await expect(view.getByRole("button", { name: "새 이슈 마크" })).toHaveCount(0);
  await expect(view.getByRole("button", { name: "지적·이슈 핀 추가" })).toHaveCount(0);
  await expect(view.locator(".drawing-board-image-frame img")).toBeVisible({ timeout: 15000 });
});

test("mobile 390px stays on sheet and opens issue panel", async ({ page }, testInfo) => {
  if (testInfo.project.name !== "phone") return;
  await login(page, "SUP");
  const view = page.locator('[data-ui-component="drawing-sheet-workspace"]');
  const folderName = "mobile-issue-rail-" + randomUUID();
  await view.locator('input[type="file"]').setInputFiles({
    name: folderName + ".pdf", mimeType: "application/pdf", buffer: makePdf(1),
  });
  const folder = view.locator(".drawing-sheet-folder").filter({ hasText: folderName });
  await expect(folder.locator(".drawing-sheet-card")).toHaveCount(1);
  await expect(folder.locator(".drawing-sheet-card img")).toBeVisible({ timeout: 20000 });
  await folder.locator(".drawing-sheet-card").click();
  await expect(view.locator(".drawing-board-tools")).toBeVisible();
  await expect(view.getByRole("complementary", { name: "현재 도면의 검측·현장상황·이슈" })).toHaveCount(0);
  await view.getByRole("button", { name: "이슈 목록" }).click();
  await expect(view.getByRole("complementary", { name: "현재 도면의 검측·현장상황·이슈" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
});

test("supervisor verifies an original PDF titleblock and owner sees read-only status", async ({ page }, testInfo) => {
  await login(page, "SUP");
  const view = page.locator('[data-ui-component="drawing-sheet-workspace"]');
  const folderName = testInfo.project.name + "-review-titleblock-" + randomUUID();
  await view.locator('input[type="file"]').setInputFiles({
    name: folderName + ".pdf", mimeType: "application/pdf", buffer: makePdf(1),
  });
  const folder = view.locator(".drawing-sheet-folder").filter({ hasText: folderName });
  await expect(folder.locator(".drawing-sheet-card")).toHaveCount(1);
  await expect(folder.locator(".drawing-sheet-card img")).toBeVisible({ timeout: 20000 });
  await folder.locator(".drawing-sheet-card").click();
  await expect(view.getByText("원본정보 미확인")).toBeVisible();
  // Regression: at 390px the review action must not be behind the revision button.
  await view.getByRole("button", { name: "도면 더보기" }).click();
  const reviewAction = view.getByRole("button", { name: "도면정보 검수" });
  const versionAction = view.getByRole("button", { name: "도면 버전 관리" });
  const reviewBox = await reviewAction.boundingBox();
  const revisionBox = await versionAction.boundingBox();
  expect(reviewBox).not.toBeNull();
  expect(revisionBox).not.toBeNull();
  if (!reviewBox || !revisionBox) throw new Error("Drawing commandbar action missing");
  const overlap = reviewBox.x < revisionBox.x + revisionBox.width
    && revisionBox.x < reviewBox.x + reviewBox.width
    && reviewBox.y < revisionBox.y + revisionBox.height
    && revisionBox.y < reviewBox.y + reviewBox.height;
  expect(overlap, "titleblock review must not overlap version actions").toBe(false);
  await reviewAction.click();
  const dialog = view.getByRole("dialog", { name: "도면정보 검수" });
  await expect(dialog.getByText("원본 PDF 표제란 자동 추출")).toBeVisible();
  await dialog.getByLabel("도면번호").fill("DV-51");
  await dialog.getByLabel("도면명").fill("Verified Architectural Detail");
  await dialog.getByLabel("검수 의견").fill("Reviewed the page titleblock, no formal issue approval");
  await dialog.getByRole("button", { name: "검수 기록" }).click();
  await expect(view.getByText("원본정보 확인됨")).toBeVisible();
  await expect(view.locator(".drawing-board-current-label")).toContainText("DV-51");

  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await login(page, "OWN");
  await view.locator(".drawing-sheet-folder").filter({ hasText: folderName })
    .locator(".drawing-sheet-card").click();
  await expect(view.getByText("원본정보 확인됨")).toBeVisible();
  await expect(view.getByRole("button", { name: "도면정보 검수" })).toHaveCount(0);
});
