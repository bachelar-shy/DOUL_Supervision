import { useEffect, useState } from "react";
import { MapPin, ChevronRight } from "lucide-react";
import type { SupervisionClient } from "../data/supervision-client";
import type { WorkItem } from "../data/ui-contract";
import { loadDrawingPinIndex, type DrawingPinActivity } from "../data/drawing-pin-activity-client";
import { drawingPinLabels } from "../data/drawing-sheet-client";
import { requestDrawingFocus } from "../data/drawing-focus";
import "./record-drawing-links.css";

const domainForMachine: Record<string, string> = {
  inspection: "Inspection",
  issue: "Issue",
  observation: "Observation",
  action: "Action",
};

/** An existing, authorized drawing pin links a formal work item back to its location.
 * These links are navigation aids and do not change the work item's approval status.
 */
export function RecordDrawingLinks({ client, projectId, item }: {
  client: SupervisionClient;
  projectId: string;
  item: WorkItem;
}) {
  const [pins, setPins] = useState<DrawingPinActivity[]>([]);
  const domain = domainForMachine[item.machine];
  const recordId = item.record.id;

  useEffect(() => {
    if (!domain || client.kind !== "http") {
      return;
    }
    let active = true;
    setPins([]);
    const reload = async () => {
      try {
        const result = await loadDrawingPinIndex(client);
        if (!active) return;
        setPins(result.items.filter(pin =>
          pin.status === "linked" &&
          pin.recordRef?.objectType === domain && pin.recordRef.objectId === recordId));
      } catch {
        if (active) setPins([]);
      }
    };
    void reload();
    window.addEventListener("doul-drawing-pin-activity", reload);
    return () => {
      active = false;
      window.removeEventListener("doul-drawing-pin-activity", reload);
    };
  }, [client, projectId, recordId, domain]);

  if (!domain || !pins.length) return null;
  return <section className="record-drawing-links" aria-label="업무와 연결된 도면 위치">
    <div className="record-drawing-links-heading"><MapPin size={16} aria-hidden="true"/>
      <strong>도면 위치</strong><small>{pins.length}곳</small>
    </div>
    <div className="record-drawing-links-list">
      {pins.map(pin => <button type="button" key={pin.pinId}
        aria-label={pin.sheetNumber + " " + drawingPinLabels[pin.kind] + " 위치 열기"}
        onClick={() => requestDrawingFocus(projectId, pin.sheetId, pin.pinId)}>
        <span><strong>{pin.sheetNumber}</strong><small>{pin.sheetTitle} · {drawingPinLabels[pin.kind]}</small></span>
        <ChevronRight size={16} aria-hidden="true"/>
      </button>)}
    </div>
  </section>;
}
