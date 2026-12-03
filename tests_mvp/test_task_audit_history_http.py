"""Authenticated, cursor-paginated supervision audit projection for a single work item."""
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.reference.engine import uid
from services.api.main import create_app


class TaskAuditHistoryHttpTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = create_app(str(Path(self.temp.name) / "audit.sqlite"), demo=True)
        self.http = TestClient(self.app)
        session = self.http.post("/dev/sessions", json={"actorGroup": "SUP"}).json()
        self.project = session["projectId"]
        self.headers = {
            "Authorization": "Bearer " + session["accessToken"],
            "X-RoleAssignment-Id": session["actor"]["roleAssignmentId"],
        }
        self.actor = session["actor"]["partyId"]
        workspace = self.http.get("/projects/" + self.project + "/workspace", headers=self.headers).json()
        issue = next(item for item in workspace["items"] if item["machine"] == "issue")
        self.issue = issue["record"]["id"]
        self.version = issue["record"]["version"]
        self.path = "/projects/" + self.project + "/field/task-audit"

        # Trusted synthetic events test only history projection and paging. They do
        # not represent successful workflow commands or mutate the record state.
        with self.app.state.store.transaction(write=True):
            self.expected_count = sum(
                event["objectRef"]["objectType"] == "Issue"
                and event["objectRef"]["objectId"] == self.issue
                for event in self.app.state.store.engine.audit_events) + 7
            for index in range(7):
                self.app.state.store.engine._audit.append({
                    "id": uid(), "projectId": self.project,
                    "objectRef": {"objectType": "Issue", "objectId": self.issue, "version": self.version},
                    "command": "issue:assign", "actorPartyId": self.actor,
                    "roleAssignmentId": self.headers["X-RoleAssignment-Id"],
                    "at": "2026-11-19T01:" + str(index).zfill(2) + ":00Z",
                    "beforeVersion": self.version, "afterVersion": self.version + 1,
                    "beforeState": "open", "afterState": "assigned",
                    "idempotencyKey": "PRIVATE-IDEMPOTENCY-" + str(index),
                    "requestHash": "PRIVATE-REQUEST-HASH",
                })
            self.app.state.store.engine._audit.append({
                "id": uid(), "projectId": self.project,
                "objectRef": {"objectType": "Issue", "objectId": uid(), "version": 1},
                "command": "issue:close", "actorPartyId": self.actor,
                "roleAssignmentId": self.headers["X-RoleAssignment-Id"],
                "at": "2026-11-19T02:00:00Z",
                "beforeVersion": 1, "afterVersion": 2,
                "beforeState": "assigned", "afterState": "closed",
                "idempotencyKey": "UNRELATED-SECRET", "requestHash": "SECRET",
            })

    def tearDown(self):
        self.http.close()
        self.app.state.store.close()
        self.temp.cleanup()

    def params(self, **options):
        return {"subjectType": "Issue", "subjectId": self.issue, **options}

    def test_cursor_reads_all_project_authorized_events_without_sensitive_fields(self):
        first = self.http.get(self.path, headers=self.headers, params=self.params(limit=3))
        self.assertEqual(first.status_code, 200, first.text)
        page1 = first.json()
        self.assertEqual(page1["count"], self.expected_count)
        self.assertEqual(len(page1["items"]), 3)
        self.assertTrue(page1["nextCursor"])
        second = self.http.get(self.path, headers=self.headers,
                               params=self.params(limit=3, cursor=page1["nextCursor"]))
        self.assertEqual(second.status_code, 200, second.text)
        page2 = second.json()
        self.assertEqual(len(page2["items"]), 3)
        pages = [page1, page2]
        while pages[-1]["nextCursor"]:
            further = self.http.get(self.path, headers=self.headers,
                params=self.params(limit=3, cursor=pages[-1]["nextCursor"]))
            self.assertEqual(further.status_code, 200, further.text)
            pages.append(further.json())
        self.assertIsNone(pages[-1]["nextCursor"])
        all_ids = [item["id"] for page in pages for item in page["items"]]
        self.assertEqual(len(all_ids), self.expected_count)
        self.assertEqual(len(all_ids), len(set(all_ids)))
        self.assertNotIn("idempotencyKey", str(page1))
        self.assertNotIn("requestHash", str(page1))
        self.assertNotIn("PRIVATE", str(page1))
        self.assertEqual([item["at"] for item in page1["items"]],
                         sorted([item["at"] for item in page1["items"]], reverse=True))

    def test_target_and_role_authorization_each_request(self):
        self.assertEqual(self.http.get(self.path, params=self.params()).status_code, 401)
        self.assertEqual(self.http.get(self.path, headers=self.headers,
            params=self.params(subjectId=uid())).status_code, 404)
        self.assertEqual(self.http.get(self.path.replace(self.project, uid()),
            headers=self.headers, params=self.params()).status_code, 404)
        self.assertEqual(self.http.get(self.path, headers=self.headers,
            params=self.params(subjectType="WorkItem")).status_code, 422)
        self.assertEqual(self.http.get(self.path, headers=self.headers,
            params=self.params(limit=101)).status_code, 422)
        self.assertEqual(self.http.get(self.path, headers=self.headers,
            params=self.params(cursor=uid())).status_code, 422)

    def test_revocation_prevents_followup_pages(self):
        start = self.http.get(self.path, headers=self.headers, params=self.params(limit=2))
        self.assertEqual(start.status_code, 200, start.text)
        role_id = self.headers["X-RoleAssignment-Id"]
        with self.app.state.store.transaction(write=True):
            self.app.state.store.engine._records[("RoleAssignment", role_id)]["active"] = False
        denied = self.http.get(self.path, headers=self.headers,
            params=self.params(limit=2, cursor=start.json()["nextCursor"]))
        self.assertEqual(denied.status_code, 403)


if __name__ == "__main__":
    unittest.main()
