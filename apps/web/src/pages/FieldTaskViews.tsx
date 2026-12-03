import { useMemo, useState } from "react";
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, Clock3, ListTree } from "lucide-react";
import type { WorkItem, Workspace } from "../data/ui-contract";
import { recordTitle } from "./record-utils";
import { fieldTaskAttributes } from "./field-task-metadata";
import { states } from "../labels";
import "./field-task-views.css";

type TaskRow = {
  item: WorkItem;
  title: string;
  start: Date | null;
  due: Date | null;
  status: string;
  priority: string;
  assigned: string | null;
  closed: boolean;
  overdue: boolean;
};
type Props = {
  items: WorkItem[];
  workspace: Workspace;
  onSelect: (id: string) => void;
};

const dayStart = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, count: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
const weekStart = (date: Date): Date => addDays(dayStart(date), -date.getDay());
const dayKey = (date: Date): string => {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
};
const shortDay = (date: Date) => (date.getMonth() + 1) + "/" + date.getDate();
const dateText = (date: Date | null) => date ? dayKey(date) : "미지정";
const dateIndex = (date: Date): number => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
const dayDistance = (a: Date, b: Date): number => dateIndex(a) - dateIndex(b);
const statusName = (status: string) => states[status] || status || "상태 미지정";
const finishedStatuses = new Set(["closed", "complete", "completed", "verified", "cancelled", "canceled"]);
const priorityDefs = [
  { key: "P1", label: "우선순위 1", color: "#a84848" },
  { key: "P2", label: "우선순위 2", color: "#bb7a3b" },
  { key: "P3", label: "우선순위 3", color: "#b2a04f" },
  { key: "P4", label: "우선순위 4", color: "#689e81" },
  { key: "none", label: "미지정", color: "#91a0b2" },
];
export function taskPriority(priority: string): string {
  if (priority === "P1" || priority === "HIGH" || priority === "CRITICAL") return "P1";
  if (priority === "P2" || priority === "MEDIUM") return "P2";
  if (priority === "P3" || priority === "LOW") return "P3";
  if (priority === "P4") return "P4";
  return "none";
}
export function taskRows(items: WorkItem[], workspace: Workspace, now = new Date()): TaskRow[] {
  return items.map(item => {
    const attrs = fieldTaskAttributes(item, workspace, now);
    const status = item.record.status || "unknown";
    return {
      item,
      title: recordTitle(item.record),
      start: attrs.startAt,
      due: attrs.dueAt,
      status,
      priority: taskPriority(attrs.priority || ""),
      assigned: attrs.assigneeName,
      closed: finishedStatuses.has(status.toLowerCase()),
      overdue: attrs.isOverdue,
    };
  });
}
type CalendarOccurrence = { row: TaskRow; kind: "시작" | "마감" | "시작·마감" };
function calendarOccurrences(rows: TaskRow[]): Map<string, CalendarOccurrence[]> {
  const result = new Map<string, CalendarOccurrence[]>();
  const add = (date: Date, row: TaskRow, kind: CalendarOccurrence["kind"]) => {
    const key = dayKey(date);
    if (!result.has(key)) result.set(key, []);
    result.get(key)?.push({ row, kind });
  };
  for (const row of rows) {
    if (row.start && row.due && dayKey(row.start) === dayKey(row.due)) {
      add(row.start, row, "시작·마감");
    } else {
      if (row.start) add(row.start, row, "시작");
      if (row.due) add(row.due, row, "마감");
    }
  }
  return result;
}
function TaskLink({ row, onSelect, hint = "" }: {
  row: TaskRow; onSelect: Props["onSelect"]; hint?: string;
}) {
  return <button type="button" className="fw-schedule-task" title={row.title}
    onClick={() => onSelect(row.item.record.id)}>
    <span>{row.title}</span>
    {hint && <small>{hint}</small>}
  </button>;
}

