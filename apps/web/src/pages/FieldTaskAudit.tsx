import { useCallback, useEffect, useState } from "react";
import { Clock3, History, RefreshCcw } from "lucide-react";
import type { SupervisionClient } from "../data/supervision-client";
import type { WorkItem, Workspace } from "../data/ui-contract";
import { auditCommandLabel, states } from "../labels";
import "./field-task-audit.css";

type TaskEvent = {
  id: string;
  command: string;
  actorPartyId: string;
  at: string;
  beforeState?: string;
  afterState?: string;
  beforeVersion?: number;
  afterVersion?: number;
};
type Page = { items: TaskEvent[]; count: number; nextCursor: string | null };
const subjectTypes: Record<string, string> = {
  issue: "Issue",
  action: "Action",
  observation: "Observation",
  inspection: "Inspection",
};
function safeTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value
    : parsed.toLocaleString("ko-KR", { year:"numeric",month:"2-digit",day:"2-digit",
        hour:"2-digit",minute:"2-digit",hour12:false });
}
export function FieldTaskAudit({ client, workspace, item, online }: {
  client: SupervisionClient; workspace: Workspace; item: WorkItem; online: boolean;
}) {
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const kind = subjectTypes[item.machine];
  const projectId = workspace.project.id;
  const subjectId = item.record.id;
  const load = useCallback(async (cursor: string | null = null): Promise<Page> => {
    if (!kind) throw new Error("조회 대상 업무 종류를 확인할 수 없습니다.");
    const query = new URLSearchParams({ subjectType: kind, subjectId, limit: "50" });
    if (cursor) query.set("cursor", cursor);
    return client.request<Page>(client.path("/field/task-audit?" + query.toString()));
  }, [client, kind, subjectId]);

  useEffect(() => {
    if (client.kind !== "http" || !online) return;
    let active = true;
    setBusy(true); setEvents([]); setTotal(null); setNextCursor(null); setError("");
    void load().then(page => {
      if (!active) return;
      setEvents(page.items); setTotal(page.count); setNextCursor(page.nextCursor);
    }).catch(() => { if (active) setError("공식 변경이력을 조회하지 못했습니다."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [load, client.kind, online, refresh, projectId]);

  async function fetchMore() {
    if (!nextCursor || busy || !online) return;
    setBusy(true); setError("");
    try {
      const page = await load(nextCursor);
      setEvents(prev => {
        const ids = new Set(prev.map(event => event.id));
        return [...prev, ...page.items.filter(event => !ids.has(event.id))];
      });
      setNextCursor(page.nextCursor);
      setTotal(page.count);
    } catch { setError("다음 변경이력 목록을 가져오지 못했습니다."); }
    finally { setBusy(false); }
  }
  const names = new Map(workspace.participants.map(person => [person.partyId, person.name]));
  return <section className="fw-task-audit" aria-label="공식 변경이력">
    <header className="fw-task-audit-header">
      <h4><History size={15} aria-hidden="true"/> 공식 변경이력
        {total !== null && <small> {events.length} / {total}건</small>}
      </h4>
      <button type="button" aria-label="변경이력 새로고침" title="변경이력 새로고침"
        disabled={busy || !online || client.kind !== "http"} onClick={() => setRefresh(n => n + 1)}>
        <RefreshCcw size={14} aria-hidden="true"/>
      </button>
    </header>
    {!online && <p>오프라인 상태입니다. 온라인으로 연결되면 공식 기록을 조회합니다.</p>}
    {client.kind !== "http" && <p>미리보기에서는 공식 감사이력을 조회할 수 없습니다.</p>}
    {error && <p role="alert">{error}</p>}
    {busy && total === null && <p role="status">변경이력 조회 중…</p>}
    {total === 0 && <p>이 업무의 공식 변경이력이 아직 없습니다.</p>}
    <ol className="fw-task-audit-feed">
      {events.map(event => <li key={event.id}>
        <div className="fw-task-audit-line">
          <Clock3 size={13} aria-hidden="true"/>
          <strong>{auditCommandLabel(event.command)}</strong>
          <time dateTime={event.at}>{safeTime(event.at)}</time>
        </div>
        <p>담당: {names.get(event.actorPartyId) || "현장 담당자"}
          {event.beforeState && event.afterState &&
            <span> · {states[event.beforeState] || event.beforeState} → {states[event.afterState] || event.afterState}</span>}
          {!event.beforeState && event.afterState &&
            <span> · {states[event.afterState] || event.afterState}</span>}
          {event.afterVersion !== undefined && <small> · v{event.afterVersion}</small>}
        </p>
      </li>)}
    </ol>
    {nextCursor && <button className="fw-task-audit-load" type="button" disabled={busy}
      onClick={() => { void fetchMore(); }}>
      {busy ? "불러오는 중…" : "이전 변경이력 50건 더 보기"}
    </button>}
    <small className="fw-task-audit-note">이 기록은 실제 업무 명령 감사자료입니다. 대화·증빙 등록과 공식 승인은 별도로 관리됩니다.</small>
  </section>;
}
