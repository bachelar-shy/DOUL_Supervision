# REA 실제 Fieldwire 기능·UI 분석 / DOUL 적용 기록

- 분석일: 2026-11-19 (ICT)
- 분석도구: REA 6.9.0 (Mac mini, 기존 로그인된 Fieldwire Chrome에 CDP 연결)
- 대상: 사용자가 로그인한 Fieldwire 시험용 프로젝트의 실제 웹 화면
- 분석 방식: REA `inspect-web-page` 및 `capture-web-screenshot`, read-only browser navigation
- 제한: 프로젝트 내 **기존 자료를 조회만** 했으며 Fieldwire 데이터 등록·수정·삭제 및 접근 제한 우회는 수행하지 않음. 다운로드한 저작권 보호 자료나 Fieldwire 코드/자산은 DOUL에 포함하지 않음
- 증거는 로컬 `/Users/automation/work/rea-doul-poc/fieldwire-target`에 별도 보관. Fieldwire의 프로젝트 ID·작업 내용·첨부 파일은 Git 저장소에 복사하지 않음

## 1. 실제 측정 관찰

### 도면 목록(Plans)

- 1200×747 화면에서 좌측 고정 탐색 패널은 **약 220px**이며, 항목은 도면·작업·사진·파일·양식 등
- 상단 전체 검색 영역 아래 별도 도면용 조작 줄: 새 도면, 폴더, Actions, Filters, Revision, 카드/목록 전환
- 도면 카드에는 미리보기, 도면번호, 도면명, 우측 작은 숫자형 표시가 결합
- 원본 REA 기록: `fieldwire-logged-plans-page.json`, `fieldwire-logged-plans-screenshot.png`

### 개별 도면(Plan viewer)

- 좌측 전체 메뉴 220px 유지, 중앙 도면/편집 영역이 대부분 차지
- 도면 위 **폭 약 30px의 검정색 세로 도구 막대**: 확대, 핀, 도면 연결, 마크업, 측정, 색상/선택, 실행취소
- 우측 도면별 **작업 목록 패널 약 190px**, 도면 하단에는 장 이동과 도면번호·개정 선택
- 원본 REA 기록: `fieldwire-logged-plan-viewer.json`, `fieldwire-logged-plan-viewer-screenshot.png`

### 작업 보드(Tasks)

- 보드 기본 배치: `Priority 1`, `Priority 2`, `Priority 3`, `Completed`, `Verified` 등, 열 폭 약 **200px**
- 카드 높이 약 50px의 고밀도 구성, 각 열 자체 스크롤, 우선순위에 따른 강조
- 우측 상단 작업 보기: **Kanban / Calendar / Gantt chart / Analytics**; 검색·정렬·필터·보고서 기능 별도
- 좌측 탐색: My tasks, Watched tasks, All tasks, Category
- REA: `fieldwire-tasks-clean-screenshot.png`, `fieldwire-logged-tasks.json`, `fieldwire-kanban-screen.png`

### 작업 상세(Task detail)

- 1200×747 화면에서 중앙 팝업 폭 약 **824px**, 상단 제목 막대 약 41px
- 본문 왼쪽 **약 63.5%**, 오른쪽 속성 **약 36.5%**; 좌측에 제목·연관 작업·점검표·활동/댓글/첨부를 연속 배치
- 우측 속성: 우선순위/상태, 분류, 담당자, 도면·위치, 시작/종료, 기타 정보
- 원본 REA: `fieldwire-task-detail.json`, `fieldwire-task-detail-screenshot.png`

### Calendar / Gantt / Analytics (REA 직접 관찰)

- Calendar: 월간 격자, 이전/다음, 일/주/월 선택, 우측 별도 작업 리스트
- Gantt: 제목·시작/종료일 테이블, 주별 타임라인, 우측 작업 리스트
- Analytics: 작업 우선순위별 가로막대·도넛·누적 추이 표시
- 증거: `fieldwire-calendar-screen.png`, `fieldwire-gantt-screen.png`, `fieldwire-analytics-screen.png`, 각 `*-inspect.json`

## 2. DOUL 반영

