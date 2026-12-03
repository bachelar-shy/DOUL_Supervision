import type { RecordDTO, WorkItem, Workspace } from "../data/ui-contract";

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function first(record: RecordDTO, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = asText(record[key]) ?? asText(record.data?.[key]) ?? asText(record.metadata?.[key]);
    if (value) return value;
  }
  return null;
}

const knownPriority = new Set(["P1", "P2", "P3", "P4", "HIGH", "MEDIUM", "LOW", "CRITICAL"]);

export interface FieldTaskAttributes {
  assigneeId: string | null;
  assigneeName: string | null;
  dueAt: Date | null;
  startAt: Date | null;
  dueText: string | null;
  isOverdue: boolean;
  dueToday: boolean;
  priority: string | null;
  locationId: string | null;
  locationName: string | null;
  discipline: string | null;
  modifiedAt: Date | null;
}

function validDate(raw: string | null): Date | null {
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formattedDue(value: Date): string {
  return value.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

/** Read actual persisted task attributes. Never synthesize dates, people or approval states. */
export function fieldTaskAttributes(item: WorkItem, workspace: Workspace, now = new Date()): FieldTaskAttributes {
  const record = item.record;
  const assigneeId = first(record, "responsiblePartyId", "assigneePartyId", "assigneeId");
  const assigneeName = workspace.participants.find(person => person.partyId === assigneeId)?.name ?? null;
  const dueAt = validDate(first(record, "dueAt", "dueDate", "deadlineAt", "endDate"));
  const startAt = validDate(first(record, "startAt", "startDate", "startedAt"));
  const rawPriority = first(record, "priority") ?? asText(record.report?.priority);
  const priority = rawPriority && knownPriority.has(rawPriority.toUpperCase()) ? rawPriority.toUpperCase() : null;
  const locationId = first(record, "locationId");
  const locationName = workspace.locations?.find(location => location.id === locationId)?.name ?? null;
  const discipline = first(record, "discipline");
  const modifiedAt = validDate(first(record, "updatedAt", "lastModifiedAt", "createdAt"));
  const complete = new Set(["closed", "complete", "completed", "verified", "cancelled", "canceled", "rejected"]);
  const active = !complete.has((record.status ?? "").toLowerCase());
  const dueToday = !!dueAt && active && dueAt.toDateString() === now.toDateString();
  const isOverdue = !!dueAt && active && dueAt.getTime() < now.getTime() && !dueToday;
  return {
    assigneeId, assigneeName, dueAt, startAt,
    dueText: dueAt ? formattedDue(dueAt) : null,
    isOverdue, dueToday, priority, locationId,
    locationName, discipline, modifiedAt,
  };
}

export function filterDue(item: WorkItem, workspace: Workspace, filter: string, now: Date): boolean {
  if (filter === "all") return true;
  const attrs = fieldTaskAttributes(item, workspace, now);
  if (filter === "overdue") return attrs.isOverdue;
  if (filter === "today") return attrs.dueToday;
  if (filter === "unplanned") return !attrs.dueAt;
  if (filter === "scheduled") return !!attrs.dueAt;
  return true;
}

// Source of truth: app/schema/state_machines_v1.json.
// A unit test verifies that this presentation order stays aligned with the API contract.
export const fieldTaskWorkflowStatuses = {
  observations: ["candidate", "under_review", "confirmed", "rejected"],
  issues: ["open", "assigned", "in_progress", "ready_for_recheck", "reinspection", "closed",
    "rework_required", "cancelled", "superseded"],
  actions: ["draft", "assigned", "in_progress", "submitted", "verified", "rework_required", "closed", "cancelled"],
} as const;
