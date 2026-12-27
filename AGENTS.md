# WorkSight AI (`Jongwoo0101/genai-team-project`)

스마트 근태 관리 및 실시간 협업 시스템. 출퇴근 기록(`WorkLog`), 실시간 상태 공유(`StatusType`), AI 웹캠 기반 자리비움·근무 모니터링, 데일리 스탠드업, 팀·1:1 채팅, 미팅룸(참가 요청/승인/초대 및 로컬 미리보기), 알림(긴급 호출 포함)을 제공한다.

## 구조와 의존 방향

모노레포 3개 서비스로 구성되며(기본 브랜치: `Jongwoo0101`), `graphify` AST 분석 기준 182개 코드 파일(1,227노드, 2,954엣지)이 다음과 같이 연결된다.

- `backend/` — Spring Boot 3.5.14, Java 21, Gradle, JPA + H2 인메모리 DB, JWT, STOMP/SockJS(`/ws`), 포트 `8080`
  - 의존 방향: `controller` → `service` → `repository` → `entity` (공통 `dto`, `enums`, `exception`, `config`, `security`)
  - 핵심 허브: `Member`, `ChatRoom`, `MeetingRoom`, `StatusType`, `ChatService`, `MeetingRoomService`, `StatusService`, `NotificationService`, `MemberService`
- `frontend/` — React 19, TypeScript, Vite 8, Tailwind CSS 4, Zustand 5, React Router 7, Recharts, SockJS/STOMP, 포트 `5173` (`/api`, `/ws`를 `localhost:8080`으로 프록시)
  - 의존 방향: `pages` / `components` → `domains/<domain>/{components,hooks,stores,api}` / `hooks` → `lib/{api,websocket,wsEvent,userScopedStorage,datetime,types,constants}`
  - 핵심 허브: `useAuthStore`, `useTeamStore`, `useCommuteStore`, `useVideoCallStore`, `requestWithAuth()`
- `ai_model/` — Python, `websockets`, OpenCV, MediaPipe, Ultralytics YOLO(`yolo26n.pt`), WebSocket `ws://localhost:8765/ws/monitor`
  - 의존 방향: `server.py`(또는 CLI `src/main.py` + `src/camera.py`) → `src/detectors/{face,pose,object}_detector.py` → `src/state_classifier.py` → `src/event_client.py`
- 서비스 간 통신: Frontend ↔ Backend(REST `/api/**` + STOMP `/ws`), Frontend → AI Server(`ws://localhost:8765/ws/monitor` 프레임 전송/결과 수신), AI Server → Backend(`PUT http://localhost:8080/api/status/ai`).

## 명령어

### 실행해 확인한 명령
- Backend 빌드/테스트: `cd backend && ./gradlew build` (성공, Java 21; `compileTestJava`/`test`는 `NO-SOURCE`로 자동 테스트 0개)
- Frontend 빌드(타입 검사 포함): `cd frontend && npm run build` (`tsc -b && vite build`, 성공)
- Frontend 린트: `cd frontend && npm run lint` (`eslint .`, 현재 오류 10건·경고 2건으로 실패)
- Frontend 테스트: `cd frontend && npm test` (`vitest run`, 현재 19개 중 18개 통과, `standupStore.test.ts` 1건 실패)
- AI 테스트: `cd ai_model && python3 -m unittest discover -s tests -v` (현재 4개 모두 실패)
- AI 의존성 확인: `ai_model/.venv/bin/pip install --dry-run -r ai_model/requirements.txt` (`mediapipe==0.10.14` 미발견으로 실패)
- 지식그래프 생성(로컬 AST, API 키 불필요): `graphify extract . --code-only && graphify cluster-only . --no-label --no-viz`

### 코드에서 확인했으나 실행하지 못한 명령
- 전체 기동 스크립트: `./run_all.sh` (포트 8080·8765·5173 순차 실행; `pip install` 실패를 무시하고 진행함)
- Backend 실행: `cd backend && ./gradlew bootRun`
- Frontend 설치/개발 서버: `cd frontend && npm install` / `npm run dev`
- AI 서버 설치/실행: `cd ai_model && pip install -r requirements.txt && python server.py`

## 도메인 규칙과 협업 기준

