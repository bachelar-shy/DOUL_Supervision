import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarClock, CalendarDays, CheckCheck, ChevronRight, Columns3, Filter, GanttChart, List, MapPin, Paperclip, Search } from "lucide-react";
import type { CommandDescriptor, HumanRole, RecordDTO, WorkItem, Workspace } from "../data/ui-contract";
import type { SupervisionClient } from "../data/supervision-client";
import { recordTitle } from "./record-utils";
import { ActionAuthoringPanel } from "./parallel/ActionAuthoringPanel";
import { PageBoundary } from "./PageBoundary";
import { fieldTaskAttributes, fieldTaskWorkflowStatuses, filterDue } from "./field-task-metadata";
import { FieldTaskModal } from "./FieldTaskModal";
import { FieldTaskAnalytics, FieldTaskCalendar, FieldTaskGantt } from "./FieldTaskViews";
import { DetailPane } from "../ui/catalog";
import { WorkbenchTemplate } from "../ui/templates";
import { states } from "../labels";
import "./field-task-workspace.css";

interface Props {
  route: "issues" | "actions" | "observations";
  role: HumanRole;
  workspace: Workspace;
  selected: string | null;
  current: WorkItem | null;
  online: boolean;
  client: SupervisionClient;
  onSelect: (id: string | null) => void;
  onOpenCommand: (item: WorkItem, action: CommandDescriptor) => void;
  onActionCreated: (record: RecordDTO) => Promise<void>;
  onCreateIssue: (item: WorkItem) => Promise<void>;
}

type View = "board" | "list" | "calendar" | "gantt" | "analytics";
type BoardGroup = "priority" | "status";

const priorityLabels = [
  { key: "P1", label: "우선순위 1" },
  { key: "P2", label: "우선순위 2" },
  { key: "P3", label: "우선순위 3" },
  { key: "P4", label: "우선순위 4" },
  { key: "completed", label: "완료" },
  { key: "verified", label: "검증" },
  { key: "unassigned", label: "기타·미지정" },
];

function priorityColumn(item: WorkItem, workspace: Workspace): string {
  const status = (item.record.status || "").toLowerCase();
  if (status === "verified") return "verified";
  if (["closed", "completed", "complete"].includes(status)) return "completed";
  const priority = fieldTaskAttributes(item, workspace).priority;
  if (priority === "P1" || priority === "HIGH" || priority === "CRITICAL") return "P1";
  if (priority === "P2" || priority === "MEDIUM") return "P2";
  if (priority === "P3" || priority === "LOW") return "P3";
  if (priority === "P4") return "P4";
  return "unassigned";
}


const taskLabel: Record<Props["route"], string> = {
  issues: "지적사항", actions: "시정조치", observations: "현장상황",
};
// Real statuses are shown first; empty valid statuses remain available for navigation.
const statusText = (value?: string) => states[value ?? ""] || value || "상태 없음";

function TaskCard({ item, workspace, selected, onSelect }: {
  item: WorkItem; workspace: Workspace; selected: string | null; onSelect: (id: string) => void;
}) {
  const metadata = fieldTaskAttributes(item, workspace);
  return <button type="button" className={"record-row field-task-card" + (selected === item.record.id ? " selected" : "")}
    aria-pressed={selected === item.record.id}
    data-task-id={item.record.id}
    onClick={() => onSelect(item.record.id)}>
    <span className="field-task-card-index" aria-hidden="true">{item.record.id.slice(0, 5)}</span>
    <span className="field-task-card-body">
      <span className="field-task-card-top">
        <span className="field-task-card-id">#{item.record.id.slice(0, 8)}</span>
        <span className="field-task-card-status">{statusText(item.record.status)}</span>
      </span>
      <strong>{recordTitle(item.record)}</strong>
      <span className="field-task-card-meta">
        {metadata.assigneeName && <span title="담당자">{metadata.assigneeName}</span>}
        {metadata.locationName && <span title="작업 위치"><MapPin size={12} aria-hidden="true" />{metadata.locationName}</span>}
        {metadata.discipline && <span>{metadata.discipline}</span>}
        {metadata.priority && <span className="field-task-card-priority">{metadata.priority}</span>}
        {metadata.dueText && <span className={metadata.isOverdue ? "late" : metadata.dueToday ? "today" : ""}
          title="사용 중인 기기 날짜·시간 기준">
          <CalendarClock size={12} aria-hidden="true"/>{metadata.dueText}
          {metadata.isOverdue ? " · 기한 경과" : metadata.dueToday ? " · 오늘" : ""}
        </span>}
        {(item.record.evidenceIds?.length ?? 0) > 0 && <span><Paperclip size={12} aria-hidden="true"/>{item.record.evidenceIds?.length}</span>}
      </span>
    </span>
    <ChevronRight className="field-task-card-chevron" size={16} aria-hidden="true"/>
  </button>;
}


