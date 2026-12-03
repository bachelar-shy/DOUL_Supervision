import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, CheckCircle2, ClipboardList, FileText, MapPin, Paperclip, X } from "lucide-react";
import type { CommandDescriptor, HumanRole, RecordDTO, WorkItem, Workspace } from "../data/ui-contract";
import type { SupervisionClient } from "../data/supervision-client";
import { ActionGate } from "../ui/catalog";
import { StatusBadge } from "../ui";
import { commands, states } from "../labels";
import { describeCommandAvailability } from "../data/ui-presentation";
import { machineLabels } from "../app/routes";
import { recordTitle } from "./record-utils";
import { fieldTaskAttributes } from "./field-task-metadata";
import { FieldTaskDiscussions } from "./FieldTaskDiscussions";
import { FieldTaskAudit } from "./FieldTaskAudit";
import { FieldChecklistPanel } from "./FieldChecklistPanel";
import { RecordDrawingLinks } from "./RecordDrawingLinks";
import { EvidenceDetailPreview } from "./EvidenceDetailPreview";
import { RecordDetails } from "./RecordDetails";
import "./field-task-modal.css";

type ActivityFilter = "all" | "history" | "discussion" | "evidence";
const finished = new Set(["closed", "completed", "complete", "cancelled", "verified"]);
const statusLabel = (value?: string) => states[value ?? ""] || value || "상태 미지정";

