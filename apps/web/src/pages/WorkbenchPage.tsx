import { recordVersionLabel } from "../labels";
import { RecordDetails } from "./RecordDetails";
import { FieldChecklistPanel } from "./FieldChecklistPanel";
import { FieldTaskDiscussions } from "./FieldTaskDiscussions";
import { FieldDiscussionAlertsPanel } from "./FieldDiscussionAlertsPanel";
import { RecordDrawingLinks } from "./RecordDrawingLinks";
import { FieldTaskWorkspace } from "./FieldTaskWorkspace";
import type { SupervisionClient } from "../data/supervision-client";
import { InspectionAuthoringPanel } from "./InspectionAuthoringPanel";
import { InspectionCaseFlowPanel } from "./parallel/InspectionCaseFlowPanel";
import { ActionAuthoringPanel } from "./parallel/ActionAuthoringPanel";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  CommandDescriptor,
  HumanRole,
  RecordDTO,
  WorkItem,
  Workspace,
} from "../data/ui-contract";
import { describeCommandAvailability } from "../data/ui-presentation";
import { commands, states } from "../labels";
import { EmptyState, StatusBadge } from "../ui";
import { ActionGate, DetailPane, StatusBoundaryGroup } from "../ui/catalog";
import { OwnerReportTemplate, WorkbenchTemplate } from "../ui/templates";
import { machineForRoute, machineLabels, routes } from "../app/routes";
import { PageBoundary } from "./PageBoundary";
import { FloorPlan, Icon, RecordList } from "./shared";
import { recordTitle } from "./record-utils";

export interface WorkbenchPageProps {
  route: string;
  role: HumanRole;
  workspace: Workspace;
  selected: string | null;
  current: WorkItem | null;
  online: boolean;
  onSelect: (id: string | null) => void;
  onOpenCommand: (item: WorkItem, action: CommandDescriptor) => void;
  client: SupervisionClient;
  onChanged: () => Promise<void>;
  onInspectionCreated: (record: RecordDTO) => Promise<void>;
  onActionCreated: (record: RecordDTO) => Promise<void>;
  onCreateIssue: (item: WorkItem) => Promise<void>;
}