type CalendarMode = "day" | "week" | "month";
export function FieldTaskCalendar({ items, workspace, onSelect }: Props) {
  const [period, setPeriod] = useState<CalendarMode>("month");
  const [anchor, setAnchor] = useState(() => dayStart(new Date()));
  const rows = useMemo(() => taskRows(items, workspace), [items, workspace]);
  const current = dayStart(new Date());
  const first = period === "month"
    ? weekStart(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
    : period === "week" ? weekStart(anchor) : dayStart(anchor);
  const last = period === "month"
    ? addDays(weekStart(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)), 6)
    : period === "week" ? addDays(first, 6) : first;
  const length = dayDistance(last, first) + 1;
  const days = Array.from({ length }, (_, i) => addDays(first, i));
  const grouped = useMemo(() => calendarOccurrences(rows), [rows]);
  const undated = rows.filter(row => !row.start && !row.due);
  const outside = rows.filter(row => {
    const dates = [row.start, row.due].filter((date): date is Date => !!date);
    return dates.length > 0 && dates.every(date =>
      dayDistance(date, first) < 0 || dayDistance(date, last) > 0);
  });
  const shift = (amount: number) => {
    setAnchor(date => period === "month"
      ? new Date(date.getFullYear(), date.getMonth() + amount, 1)
      : addDays(date, amount * (period === "week" ? 7 : 1)));
  };
  const heading = period === "month" ? anchor.toLocaleDateString("ko-KR", { year: "numeric", month: "long" })
    : period === "week" ? dateText(first) + " ~ " + dateText(last) : dateText(anchor);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  return <div className="fw-schedule-calendar" data-ui-component="field-task-calendar">
    <div className="fw-schedule-controls">
      <button type="button" aria-label="이전 기간" onClick={() => shift(-1)}><ChevronLeft size={17}/></button>
      <button type="button" aria-label="다음 기간" onClick={() => shift(1)}><ChevronRight size={17}/></button>
      <button type="button" onClick={() => setAnchor(dayStart(new Date()))}>오늘</button>
      <h3>{heading}</h3>
      <div className="fw-schedule-switch" role="group" aria-label="달력 기간">
        {([["day", "일"], ["week", "주"], ["month", "월"]] as const).map(([value, label]) =>
          <button key={value} type="button" aria-pressed={period === value}
            onClick={() => setPeriod(value)}>{label}</button>)}
      </div>
    </div>
    <div className="fw-schedule-calendar-main">
      <div className="fw-schedule-calendar-grid" role="grid" aria-label="업무 달력">
        {period !== "day" && weekdays.map(name =>
          <div key={name} className="fw-calendar-weekday" role="columnheader">{name}</div>)}
        {days.map(day => {
          const key = dayKey(day);
          const tasks = grouped.get(key) || [];
          const distant = period === "month" && day.getMonth() !== anchor.getMonth();
          return <div key={key} className={"fw-calendar-cell" +
            (distant ? " outside" : "") + (dayKey(current) === key ? " today" : "")}
            role="gridcell" aria-label={key + " " + tasks.length + "건"}>
            <time dateTime={key}>{day.getDate()}</time>
            <div className="fw-calendar-cell-items">{tasks.slice(0, period === "month" ? 3 : 16).map(({ row, kind }) =>
              <TaskLink key={row.item.record.id + ":" + kind} row={row} onSelect={onSelect}
                hint={kind}/>)}
              {tasks.length > (period === "month" ? 3 : 16) &&
                <small>외 {tasks.length - (period === "month" ? 3 : 16)}건</small>}
            </div>
          </div>;
        })}
      </div>
      <aside className="fw-schedule-side" aria-label="일정 요약">
        <h4><CalendarDays size={15}/> 일정 요약</h4>
        <p>표시 기간 {rows.length - undated.length - outside.length}건 · 일정 미지정 {undated.length}건</p>
        <h5>일정 미지정</h5>
        {undated.slice(0, 35).map(row =>
          <TaskLink key={row.item.record.id} row={row} onSelect={onSelect}/>)}
        {!undated.length && <small>미지정 작업이 없습니다.</small>}
        {undated.length > 35 && <small>외 {undated.length - 35}건 · 목록 보기에서 확인</small>}
        {outside.length > 0 && <p>표시 기간 외 작업 {outside.length}건 · 기간 이동으로 조회</p>}
      </aside>
    </div>
  </div>;
}