export function FieldTaskModal({ item, workspace, online, client, role, onSelect, onOpenCommand, onCreateIssue }: {
  item: WorkItem; workspace: Workspace; online: boolean; client: SupervisionClient; role: HumanRole;
  onSelect: (id: string | null) => void;
  onOpenCommand: (item: WorkItem, action: CommandDescriptor) => void;
  onCreateIssue: (item: WorkItem) => Promise<void>;
}) {
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all");
  const [selectedEvidence, setSelectedEvidence] = useState<RecordDTO | null>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const metadata = fieldTaskAttributes(item, workspace);
  const evidenceIds = item.record.evidenceIds ?? [];
  const evidenceItems = workspace.items.filter(entry => entry.machine === "evidence");
  const linkedEvidence = evidenceIds.map(id =>
    ({ id, record: evidenceItems.find(entry => entry.record.id === id)?.record ?? null }));
  const linkedIds = [...new Set([
    ...(item.record.inspectionIds ?? []), ...(item.record.actionIds ?? []),
  ])];
  const linkedTasks = linkedIds.map(id => workspace.items.find(entry => entry.record.id === id))
    .filter((entry): entry is WorkItem => !!entry);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (selectedEvidence) return;
        event.preventDefault();
        onSelect(null);
      }
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      previous?.focus();
    };
  }, [onSelect, selectedEvidence]);

  const actions = item.actions.map(action => {
    const presentation = describeCommandAvailability(action, online);
    return {
      id: action.command,
      label: commands[action.command] || action.command,
      primary: ["close", "pass", "issue", "decide"].includes(action.command),
      disabled: presentation.disabled,
      availability: presentation.availability,
      availabilityLabel: presentation.label,
      reason: presentation.reason,
      onAction: () => onOpenCommand(item, action),
    };
  });

  const originalInfo = item.record.description || item.record.report?.facts || null;
  return createPortal(
    <div className="fw-task-modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !selectedEvidence) onSelect(null);
      }}>
      <section className="fw-task-modal field-task-detail" ref={dialogRef}
        role="dialog" aria-modal="true" tabIndex={-1}
        aria-label="업무 상세" data-ui-component="field-task-detail">
        <header className="fw-task-modal-titlebar">
          <strong>{machineLabels[item.machine] || item.machine} #{item.record.id.slice(0, 8)}</strong>
          <button type="button" title="업무 상세 닫기" aria-label="업무 상세 닫기"
            onClick={() => onSelect(null)}><X size={18} aria-hidden="true"/></button>
        </header>
        <div className="fw-task-modal-body">
          <main className="fw-task-modal-activity" aria-label="업무 활동 내역">
            <div className="fw-task-modal-headline">
              <span className="fw-task-modal-avatar" aria-hidden="true">
                {(metadata.assigneeName || "DO").slice(0, 2).toUpperCase()}
              </span>
              <div className="fw-task-modal-headline-text">
                <small>#{item.record.id.slice(0, 8)} · {machineLabels[item.machine] || item.machine}</small>
                <h2>{recordTitle(item.record)}</h2>
              </div>
              <StatusBadge status={item.record.status}>{statusLabel(item.record.status)}</StatusBadge>
            </div>
            {originalInfo && <section className="fw-task-modal-section fw-task-description" aria-label="업무 내용">
              <p>{originalInfo}</p>
            </section>}
            {linkedIds.length > 0 && <section className="fw-task-modal-section" aria-label="관련 업무">
              <h3>관련 업무 <small>({linkedIds.length})</small></h3>
              <div className="fw-task-related-items">
                {linkedTasks.map(related =>
                  <div className="fw-task-related-item" key={related.record.id}>
                    <span>{machineLabels[related.machine] || related.machine}</span>
                    <strong>{recordTitle(related.record)}</strong>
                    <small>{statusLabel(related.record.status)}</small>
                  </div>)}
                {linkedTasks.length < linkedIds.length && <small>연결된 일부 업무는 현재 조회 권한에 포함되지 않습니다.</small>}
              </div>
            </section>}
            <section className="fw-task-modal-section" aria-label="업무 점검표">
              <div className="fw-task-section-heading">
                <ClipboardList size={16} aria-hidden="true"/><h3>점검표</h3>
              </div>
              {client.kind === "http"
                ? <FieldChecklistPanel key={workspace.project.id + ":" + item.record.id}
                    client={client} workspace={workspace} subject={item} online={online}/>
                : <p className="fw-task-muted">점검표를 불러올 수 없는 미리보기 환경입니다.</p>}
            </section>
            <section className="fw-task-modal-section fw-task-modal-timeline" aria-label="작업 활동">
              <div className="fw-task-section-heading fw-task-activity-heading">
                <h3>활동 내역</h3>
                <label>표시 <select aria-label="작업 활동 필터" value={activityFilter}
                  onChange={event => setActivityFilter(event.target.value as ActivityFilter)}>
                  <option value="all">전체</option>
                  <option value="history">변경이력</option>
                  <option value="discussion">대화</option>
                  <option value="evidence">증빙</option>
                </select></label>
              </div>
              {activityFilter === "all" && <div className="fw-task-activity-facts">
                <CheckCircle2 size={15} aria-hidden="true"/>
                <span>현재 업무 상태: {statusLabel(item.record.status)}</span>
                <small>공식 변경사항은 아래 감사기록에서 확인합니다.</small>
              </div>}
              <div key="official-task-audit" className="fw-task-audit-slot">
                {(activityFilter === "all" || activityFilter === "history") &&
                  <FieldTaskAudit key={workspace.project.id + ":" + item.record.id}
                    client={client} workspace={workspace} item={item} online={online}/>}
              </div>
              {(activityFilter === "all" || activityFilter === "evidence") && (
                <div className="fw-task-evidence-section">
                  <h4>연결된 증빙 <small>{evidenceIds.length}건</small></h4>
                  {linkedEvidence.length
                    ? linkedEvidence.map(({ id, record }) => record
                      ? <button type="button" key={id} className="fw-task-evidence-button"
                          onClick={() => setSelectedEvidence(record)}>
                          <Paperclip size={15} aria-hidden="true"/>
                          <span>{recordTitle(record)}</span>
                          <small>보기</small>
                        </button>
                      : <div className="fw-task-evidence-unavailable" key={id}>
                          <Paperclip size={14} aria-hidden="true"/>
                          <span>연결 자료 ({id.slice(0, 8)})</span>
                          <small>열람 권한 또는 조회 목록 확인 필요</small>
                        </div>)
                    : <p className="fw-task-muted">연결된 증빙이 없습니다.</p>}
                </div>
              )}
              {(activityFilter === "all" || activityFilter === "discussion") && (
                <FieldTaskDiscussions key={workspace.project.id + ":" + item.record.id}
                  client={client} workspace={workspace} subject={item} online={online}/>
              )}
            </section>
          </main>
          <aside className="fw-task-modal-properties field-task-detail-properties" aria-label="업무 속성 및 처리">
            <h3>업무 속성</h3>
            <dl>
              <div><dt><CheckCircle2 size={14}/> 상태</dt><dd>{statusLabel(item.record.status)}</dd></div>
              <div><dt>담당자</dt><dd>{metadata.assigneeName || (metadata.assigneeId ? "등록된 담당자" : "미지정")}</dd></div>
              <div><dt>우선순위</dt><dd>{metadata.priority || "미지정"}</dd></div>
              <div><dt><MapPin size={14}/> 도면·위치</dt><dd>{metadata.locationName || metadata.locationId || "미지정"}</dd></div>
              <div><dt>공종</dt><dd>{metadata.discipline || "미지정"}</dd></div>
              <div><dt><CalendarDays size={14}/> 마감일</dt><dd className={metadata.isOverdue ? "late" : ""}>{metadata.dueText || "미지정"}</dd></div>
              <div><dt>기록 버전</dt><dd>{item.record.version}</dd></div>
            </dl>
            <RecordDrawingLinks key={workspace.project.id + ":" + item.record.id}
              client={client} projectId={workspace.project.id} item={item}/>
            <div className="field-task-detail-actions">
              <h3>감리 업무 처리</h3>
              {actions.length ? <ActionGate actions={actions}/>
                : <p>현재 권한 및 업무 상태에서 가능한 처리가 없습니다.</p>}
              {item.machine === "observation" && item.record.status === "confirmed" && role === "SUP" &&
                <button className="primary" type="button" disabled={!online}
                  onClick={() => void onCreateIssue(item)}>지적사항으로 등록</button>}
            </div>
            <details className="field-task-technical">
              <summary><FileText size={14} aria-hidden="true"/> 원본 기록</summary>
              <RecordDetails value={item.record}/>
            </details>
            {!finished.has((item.record.status || "").toLowerCase()) &&
              <p className="fw-task-muted">대화와 증빙 등록만으로 감리 승인이 완료되지 않습니다.</p>}
          </aside>
        </div>
      </section>
      {selectedEvidence && <EvidenceDetailPreview client={client} workspace={workspace}
        evidence={selectedEvidence} allEvidence={evidenceItems.map(entry => entry.record)}
        onClose={() => setSelectedEvidence(null)} />}
    </div>, document.body
  );
}