- 상태 전이(`StatusType`): `WORKING`(출근 시 자동), `OFFLINE`(퇴근 시 자동), `MEETING`(미팅룸 입장 시 자동, AI·수동 변경 불가), `FOCUS`(수동 설정 전용), `AWAY`(AI 판별). `EventClient`는 `MEETING` 전송을 차단하고 `BREAK`를 `AWAY`로 보정한다.
- 역할(`Role`): `MANAGER`는 복수 팀을 소유(`Team.manager`), `EMPLOYEE`는 단일 팀에 소속(`Member.team`).
- 출퇴근(`WorkLog`): `(member_id, work_date)` 기준 하루 1회 출근 제약. 상태 변경과 STOMP 브로드캐스트는 `StatusService`에 위임하고 트랜잭션 커밋 후(`afterCommit`) 발행한다.
- 프론트 세션 격리: 토큰·유저 정보는 `sessionStorage`, 도메인 상태는 `localStorage` 사용자별 키(`:${userId}`)로 격리하고 로그인·로그아웃 시 정리한다.
- 보안 점검 원칙: 인증, 인가(팀·회의방·WebSocket 구독/전송 대상 소속 검증), 입력 검증, 시크릿 관리, 로깅, TLS 설정을 바꿀 때는 반드시 보안 점검과 권한 경계 테스트를 거친다. 시크릿·토큰·채팅 내용 등 민감 정보는 코드·설정 기본값·로그·콘솔·커밋에 남기지 않는다.
- 언어·진행 기준(기존 `.agents/GEMINI.md` 통합): 사용자 대화와 프로젝트 문서는 한국어, 코드 주석·식별자·커밋 메시지는 영어를 사용한다. 작업 전 `TODO.md`를 확인하고 불확실한 점은 추측하지 말고 확인한다. 숏컷 없이 완전하게 구현하고 검증 단계를 생략하지 않는다.

## 건드리면 안 되는 것 / 주의 사항

- `origin/docs/specifications` 브랜치: 저장소 전체 삭제 커밋이 포함되어 있어 그대로 병합 금지.
- 기본 브랜치 `Jongwoo0101`은 팀 공용 브랜치이므로 직접 푸시·임의 병합 금지(PR 리뷰 후 팀 합의로 병합).
- `ai_model/yolo26n.pt`(가중치 파일), 루트 `package.json`(미사용), `backend/src/README.md`와 `docs/backend/backend_doc.md`(거의 동일한 1,588줄 문서 중복)는 팀 협의 없이 삭제·개편하지 않는다.
- `.agents/GEMINI.md`와 `.agents/rules/ai-team-standards.md`는 Antigravity 템플릿이 남아 있어 실제 스택(React+Vite, Spring Boot+H2)과 충돌하는 항목(Next.js, Supabase, Vercel, `PLAN.md`, `main`/`dev`/`feature/*`)을 포함한다. 기술 결정은 실제 코드와 이 문서를 기준으로 따른다.

## 알려진 기능·빌드·테스트 문제

- AI 서버: `ai_model/requirements.txt`의 `mediapipe==0.10.14` 설치 실패(코드도 `mp.solutions`에 의존); `ai_model/tests/test_state_classifier.py` 4건이 삭제된 상태명(`NORMAL`, `SLEEP`, `SMARTPHONE`)을 기대해 실패; `ai_model/server.py`가 감지기·분류기 인스턴스를 연결 간 공유함.
- 프론트 린트/테스트: `eslint .` 오류 10건(`no-explicit-any`, `react-hooks/purity`, `set-state-in-effect`, `preserve-caught-error`), `standupStore.test.ts`가 날짜 `2026-06-02`를 하드코딩해 실패.
- 백엔드/프론트 기능 결함: 팀 삭제 시 초대 코드 외래 키 제약으로 실패(`TeamService.deleteTeam`), 관리자 생성 회의방이 `host.team.id` 조회 기준 불일치로 목록 미노출(`MeetingRoomRepository`), 재로그인 시 팀 목록(`fetchMyTeams` 미호출)과 당일 출근 상태 미복원, 통화 종료·로그아웃 시 일부 미디어 트랙 미정리, `frontend/src/lib/websocket.ts` 단일 콜백 덮어쓰기, "회의 중" 수동 버튼 서버 400 거절, UTC(`toISOString()`) 기준 날짜 계산으로 KST 0~9시 날짜 어긋남, 화상회의 WebRTC 미구현(로컬 미리보기+플레이스홀더), `reissueToken` 미연결.

## Skill routing

When the user's request matches an available skill, ALWAYS invoke it using the Skill
tool as your FIRST action. Do NOT answer directly, do NOT use other tools first.
The skill has specialized workflows that produce better results than ad-hoc answers.

Key routing rules:
- Product ideas, "is this worth building", brainstorming → invoke office-hours
- Bugs, errors, "why is this broken", 500 errors → invoke investigate
- Ship, deploy, push, create PR → invoke ship
- QA, test the site, find bugs → invoke qa
- Code review, check my diff → invoke review
- Update docs after shipping → invoke document-release
- Weekly retro → invoke retro
- Design system, brand → invoke design-consultation
- Visual audit, design polish → invoke design-review
- Architecture review → invoke plan-eng-review

## 작업 규칙