export function FieldTaskGantt({ items, workspace, onSelect }: Props) {
  const [anchor, setAnchor] = useState(() => weekStart(new Date()));
  const [limit, setLimit] = useState(50);
  const rows = useMemo(() => taskRows(items, workspace), [items, workspace]);
  const first = weekStart(anchor);
  const last = addDays(first, 34);
  const dated = rows.filter(row => row.start || row.due);
  const visible = dated.filter(row => {
    const start = row.start || row.due!;
    const end = row.due || row.start!;
    return dayDistance(end, first) >= 0 && dayDistance(start, last) <= 0;
  }).slice(0, limit);
  const outsideCount = dated.length - rows.filter(row => {
    const start = row.start || row.due!;
    const end = row.due || row.start!;
    return dayDistance(end, first) >= 0 && dayDistance(start, last) <= 0;
  }).length;
  const undated = rows.filter(row => !row.start && !row.due);
  const weeks = Array.from({ length: 5 }, (_, index) => addDays(first, index * 7));
  return <div className="fw-schedule-gantt" data-ui-component="field-task-gantt">
    <div className="fw-schedule-controls">
      <ListTree size={18} aria-hidden="true"/>
      <button type="button" aria-label="간트 이전 기간" onClick={() => setAnchor(d => addDays(d, -35))}>
        <ChevronLeft size={17}/></button>
      <button type="button" aria-label="간트 다음 기간" onClick={() => setAnchor(d => addDays(d, 35))}>
        <ChevronRight size={17}/></button>
      <button type="button" onClick={() => setAnchor(weekStart(new Date()))}>오늘</button>
      <h3>{dateText(first)} ~ {dateText(last)} (5주)</h3>
      <small>실제 등록된 시작일·마감일만 표시합니다.</small>
    </div>
    <div className="fw-gantt-overflow" tabIndex={0} aria-label="간트 표 가로 스크롤">
      <div className="fw-gantt-table">
        <div className="fw-gantt-head">
          <div>작업 / 시작일 / 마감일</div>
          <div className="fw-gantt-weeks">{weeks.map(day =>
            <span key={dayKey(day)}>{shortDay(day)} 주</span>)}</div>
        </div>
        {visible.map(row => {
          const start = row.start || row.due!;
          const end = row.due || row.start!;
          const invalid = dayDistance(end, start) < 0;
          const left = Math.max(0, dayDistance(start, first));
          const right = Math.min(34, dayDistance(end, first));
          const single = !row.start || !row.due || dayKey(start) === dayKey(end);
          const pos = left / 35 * 100;
          const width = Math.max(0, (right - left + 1) / 35 * 100);
          return <div className="fw-gantt-row" key={row.item.record.id}>
            <div className="fw-gantt-label">
              <TaskLink row={row} onSelect={onSelect}/>
              <small>{dateText(row.start)} ~ {dateText(row.due)}
                {invalid && " · 날짜 오류"}</small>
            </div>
            <div className="fw-gantt-chart">
              {invalid ? <span className="fw-gantt-invalid">시작일이 마감일보다 늦음</span> :
                <button type="button" className={single ? "fw-gantt-milestone" : "fw-gantt-bar"}
                  data-bar-type={single ? "milestone" : "range"}
                  style={{ left: pos + "%", width: single ? undefined : width + "%" }}
                  title={row.title + " · " + dateText(start) + " ~ " + dateText(end)}
                  onClick={() => onSelect(row.item.record.id)}>
                  {single ? <span aria-hidden="true">◆</span> : ""}
                </button>}
            </div>
          </div>;
        })}
        {!visible.length && <div className="fw-gantt-empty">표시 기간에 등록된 일정이 없습니다. 기간을 이동하십시오.</div>}
      </div>
    </div>
    {dated.length > visible.length + outsideCount && <button type="button" className="fw-gantt-more"
      onClick={() => setLimit(n => n + 50)}>다음 50건 보기</button>}
    <div className="fw-gantt-legend">
      <small>실선: 시작일과 마감일이 확인된 작업</small>
      <small>◆: 시작일 또는 마감일만 등록된 작업</small>
      <small>일정 미지정 {undated.length}건 · 표시 기간 외 {outsideCount}건</small>
    </div>
    {undated.length > 0 && <details className="fw-gantt-undated">
      <summary>일정 미지정 업무 {undated.length}건</summary>
      {undated.slice(0, 60).map(row => <TaskLink key={row.item.record.id} row={row} onSelect={onSelect}/>)}
      {undated.length > 60 && <small>나머지는 목록 보기에서 확인</small>}
    </details>}
  </div>;
}