1. 우선순위별 칸반을 기본 구성으로 변경하고, 기존 감리 상태별 열은 선택 기능으로 제공. 값이 누락되었을 때 허위 우선순위를 생성하지 않고 '기타·미지정'에 표시
2. 칸반 카드의 폭·여백·글자 밀도 및 열별 스크롤 조정
3. 작업 상세를 기존 분할 탭 대신 REA 관찰 기준의 중앙 모달과 왼쪽 업무·점검표·활동, 오른쪽 속성으로 배치
4. 기존 `FieldChecklistPanel`, `FieldTaskDiscussions`, `EvidenceDetailPreview`, `RecordDrawingLinks`를 재사용하면서 내부 승인/권한 `ActionGate` 유지
5. 승인·지적 상태를 카드 드래그로 임의 변경하지 않음. 실제 감리 명령은 기존 DOUL 승인 API를 사용
6. 1200px 기준 모달 폭·중앙 위치·두 패널 분할 비율을 Playwright 회귀시험으로 검증
7. 모바일 터치 시 하단 메뉴에 '다음 50건' 버튼이 가려지는 문제 발견 및 수정

## 3. 아직 구현 완료라고 말할 수 없는 영역

| 화면/기능 | 상태 | 후속 검증 |
| --- | --- | --- |
| 실제 Fieldwire 도면 툴바의 각 도구 동작 | 화면 구조만 관찰 | 각 도구별 클릭/편집 흐름의 별도 실제 비교 필요 |
| Fieldwire와 유사한 보드·모달 | DOUL 개발본에 일부 구현 | 데스크톱/모바일 E2E 및 스크린샷 비교 |
| Calendar / Gantt / Analytics | Fieldwire REA 화면 분석 완료, DOUL에는 **미구현** | 실제 데이터 기준 달력·간트·분석 기능 개발 |
| 변경 이력 전체 활동 타임라인 | 현재 상태 표시와 댓글 제공, **전체 이벤트 연대기 미연결** | 정식 감사 이벤트와 권한 있는 증빙 조회 |
| 파일/첨부 썸네일·미리보기 | Workspace에 포함된 증빙은 접근 권한 하에 미리보기 재사용 | 권한별 E2E·사진 라이브러리 통합 |
| My/Watched/All 및 Category | DOUL에는 기존 '내 업무' 필터, 나머지는 부분적 | 권한이 있는 구독/참조 API 연계 |
| 오프라인 재동기화 | 기존 DOUL의 기능과 개별 E2E 보유 | Fieldwire와 행동 수준 비교 필요 |
| 타사 UI 동일성 | **동일하다고 판정하지 않음** | 전체 화면·상태·크기·밀도별 비교표와 승인이 필요 |

**해석:** REA의 실측 자료는 기능·패널·사용 흐름 설계를 뒷받침한다. REA 내부 코드 복제나 상용 제품 전체 동일성 입증을 의미하지 않는다.

## 4. 검증과 공개 범위 (2026-11-19)

- React/TypeScript 타입 검사 및 Vite 최적화 빌드 통과
- Fieldwire 작업 기능 관련 Playwright E2E: **30 / 30** (데스크톱·모바일)
- 기존 도면 관련 Playwright E2E: **14 / 14** (데스크톱·모바일), 도면 우측 목록 폭 조정 후 핵심 2 / 2 재시험 통과
- REA 실측 기준 중앙 업무 팝업 비율 시험(1200px): 데스크톱/모바일 2 / 2 통과
- 실제 사용 시험 서버: Tailnet HTTPS `https://automation-macmini.tail0e9ef7.ts.net:10004/` (Funnel 비활성화, Tailnet 내부 전용)
- 구 HTTP 주소 `http://100.68.153.58:5215/`는 HTTPS로 **302 리디렉션**. 초기 브라우저 HTTP의 `crypto.randomUUID` 제한 문제 방지
- 최종 HTTPS 시험 화면에서 웹/API 200, `isSecureContext=true`, 카드/모달 정상 열림, 브라우저 오류 0 확인
- API는 Mac mini 루프백 `127.0.0.1:8796`의 샘플 전용. 운영서버/기존 GitHub `main`에 변경 없음
- 재현 레이아웃의 추가 이미지 검증: `/Users/automation/work/rea-doul-poc/fieldwire-target/doul-rea-comparison-*.png` (git 저장소 미포함)
- 작업 브랜치: `feature/fieldwire-workflow-rea-20261118`, 변경사항 미커밋 상태. PR/병합은 수행하지 않음