export function WorkbenchPage({
  route,
  role,
  workspace,
  selected,
  current,
  online,
  onSelect,
  onOpenCommand,
  client,
  onChanged,
  onInspectionCreated,
  onActionCreated,
  onCreateIssue,
}: WorkbenchPageProps) {
  const { t } = useTranslation();
  const [newInspectionOpen, setNewInspectionOpen] = useState(false);
  const [newActionOpen, setNewActionOpen] = useState(false);
  const [listSearch, setListSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [listSort, setListSort] = useState<"recent" | "name">("recent");
  useEffect(() => {
    setListSearch("");
    setStatusFilter("all");
  }, [route]);
  const routeDefinition = routes.find((item) => item.id === route);
  const routeTitle = routeDefinition
    ? t(routeDefinition.labelKey ?? "", { defaultValue: routeDefinition.label })
    : route;
  const WorkbenchLayout =
    route === "owner" ? OwnerReportTemplate : WorkbenchTemplate;
  const machines = machineForRoute[route] || [];
  const visibleItems = workspace.items.filter((item) =>
    machines.includes(item.machine),
  );
  const knownStatuses = [...new Set(visibleItems.map((item) => item.record.status).filter((status): status is string => Boolean(status)))];
  const filteredItems = visibleItems
    .filter((item) => (statusFilter === "all" || item.record.status === statusFilter)
      && (!listSearch.trim() || (
        recordTitle(item.record) + " " + item.record.id + " " + (item.record.status ?? "")
      ).toLocaleLowerCase().includes(listSearch.trim().toLocaleLowerCase())));
  // Keep the server's original list order unless the user selects name sorting.
  if (listSort === "name") filteredItems.sort((a, b) =>
    recordTitle(a.record).localeCompare(recordTitle(b.record)));

  // The filters belong beside the view selector, not in a separate full-width
  // row above the records. Moving the same controlled inputs preserves state.
  const topToolbar = (
          <div className="workbench-list-toolbar" data-ui-component="workbench-list-toolbar">
            <label className="workbench-list-search">
              <span className="sr-only">{t("workbench.filter.search")}</span>
              <input type="search" aria-label={t("workbench.filter.search")} placeholder={t("workbench.filter.placeholder")}
                value={listSearch} onChange={(event) => setListSearch(event.target.value)} />
            </label>
            <select aria-label={t("workbench.filter.status")} title={t("workbench.filter.statusTitle")} value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">{t("workbench.filter.allStatuses")}</option>
              {knownStatuses.map((status) => <option value={status} key={status}>
                {states[status] || status}
              </option>)}
            </select>
            <select aria-label={t("workbench.filter.sort")} title={t("workbench.filter.sortTitle")} value={listSort}
              onChange={(event) => setListSort(event.target.value as "recent" | "name")}>
              <option value="recent">{t("workbench.filter.originalOrder")}</option>
              <option value="name">{t("workbench.filter.byName")}</option>
            </select>
            <span className="workbench-list-count">{t("workbench.filter.count", { filtered: filteredItems.length, total: visibleItems.length })}</span>
          </div>
  );

  if (route === "issues" || route === "actions" || route === "observations") {
    return <FieldTaskWorkspace route={route} role={role} workspace={workspace}
      selected={selected} current={current} online={online} client={client}
      onSelect={onSelect} onOpenCommand={onOpenCommand}
      onActionCreated={onActionCreated} onCreateIssue={onCreateIssue}/>;
  }

  return (
    <PageBoundary name={route} data-workbench-route={route}>
      <WorkbenchLayout hasDetail={!!current} topToolbar={topToolbar}>
        <section className="panel list-pane">
          {/* The active menu already has the page h1; keep the list's
              accessible heading without repeating the title visually. The
              list count belongs to the shared search and view toolbar. */}
          <h2 className="sr-only">{t("workbench.listTitle", { title: routeTitle })}</h2>
          {route === "inspections" && role === "CON" && (
            <div className="grid gap-2" data-ui-component="new-inspection-entry">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("workbench.inspectionCreateDescription")}</p>
                <button type="button" className="primary" style={{ minHeight: 44 }}
                  aria-expanded={newInspectionOpen} onClick={() => setNewInspectionOpen(value => !value)}>
                  {newInspectionOpen ? t("workbench.closeCreate") : t("workbench.inspectionCreate")}
                </button>
              </div>
              {newInspectionOpen && <InspectionAuthoringPanel client={client} workspace={workspace}
                online={online} onCreated={async record => { await onInspectionCreated(record); setNewInspectionOpen(false); }} />}
            </div>
          )}
          {route === "inspections" && role !== "CON" && (
            <p className="rounded border p-3 text-sm" role="note">
              {t("workbench.inspectionCreateOtherRoles")}
            </p>
          )}
          {route === "actions" && role !== "OWN" && (
            <div className="grid gap-2" data-ui-component="new-action-entry">
              <div className="flex flex-wrap items-center items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("workbench.actionCreateDescription")}</p>
                <button type="button" className="primary" style={{ minHeight: 44 }}
                  aria-expanded={newActionOpen} onClick={() => setNewActionOpen(value => !value)}>
                  {newActionOpen ? t("workbench.closeCreate") : t("workbench.actionCreate")}
                </button>
              </div>
              {newActionOpen && <ActionAuthoringPanel client={client} workspace={workspace}
                online={online} onCreated={onActionCreated} />}
            </div>
          )}
          <RecordList
            items={filteredItems}
            selected={selected}
            onSelect={(item) => onSelect(item.record.id)}
          />
          {route === "inspections" && role === "CON" && (
            <InspectionCaseFlowPanel client={client} workspace={workspace} online={online}
              onChanged={onChanged} onSelect={onSelect} onOpenCommand={onOpenCommand} />
          )}
        </section>
        <DetailPane>
          {current ? (
            <>
              <button
                className="mobile-back text-button"
                onClick={() => onSelect(null)}
              >
                {t("workbench.back")}
              </button>
              <div className="detail-head">
                <span className="eyebrow">
                  {machineLabels[current.machine]} ·{" "}
                  {current.record.id.slice(0, 8)}
                </span>
                <div className="flex min-w-0 shrink-0 items-center gap-2">
                  <StatusBadge status={current.record.status}>
                    {states[current.record.status || ""] ||
                      current.record.status ||
                      t("workbench.originalPreserved")}
                  </StatusBadge>
                  <button type="button"
                    className="hidden size-8 items-center justify-center rounded-sm border border-border bg-white text-muted-foreground hover:bg-muted md:inline-flex"
                    data-ui-component="workbench-detail-close"
                    aria-label={t("workbench.back")}
                    title={t("workbench.back")}
                    onClick={() => onSelect(null)}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <h2 className="detail-title">{recordTitle(current.record)}</h2>
              <RecordDrawingLinks key={workspace.project.id + ":" + current.record.id} client={client}
                projectId={workspace.project.id} item={current} />
              <div className="meta-grid">
                <div>
                  <small>{t("workbench.location")}</small>
                  <b>{workspace.locations?.find(location => location.id === current.record.locationId)?.name || current.record.locationId || t("workbench.sampleLocation")}</b>
                </div>
                <div>
                  <small>{t("workbench.originalVersion")}</small>
                  <b>{recordVersionLabel(current.record.version)}</b>
                </div>
                <div>
                  <small>{t("workbench.relatedEvidence")}</small>
                  <b>
                    {t("workbench.count", {
                      count: current.record.evidenceIds?.length || 0,
                    })}
                  </b>
                </div>
                <div>
                  <small>{t("workbench.scope")}</small>
                  <b>{[current.record.discipline, current.record.packageId].filter(Boolean).join(" / ") || t("workbench.sampleScope")}</b>
                </div>
              </div>

              {current.machine === "inspection" && (
                <>
                  <FloorPlan />
                  <StatusBoundaryGroup
                    title={t("workbench.inspectionBoundary.title")}
                    description={t(
                      "workbench.inspectionBoundary.description",
                    )}
                    items={[
                      {
                        id: "inspection-result",
                        label: t("workbench.inspectionBoundary.result"),
                        value:
                          current.record.resultStatus === "pass"
                            ? t("workbench.inspectionBoundary.pass")
                            : current.record.resultStatus === "fail"
                              ? t("workbench.inspectionBoundary.fail")
                              : t("workbench.inspectionBoundary.unjudged"),
                        tone:
                          current.record.resultStatus === "pass"
                            ? "positive"
                            : current.record.resultStatus === "fail"
                              ? "critical"
                              : "neutral",
                        detail: t("workbench.inspectionBoundary.resultDetail"),
                      },
                      {
                        id: "next-work",
                        label: t("workbench.inspectionBoundary.nextWork"),
                        value: current.record.nextWorkAllowed
                          ? t("workbench.inspectionBoundary.allowed")
                          : t("workbench.inspectionBoundary.notAllowed"),
                        tone: current.record.nextWorkAllowed
                          ? "positive"
                          : "warning",
                        detail: t("workbench.inspectionBoundary.nextWorkDetail"),
                      },
                      {
                        id: "hold-point",
                        label: t("workbench.inspectionBoundary.holdPoint"),
                        value: current.record.holdPoint
                          ? t("workbench.inspectionBoundary.holdApplied")
                          : t("workbench.inspectionBoundary.normal"),
                        tone: current.record.holdPoint ? "warning" : "neutral",
                        detail: t("workbench.inspectionBoundary.holdDetail"),
                      },
                    ]}
                  />
                </>
              )}

              {current.machine === "observation" && (
                <div className="notice">
                  <strong>{t("workbench.observation.title")}</strong>
                  <p>{t("workbench.observation.description")}</p>
                  <div className="tags">
                    <span>{t("workbench.observation.originalLinked")}</span>
                    <span>{t("workbench.observation.aiDisconnected")}</span>
                  </div>
                </div>
              )}

              {current.machine === "issue" && (
                <div className="notice">
                  <strong>
                    {t("workbench.issue.cycle", {
                      cycle: Number(current.record.correctionCycle || 0) + 1,
                    })}
                  </strong>
                  <p>{t("workbench.issue.description")}</p>
                  <p>
                    {t("workbench.issue.links", {
                      inspectionCount: current.record.inspectionIds?.length || 0,
                      actionCount: current.record.actionIds?.length || 0,
                    })}
                  </p>
                </div>
              )}

              {current.record.report && (
                <div className="report-body">
                  <h3>{t("workbench.report.facts")}</h3>
                  <p>{current.record.report.facts}</p>
                  <h3>{t("workbench.report.cause")}</h3>
                  <p>{current.record.report.cause}</p>
                  <h3>{t("workbench.report.recommendation")}</h3>
                  <p>{current.record.report.recommendation}</p>
                  <div className="notice">{t("workbench.report.flow")}</div>
                </div>
              )}

              {current.machine === "rfi" && (
                <div className="notice">
                  <strong>{t("workbench.rfi.title")}</strong>
                  <p>
                    {String(
                      current.record.data?.question ||
                        t("workbench.rfi.missingQuestion"),
                    )}
                  </p>
                </div>
              )}

              <h3 className="subheading">{t("workbench.availableActions")}</h3>
              <ActionGate
                actions={current.actions.map((action) => {
                  const presentation = describeCommandAvailability(action, online);
                  return {
                    id: action.command,
                    label: commands[action.command] || action.command,
                    primary: ["close", "pass", "issue", "decide"].includes(
                      action.command,
                    ),
                    disabled: presentation.disabled,
                    availability: presentation.availability,
                    availabilityLabel: presentation.label,
                    reason: presentation.reason,
                    onAction: () => onOpenCommand(current, action),
                  };
                })}
              />

              {!current.actions.length && (
                <p className="muted">{t("workbench.noTransitions")}</p>
              )}

              {current.machine === "observation" &&
                current.record.status === "confirmed" &&
                role === "SUP" && (
                  <button
                    className="primary wide"
                    onClick={() => void onCreateIssue(current)}
                    disabled={!online}
                  >
                    {t("workbench.issueFromObservation")}
                  </button>
                )}

              {client.kind === "http" && (
                <div className="my-3 grid gap-3">
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">{t("workbench.fieldChecklist")}</summary>
                    <FieldChecklistPanel key={workspace.project.id + ":" + current.record.id}
                      client={client} workspace={workspace} subject={current} online={online} />
                  </details>
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">{t("workbench.discussion")}</summary>
                    <FieldTaskDiscussions key={workspace.project.id + ":" + current.record.id}
                      client={client} workspace={workspace} subject={current} online={online} />
                    <FieldDiscussionAlertsPanel key={workspace.project.id + ":" + workspace.role.id}
                      client={client} online={online} />
                  </details>
                </div>
              )}
              <details className="technical">
                <summary>{t("workbench.technicalSummary")}</summary>
                <RecordDetails value={current.record} />
              </details>
            </>
          ) : (
            <EmptyState
              title={t("workbench.empty.title")}
              description={t("workbench.empty.description")}
              action={<Icon name="check" />}
            />
          )}
        </DetailPane>
      </WorkbenchLayout>
    </PageBoundary>
  );
}