export function FieldTaskAnalytics({ items, workspace, onSelect }: Props) {
  const rows = useMemo(() => taskRows(items, workspace), [items, workspace]);
  const priorityCounts = priorityDefs.map(def => ({ ...def, count: rows.filter(row => row.priority === def.key).length }));
  const active = rows.filter(row => !row.closed).length;
  const completed = rows.length - active;
  const overdue = rows.filter(row => row.overdue).length;
  const unscheduled = rows.filter(row => !row.start && !row.due).length;
  const statesCount = new Map<string, number>();
  rows.forEach(row => statesCount.set(row.status, (statesCount.get(row.status) || 0) + 1));
  const byState = Array.from(statesCount, ([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));
  const maxState = Math.max(1, ...byState.map(row => row.count));
  const stops: string[] = [];
  let angle = 0;
  for (const def of priorityCounts) {
    if (!rows.length || !def.count) continue;
    const next = angle + def.count / rows.length * 100;
    stops.push(def.color + " " + angle + "% " + next + "%");
    angle = next;
  }
  return <section className="fw-task-analytics" data-ui-component="field-task-analytics" aria-label="업무 분석">
    <header><BarChart3 size={18}/><h3>작업 현황 분석</h3>
      <small>현재 화면의 검색·필터와 접근 권한에 해당하는 작업만 집계합니다.</small></header>
    <div className="fw-analytics-kpis">
      {[["전체 작업", rows.length], ["진행·대기", active], ["완료 상태", completed],
        ["기한 경과", overdue], ["일정 미지정", unscheduled]].map(([label, count]) =>
        <div key={label} className="fw-analytics-kpi"><small>{label}</small><strong>{count}</strong></div>)}
    </div>
    <div className="fw-analytics-charts">
      <section className="fw-analytics-panel" aria-label="우선순위별 작업">
        <h4>우선순위 분포</h4>
        <div className="fw-analytics-priorities">
          <div className="fw-analytics-donut" role="img" aria-label={"우선순위별 작업 총 " + rows.length + "건"}
            style={{ background: rows.length ? "conic-gradient(" + stops.join(",") + ")" : "#e2e6eb" }}>
            <div><strong>{rows.length}</strong><small>건</small></div>
          </div>
          <div className="fw-analytics-legend">
            {priorityCounts.map(def => <div key={def.key}>
              <span className="fw-analytics-dot" style={{ background: def.color }} aria-hidden="true"/>
              <span>{def.label}</span><strong>{def.count}건</strong>
            </div>)}
          </div>
        </div>
      </section>
      <section className="fw-analytics-panel" aria-label="상태별 작업">
        <h4>상태별 분포</h4>
        <div className="fw-analytics-state-bars">
          {byState.length ? byState.map(({ status, count }) => <div key={status} className="fw-analytics-state-row">
            <span>{statusName(status)}</span>
            <div className="fw-analytics-track" role="img" aria-label={statusName(status) + " " + count + "건"}>
              <i style={{ width: count / maxState * 100 + "%" }}/>
            </div><strong>{count}</strong>
          </div>) : <p>집계할 작업이 없습니다.</p>}
        </div>
      </section>
    </div>
    <details className="fw-analytics-data">
      <summary>집계된 업무 목록 확인 ({rows.length}건)</summary>
      <div>{rows.slice(0, 120).map(row => <TaskLink key={row.item.record.id} row={row}
        hint={statusName(row.status)} onSelect={onSelect}/>)}</div>
      {rows.length > 120 && <small>나머지는 목록 보기에서 확인</small>}
    </details>
    <p className="fw-analytics-note"><Clock3 size={14}/> 과거 추세나 처리시간은 감사이력 집계가 필요하므로 현재 수치에 포함하지 않습니다.</p>
  </section>;
}
