# Fieldwire-target REA evidence — 2026-11-18

## Corrected target and scope

- Target to analyze: **Fieldwire**, not DOUL JavaScript.
- Purpose: observed Fieldwire UI/UX behavior -> independent, compatible DOUL implementation and Playwright validation.
- Do not treat public help text or a login screen as an observed logged-in application.
- Do not bypass authentication, anti-bot verification, subscription gates, access control or reuse Fieldwire's proprietary code/assets.
- Keep DOUL's formal supervision authority and role controls independent.

## REA direct observation (Mac mini, v6.9.0)

| Target | REA result | Authority | Evidence |
| --- | --- | --- | --- |
| https://app.fieldwire.com/ | Redirected to `/auth/sign_in`; REA captured only authentication UI | **Direct REA observation, anonymous** | `/Users/automation/work/rea-doul-poc/fieldwire-target/public-app-evidence.json` |
| Fieldwire help: Plans | Automated Chromium displayed 'Performing security verification'; target article not observed | **Blocked; no claim of internal UI observation** | `plans-guide-evidence.json` |
| Fieldwire help: Tasks Views | Same security verification; target article not observed | **Blocked** | `tasks-views-evidence.json` |
| Fieldwire help: Tasks | Same security verification; target article not observed | **Blocked** | `task-detail-evidence.json` |
| https://www.fieldwire.com/support/using-fieldwire/ | REA captured browser accessibility/DOM of public marketing workflow page | **Public material, not authenticated Fieldwire workspace** | `public-workflow-evidence.json` |

Browser available for authorized Fieldwire test-account sign-in:
- Dedicated Chrome for Testing profile: `/Users/automation/work/rea-doul-poc/fieldwire-target/browser-profile`
- CDP local-only address: `http://127.0.0.1:9223`
- Target: `https://app.fieldwire.com/auth/sign_in`
- `rea list-browser-targets http://127.0.0.1:9223` confirms Fieldwire target.
- User must sign in through Mac mini GUI to an account/project they are authorized to inspect. **Do not put credentials in the repo, shell history, captured HAR, chat, or report.**
- Once signed in, REA can attach passively to a signed-in browser tab and record bounded UI scenarios, with response and request **bodies and header values disabled**. Avoid write operations unless a disposable sample project was authorized.

## Documented Fieldwire target behavior (NOT REA authenticated observations)

Source: Fieldwire public official help pages, retrieved by public web research rather than by REA browser (REA hit security verification).

1. **Plan view:** black vertical tool rail; full screen, zoom, task pin, cross-plan/attachment hyperlink, pencil/highlighter, shapes/cloud, symbol, text box, measurements, colors, selection, undo. Task list on right, filter options; markups and pins are associated with a sheet and revisions.
   - https://help.fieldwire.com/hc/en-us/articles/202909260-How-to-use-the-Single-Plan-View-and-Markup-Tools-Web
2. **Tasks:** side navigation `My Tasks`, `All Tasks`, `Watched Tasks`, then categories. Four main view types **Kanban, Calendar, Gantt, Analytics**. Status/due-date/priority groupings, per-column scroll, task actions such as reports and import.
   - https://help.fieldwire.com/hc/en-us/articles/202634034-Introduction-to-the-Tasks-Tab-and-Views
3. **Task detail:** messages and attachments in the activity pane, attributes on the right: status, category, assignee, linked plan, location, dates, tags, watchers, related task and checklist. Approvals must follow DOUL supervision workflow instead.
   - https://help.fieldwire.com/hc/en-us/articles/360003458332-Introduction-to-Tasks

## Difference/gating ledger

| Target area | DOUL development status | Evidence required before claiming Fieldwire parity |
| --- | --- | --- |
| Plan left toolbar | Reorganized from DOUL code; not live-Fieldwire verified | REA screenshot measurements and tool-by-tool interaction in authorized project |
| Plan right task rail | Existing DOUL pins and list; not measured against Fieldwire | REA click pin -> task detail, filter, responsive behavior |
| Task views | DOUL currently Board/List; Fieldwire public help documents four views | REA logged-in Kanban/Calendar/Gantt/Analytics interaction |
| Task detail | DOUL has overview/conversation/attachments/checklist tabs | REA observed activity stream, attachment preview, properties and back behavior |
| Mobile/offline | DOUL mock tests; Fieldwire public marketing documents offline sync | Authorized mobile workflow observation or recorded reference, plus DOUL offline E2E |
| Rights and data | DOUL own contract | Keep formal supervisor/contractor/owner authorization; never clone access bypass |

**Historical state as of 2026-11-18:** At that time, an authorized project was not yet available to REA. **Superseded on 2026-11-19** by actual authenticated Fieldwire observations and DOUL modifications documented in `docs/fieldwire-rea-observed-20261119.md`.

## Next, after sign-in in the prepared Chrome profile

1. `rea list-browser-targets http://127.0.0.1:9223`
2. Inspect authorized Fieldwire target URL, DOM/accessibility and viewport screenshot.
3. Record bounded, read-only UI scenarios: plan list -> sheet -> zoom, tool menus -> issue pin -> task detail -> attachments -> back; tasks all/mine/watched, board/calendar/gantt/analytics; mobile/responsive where supported.
4. Measure panel dimensions, spacing, icon grouping, keyboard/mouse/scroll and response states.
5. Implement independently in DOUL feature branch, compare behavior and screenshot geometry, E2E, permission regression; do not merge to main before verification.
