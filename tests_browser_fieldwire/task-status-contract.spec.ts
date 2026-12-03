import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fieldTaskWorkflowStatuses } from "../apps/web/src/pages/field-task-metadata";

test("task board statuses match the supervision state-machine contract", () => {
  const path = resolve(process.cwd(), "app/schema/state_machines_v1.json");
  const schema = JSON.parse(readFileSync(path, "utf8")) as {
    machines: Record<string, { states: string[] }>;
  };
  const mapped = { observations: "observation", issues: "issue", actions: "action" } as const;
  for (const route of Object.keys(mapped) as (keyof typeof mapped)[]) {
    const fromSchema = schema.machines[mapped[route]].states;
    expect([...fieldTaskWorkflowStatuses[route]]).toEqual(fromSchema);
  }
});
