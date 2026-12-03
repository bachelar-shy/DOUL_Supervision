import { expect, test } from "@playwright/test";

/** A formal inspection can jump back to its authorized plan position.
 * The mocked index supplies only project-scoped data; a handoff token does not grant access.
 */
test("검측 업무에서 연결된 도면 핀으로 이동한다", async ({page}) => {
  let projectId = "";
  let inspectionId = "";
  const sheetId = "fieldwire-workbench-sheet-1";
  const pinId = "fieldwire-workbench-pin-1";
  await page.route("**/workspace", async route => {
    const response = await route.fetch();
    const workspace = await response.json();
    if (workspace?.project?.id) projectId = workspace.project.id;
    const inspection = workspace?.items?.find((item: {machine:string;record:{id:string}}) => item.machine === "inspection");
    if (inspection) inspectionId = inspection.record.id;
    await route.fulfill({response});
  });
  await page.route("**/drawing-sheets/pin-index", async route => {
    await route.fulfill({json:{count:inspectionId ? 1 : 0,items:inspectionId ? [{
      pinId, sheetId, kind:"inspection",comment:"검측 위치 확인",
      x:.35,y:.45,status:"linked",createdAt:"2026-11-18T00:00:00Z",
      lastActivityAt:"2026-11-18T00:00:00Z",replyCount:0,latestReply:null,
      recordRef:{objectType:"Inspection",objectId:inspectionId,version:1},
      sheetNumber:"A-101",sheetTitle:"검측 대상 위치",sheetRevision:"A",
    }] : []}});
  });
  await page.route("**/drawing-sets", async route => {
    await route.fulfill({json:{items:[{
      id:"fieldwire-workbench-set-1",projectId,fileName:"inspection-reference.pdf",folder:"A",
      pageCount:1,completedPages:1,status:"ready",createdAt:"2026-11-18T00:00:00Z",
      updatedAt:"2026-11-18T00:00:00Z",
    }]}});
  });
  await page.route("**/drawing-sheets", async route => {
    await route.fulfill({json:{count:1,items:[{
      id:sheetId,projectId,setId:"fieldwire-workbench-set-1",
      pageNo:1,version:1,number:"A-101",title:"검측 대상 위치",
      folder:"A",revision:"A",status:"ready",
      createdAt:"2026-11-18T00:00:00Z",updatedAt:"2026-11-18T00:00:00Z",
      hasPreview:true,hasThumb:true,drawingRef:null,bindingId:null,
    }]}});
  });
  await page.route("**/drawing-sheets/" + sheetId + "/pins", async route => {
    await route.fulfill({json:{count:1,items:[{
      id:pinId,sheetId,projectId,version:1,kind:"inspection",
      x:.35,y:.45,comment:"검측 위치 확인",status:"linked",
      recordRef:{objectType:"Inspection",objectId:inspectionId,version:1},
      createdAt:"2026-11-18T00:00:00Z",createdByRole:"SUP",
    }]}});
  });
  await page.goto("/#/inspections");
  const role = page.locator("header.topbar .role-picker select").last();
  await expect(role).toBeVisible();
  if (await role.inputValue() !== "SUP") await role.selectOption("SUP");
  await page.goto("/#/inspections");
  await expect(page.locator(".record-list button").first()).toBeVisible();
  expect(inspectionId).toBeTruthy();
  const target = page.locator(".record-list button").filter({hasText:inspectionId.slice(0,8)});
  if (await target.count()) await target.first().click();
  else await page.locator(".record-list button").first().click();
  const links = page.getByRole("region",{name:"업무와 연결된 도면 위치"});
  await expect(links).toBeVisible();
  await links.getByRole("button",{name:"A-101 검측 위치 열기"}).click();
  await expect(page).toHaveURL(/#\/drawings$/);
  await expect(page.getByRole("dialog",{name:/도면 이슈 상세/})).toBeVisible({timeout:15_000});
});