export function FieldTaskWorkspace({ route, role, workspace, selected, current, online, client,
  onSelect, onOpenCommand, onActionCreated, onCreateIssue }: Props) {
  const [view, setView] = useState<View>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "list" : "board");
  const [boardGroup, setBoardGroup] = useState<BoardGroup>("priority");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [status, setStatus] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [due, setDue] = useState("all");
  const [location, setLocation] = useState("all");
  const [sort, setSort] = useState<"original" | "name" | "due">("original");
  const [mine, setMine] = useState(false);
  const [newActionOpen, setNewActionOpen] = useState(false);
  const [columnLimit, setColumnLimit] = useState<Record<string, number>>({});
  const [listLimit, setListLimit] = useState(100);
  useEffect(() => {
    setSearch(""); setStatus("all"); setAssignee("all"); setDue("all");
    setLocation("all"); setMine(false); setFiltersOpen(false); setNewActionOpen(false);
    setColumnLimit({}); setListLimit(100);
  }, [route]);
  const items = useMemo(() => workspace.items.filter(item =>
    item.machine === (route === "actions" ? "action" : route === "issues" ? "issue" : "observation")
    && item.record.projectId === workspace.project.id
  ), [workspace, route]);
  const now = new Date();
  const statuses = [...new Set(items.map(item => item.record.status ?? "unknown"))];
  const boardStatuses = [
    ...statuses, ...fieldTaskWorkflowStatuses[route].filter(value => !statuses.includes(value)),
  ];
  const boardColumns = boardGroup === "priority"
    ? priorityLabels
    : boardStatuses.map(key => ({ key, label: statusText(key) }));
  const boardKey = (item: WorkItem) => boardGroup === "priority"
    ? priorityColumn(item, workspace)
    : (item.record.status ?? "unknown");
  const assignees = [...new Set(items.map(item => fieldTaskAttributes(item, workspace).assigneeId).filter((id): id is string => !!id))];
  const locations = [...new Set(items.map(item => fieldTaskAttributes(item, workspace).locationId).filter((id): id is string => !!id))];
  const myPartyId = client.session?.actor.partyId ?? null;

  const filtered = items.filter(item => {
    const attrs = fieldTaskAttributes(item, workspace, now);
    const query = search.trim().toLocaleLowerCase();
    return (!query || (recordTitle(item.record) + " " + item.record.id + " " + (attrs.assigneeName ?? "") +
        " " + (attrs.locationName ?? "")).toLocaleLowerCase().includes(query))
      && (status === "all" || (item.record.status ?? "unknown") === status)
      && (assignee === "all" || attrs.assigneeId === assignee)
      && (location === "all" || attrs.locationId === location)
      && (!mine || (!!myPartyId && attrs.assigneeId === myPartyId))
      && filterDue(item, workspace, due, now);
  });
  if (sort === "name") filtered.sort((a, b) => recordTitle(a.record).localeCompare(recordTitle(b.record)));
  if (sort === "due") filtered.sort((a, b) =>
    (fieldTaskAttributes(a, workspace).dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER)
    - (fieldTaskAttributes(b, workspace).dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER));
  // Show populated priority columns first when legacy records have no explicit priority.
  // This prevents an empty first viewport without inventing missing priorities.
  const orderedBoardColumns = boardGroup === "priority"
    ? [...boardColumns].sort((a, b) => {
      const ca = filtered.filter(item => boardKey(item) === a.key).length;
      const cb = filtered.filter(item => boardKey(item) === b.key).length;
      return Number(cb > 0) - Number(ca > 0);
    })
    : boardColumns;
  const activeFilters = [status !== "all", assignee !== "all", due !== "all", location !== "all", mine].filter(Boolean).length;
  const clearFilters = () => {setSearch("");setStatus("all");setAssignee("all");setDue("all");setLocation("all");setMine(false);};
  const toolbar = <div className="workbench-list-toolbar field-task-toolbar" data-ui-component="workbench-list-toolbar">
    <label className="workbench-list-search field-task-search">
      <Search size={15} aria-hidden="true" />
      <input type="search" aria-label="업무 검색" placeholder={taskLabel[route] + " 검색"}
        value={search} onChange={event => setSearch(event.target.value)}/>
    </label>
    <button type="button" className={"field-task-filter-trigger" + (filtersOpen ? " selected" : "")}
      aria-expanded={filtersOpen} aria-controls="field-task-filters"
      onClick={() => setFiltersOpen(value => !value)}>
      <Filter size={15} aria-hidden="true"/> 필터 {activeFilters ? "(" + activeFilters + ")" : ""}
    </button>
    <button type="button" className={"field-task-mine" + (mine ? " selected" : "")}
      aria-pressed={mine} onClick={() => setMine(value => !value)}>내 업무</button>
    {view === "board" && <label className="field-task-group-selector">그룹
      <select aria-label="작업 보드 그룹" value={boardGroup}
        onChange={event => { setBoardGroup(event.target.value as BoardGroup); setColumnLimit({}); }}>
        <option value="priority">우선순위별</option>
        <option value="status">상태별</option>
      </select>
    </label>}
    <div className="field-task-view-switch" role="group" aria-label="업무 보기 방식">
      <button type="button" className={view === "board" ? "active" : ""}
        aria-pressed={view === "board"} onClick={() => setView("board")} aria-label="보드" title="우선순위·상태별 보드">
        <Columns3 size={16} aria-hidden="true"/> <span>보드</span>
      </button>
      <button type="button" className={view === "list" ? "active" : ""}
        aria-pressed={view === "list"} onClick={() => setView("list")} aria-label="목록" title="업무 목록">
        <List size={16} aria-hidden="true"/> <span>목록</span>
      </button>
      <button type="button" className={view === "calendar" ? "active" : ""}
        aria-pressed={view === "calendar"} onClick={() => setView("calendar")} aria-label="달력" title="작업 달력">
        <CalendarDays size={16} aria-hidden="true"/> <span>달력</span>
      </button>
      <button type="button" className={view === "gantt" ? "active" : ""}
        aria-pressed={view === "gantt"} onClick={() => setView("gantt")} aria-label="간트" title="작업 간트">
        <GanttChart size={16} aria-hidden="true"/> <span>간트</span>
      </button>
      <button type="button" className={view === "analytics" ? "active" : ""}
        aria-pressed={view === "analytics"} onClick={() => setView("analytics")} aria-label="분석" title="작업 분석">
        <BarChart3 size={16} aria-hidden="true"/> <span>분석</span>
      </button>
    </div>
    <span className="workbench-list-count">{filtered.length} / {items.length}건</span>
  </div>;

  return <PageBoundary name={route} data-workbench-route={route}>
    <WorkbenchTemplate hasDetail={false} topToolbar={toolbar} firstPercent={52} layoutId={"field-task:" + route}>
      <section className="panel list-pane field-task-list-pane" data-ui-component="field-task-list">
        <h2 className="sr-only">{taskLabel[route]} 작업 목록</h2>
        {filtersOpen && <div id="field-task-filters" className="field-task-filters" role="group" aria-label="업무 필터">
          <label>상태<select aria-label="업무 상태 필터" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="all">모든 상태</option>
            {statuses.map(value => <option value={value} key={value}>{statusText(value)}</option>)}
          </select></label>
          <label>담당자<select aria-label="업무 담당자 필터" value={assignee}
            onChange={event => setAssignee(event.target.value)}>
            <option value="all">전체 담당자</option>
            {assignees.map(id => <option key={id} value={id}>{workspace.participants.find(p => p.partyId === id)?.name ?? "미등록 담당자"}</option>)}
          </select></label>
          <label>위치<select aria-label="업무 위치 필터" value={location}
            onChange={event => setLocation(event.target.value)}>
            <option value="all">모든 위치</option>
            {locations.map(id => <option value={id} key={id}>{workspace.locations?.find(p => p.id === id)?.name ?? id}</option>)}
          </select></label>
          <label>기한<select aria-label="업무 기한 필터" value={due}
            onChange={event => setDue(event.target.value)}>
            <option value="all">모든 기한</option><option value="overdue">기한 경과</option>
            <option value="today">오늘 마감</option><option value="scheduled">기한 지정</option>
            <option value="unplanned">기한 미지정</option>
          </select></label>
          <label>정렬<select aria-label="업무 정렬 기준" value={sort}
            onChange={event => setSort(event.target.value as typeof sort)}>
            <option value="original">기존 순서</option><option value="due">기한순</option>
            <option value="name">이름순</option>
          </select></label>
          <button type="button" className="field-task-filter-clear" onClick={clearFilters}>필터 초기화</button>
        </div>}
        {route === "actions" && role !== "OWN" && <div className="field-task-create-bar">
          <span>시공사의 시정조치는 지적사항 및 담당자·기한과 연결하여 등록합니다.</span>
          <button type="button" disabled={!online} aria-expanded={newActionOpen}
            onClick={() => setNewActionOpen(value => !value)}>
            {newActionOpen ? "작성 닫기" : "+ 시정조치 작성"}
          </button>
        </div>}
        {newActionOpen && route === "actions" && <div className="field-task-authoring" aria-label="새 시정조치 작성">
          <ActionAuthoringPanel client={client} workspace={workspace}
            online={online} onCreated={async record => { await onActionCreated(record); setNewActionOpen(false); }}/>
        </div>}
        {view === "board" ? <div className="record-list field-task-board" data-ui-component="field-task-board"
          aria-label="작업 보드">
          {orderedBoardColumns.map(column => {
            const group = filtered.filter(item => boardKey(item) === column.key);
            const shown = group.slice(0, columnLimit[column.key] ?? 50);
            return <section className="field-task-column" key={column.key}
              aria-label={column.label + " " + group.length + "건"}>
              <header><strong>{column.label}</strong><span>{group.length}</span></header>
              <div className="field-task-column-cards">{shown.map(item =>
                <TaskCard key={item.record.id} item={item} workspace={workspace}
                  selected={selected} onSelect={onSelect}/>)}
                {shown.length < group.length && <button type="button" className="field-task-load-more"
                  onClick={() => setColumnLimit(previous => ({
                    ...previous, [column.key]: (previous[column.key] ?? 50) + 50,
                  }))}>다음 50건 보기 · {group.length - shown.length}건 남음</button>}
              </div>
            </section>;
          })}
          {!filtered.length && <p className="field-task-empty">조건에 맞는 작업이 없습니다.</p>}
        </div> : view === "calendar"
          ? <FieldTaskCalendar items={filtered} workspace={workspace} onSelect={onSelect}/>
          : view === "gantt"
          ? <FieldTaskGantt items={filtered} workspace={workspace} onSelect={onSelect}/>
          : view === "analytics"
          ? <FieldTaskAnalytics items={filtered} workspace={workspace} onSelect={onSelect}/>
          : <div className="record-list field-task-record-list" data-ui-component="field-task-rows">
          {filtered.slice(0, listLimit).map(item => <TaskCard key={item.record.id} item={item} workspace={workspace}
            selected={selected} onSelect={onSelect}/>)}
          {filtered.length > listLimit && <button type="button" className="field-task-load-more"
            onClick={() => setListLimit(previous => previous + 100)}>
            다음 100건 보기 · {filtered.length - listLimit}건 남음
          </button>}
          {!filtered.length && <p className="field-task-empty">조건에 맞는 작업이 없습니다.</p>}
        </div>}
      </section>
      <DetailPane>
        <div className="field-task-detail-placeholder" aria-hidden="true">
          <CheckCheck size={26}/>
          <strong>업무를 선택하십시오.</strong>
        </div>
      </DetailPane>
    </WorkbenchTemplate>
    {current && current.record.projectId === workspace.project.id &&
      <FieldTaskModal key={current.record.id} item={current} workspace={workspace}
        online={online} client={client} role={role} onSelect={onSelect}
        onOpenCommand={onOpenCommand} onCreateIssue={onCreateIssue}/>}
  </PageBoundary>;
}