1. 구현, 개선, 수정 등 작업 진행은 로컬과 원격에 브랜치/워크트리(반드시 프로젝트 폴더 `.worktrees` 밑에 만들 것) 개설 후 진행.
2. 모든 코드는 '클린아키텍처'와 'SOLID' 원칙을 절대 준수할 것. (아키텍처는 일류적 구성이어야 함.)
3. 설계상 필요한(타당한) 경우를 제외하고 중복구현을 절대 금지함.
4. advisor 및 code-review를 적극 활용해 2번 원칙과 코드 품질을 유지할 것. 리뷰는 변경 전체를 한 번에 하고, 지적 사항을 모두 고친 뒤 고친 부분만 다시 확인할 것. (600줄이 넘어가는 파일은 미준수 의심해볼 것.)
5. 작업 범위를 축소하거나 미루지 말 것. 발견한 결함은 모두 근본 수정. 새 기능은 추가하지 말고 보고.
6. 규칙은 메모리가 아닌 구조(테스트·훅·검사)로 강제할 것.
7. 해당 브랜치를 각 단계별로 커밋(커밋은 항상 원격도 함께)/푸시. (원격 레포가 없는 경우 private 레포 생성)
8. 끝나면, 전체 CI를 통과시킨 뒤 PR로 묶어 메인으로 머지 후 배포·검증. (배포 설정이 되어 있지 않으면 무시) 테스트 합격 여부를 시간·속도나 재실행에 기대지 말 것.
9. 마무리로 해당 브랜치와 워크트리를 로컬·원격 모두 제거(로컬 브랜치 폴더 포함). graphify 지식그래프 갱신.
10. 작업은 의존관계를 파악해 워크플로우 및 다중 에이전트를 활용할 것. (의미없는 대기 시간 최소화)
11. 스킬을 적절하게 활용할 것. (필수: graphify[`graphify-out`은 `.gitignore`에 추가] / 선택: hallmark, Impeccable, unslop, cloudflare/security-audit-skill)
12. 깃허브 CI 사용 금지. (배포를 위한 Caddy 정도만 허용)
13. Paseo Advisor(/paseo-advisor, [Advisor])는 사용자가 별도로 지정하지 않으면 Advisor(Claude)를 우선 사용한다. Claude 사용 불가·한도 초과·서비스 오류일 때만 동일한 요청으로 Advisor Fallback(GPT)을 한 번 호출하고 전환 사실을 알린다. 거절·취소·권한 대기 시에는 전환하지 않는다.

## 이 프로젝트에 적용할 때

- **규칙 2 (클린 아키텍처 계층)**: Backend는 `controller` → `service` → `repository` → `entity`(컨트롤러의 리포지토리 직접 호출 금지), Frontend는 `pages`/`components` → `domains/*` → `lib/*`, AI는 `server.py` → `src/detectors/*` → `src/state_classifier.py` → `src/event_client.py` 방향을 지킨다.
- **규칙 3 (중복 금지)**: 기존에 알람/경고창 UI(`EmployeeViewContent.tsx`, `MeetingRoomPanel.tsx`), API 래퍼(`frontend/src/lib/api.ts`), 백엔드 문서(`backend/src/README.md`, `docs/backend/backend_doc.md`)가 중복되어 있다. 수정 시 통합하고 신규 코드에서 복제하지 않는다.
- **규칙 4 (600줄 기준)**: 현재 소스 코드 파일 중 600줄 초과는 없다(최대 `EmployeeViewContent.tsx` 518줄, `videoCallStore.ts` 509줄, `VideoCallModal.tsx` 498줄; 문서 파일만 초과). 500줄 이상 파일 수정 시 분리를 검토한다.
- **규칙 6 (구조적 강제)**: 현재 있는 로컬 검사는 Frontend `tsc -b`·`eslint .`·`vitest run`, Backend Gradle 컴파일뿐이다. Git 훅(`.husky`·`pre-commit`), Backend JUnit 테스트·정적 분석(Checkstyle/SpotBugs), AI 린터/타입 검사(`ruff`/`mypy`), 시크릿 스캔, 파일 길이(600줄) 검사는 아직 없다.
- **규칙 7·8·9 (팀 협업 및 전체 CI)**: 기본 브랜치는 `Jongwoo0101`이며 여러 사람이 쓰는 저장소이므로 PR 생성까지만 하고 팀 리뷰 후 병합한다(배포 설정 없음). "전체 CI"에 해당하는 로컬 명령은 `cd backend && ./gradlew build`, `cd frontend && npm run build && npm run lint && npm test`, `cd ai_model && python3 -m unittest discover -s tests -v`이다. 날짜·타이머 테스트는 고정 시계를 사용한다.
- **규칙 11 (스킬 적용)**: 필수 `graphify`는 `graphify extract . --code-only && graphify cluster-only . --no-label --no-viz`로 API 비용 없이 갱신한다(`graphify-out/`은 `.gitignore`에 포함). 웹 UI 화면이 있으므로 `hallmark`, `Impeccable`, `unslop` 모두 해당하며, 인증·인가·웹소켓 작업에는 `cloudflare/security-audit-skill`을 적용한다.
- **규칙 12 (GitHub CI 금지)**: 현재 `.github/workflows`가 없다. GitHub Actions를 추가하지 않고 로컬 명령과 훅으로 검증한다(`gstack-ship` 사용 시에도 워크플로 생성 금지).
