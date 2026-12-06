# 팀 플래너 기여 내역

2026년 12월 3~7일(한국시간)의 `master` 커밋을 기준으로 정리했습니다. 계정은 GitHub 기록을 기준으로 표기했습니다. 인증 초안처럼 한 계정이 작업한 내용을 다른 계정이 올린 경우에는 커밋 메시지와 변경 내용을 함께 확인했습니다.

| GitHub 계정 | 구현 기능 | API 및 외부 연동 |
| --- | --- | --- |
| `nathankim324nk-lab` | Express 서버와 기본 플래너 화면 구성, 할 일 관리, CSS 정리, 인증 초안의 메인 서버·화면 통합, Render 배포용 서버 바인딩 변경 | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`을 메인 서버에 연결. `GET·PUT /planner/:username`으로 플래너 조회·저장 지원. 브라우저의 `fetch`와 `localStorage` 사용. |
| `Park901` | 회원가입·로그인 및 사용자 관리 초안, 인증 상태 전달, 로그아웃 시 이전 할 일 정리 | 인증 초안에서 `POST /auth/register`, `POST /auth/login` 및 `/user`, `/user/:id`의 사용자 관리 엔드포인트 구현. 이후 기존 플래너 조회·저장 API와 로그아웃 API 사용. |
| `salmonth-0105` | 캘린더 날짜 선택 및 이동, 다크모드, 마감 일정 등록·D-Day·임박 마감 강조, 팀 변경 병합 | `localStorage`로 테마 설정 저장. 기존 e-캠퍼스 동기화가 가져온 과제 데이터를 마감 일정에 연계. |
| `angelsys1031-rgb` | 창원대 e-캠퍼스 과제·공지·쪽지 수집, 계정 자동 연동 및 로그인 시 동기화 | `POST /api/ecampus/sync` 추가. 기존 회원가입·로그인 API에 연동 로직 추가. Puppeteer를 사용한 웹 크롤링으로 데이터 수집. |
| `zirunge1` | 카테고리 필터, 주말·공휴일 표시, 캘린더 배치 및 마감일 표시 개선 | `GET /api/holidays/:year` 추가. 서버에서 Nager.Date의 `/api/v3/PublicHolidays/{year}/KR` 호출. |

## 관련 커밋

- `nathankim324nk-lab` — [초기화](../../commit/7ba6fb3), [기본 플래너](../../commit/40b3d24), [CSS 정리](../../commit/54b3da7), [인증 통합](../../commit/b3f7ec9), [Render 배포용 서버 바인딩](../../commit/ade4f65)
- `Park901` — [인증 초안](../../commit/29906ce), [인증 상태 처리](../../commit/b0ec0eb), [할 일 상태 관리](../../commit/beb2efd)
- `salmonth-0105` — [날짜 선택](../../commit/546483a), [다크모드](../../commit/d46ac88), [마감 일정](../../commit/63c0cec), [팀 변경 병합](../../commit/692a21e)
- `angelsys1031-rgb` — [e-캠퍼스 수집](../../commit/95449ce), [자동 연동](../../commit/0e78814)
- `zirunge1` — [카테고리 필터](../../commit/97860d2), [팀 변경 병합](../../commit/77fd823), [휴일 표시](../../commit/db68bb3), [공휴일 API](../../commit/228edff), [캘린더 배치](../../commit/70de664)

## `nathankim324nk-lab` 기여와 교재 개념 연결

기본 플래너 구현과 인증 통합 커밋을 기준으로 정리했습니다. 회원가입·로그인과 사용자 관리의 초기 REST 구현은 `Park901`의 작업이며, `nathankim324nk-lab`은 이를 메인 서버와 기존 화면에 통합했습니다.

| 교재 목차 | 프로젝트 코드와 연결되는 개념 |
| --- | --- |
| 09 Node.js 기본 | `app.js`에서 CommonJS `require()`로 `express`, `node:path`, `node:crypto`를 불러옵니다. `path.join(__dirname, 'public')`으로 정적 파일 경로를 구성하고, `randomUUID()`로 로그인 세션 ID를 생성합니다. |
| 10-01 웹 요청과 응답 | `public/auth.js`가 로그인 폼 데이터를 JSON으로 보내면 `app.js`가 입력과 계정을 확인하고 응답합니다. 브라우저는 응답을 받아 로그인 상태나 오류 메시지를 표시합니다. |
| 10-02 Express 서버 생성과 실행 | `express()`로 앱을 생성하고 `startServer()`에서 `app.listen(port, host)`를 호출합니다. 12월 7일 커밋은 수신 주소를 `127.0.0.1`에서 `0.0.0.0`으로 변경해 배포 환경의 외부 연결을 받을 수 있도록 했습니다. 포트는 기존과 같이 `process.env.PORT`가 있으면 그 값을 사용합니다. |
| 10-03 페이지 라우팅 | `express.static()`으로 `public`의 HTML·CSS·JS를 제공하고, `app.get()`, `app.post()`, `app.put()` 등으로 메서드와 URL에 맞는 핸들러를 연결합니다. `GET /planner/:username`과 `PUT /planner/:username`은 같은 경로에서 각각 조회와 저장을 처리합니다. |
| 10-04 요청 메시지와 응답 메시지 | `req.body`에서 로그인 입력과 저장할 할 일·메모를, `req.params.username`에서 URL의 사용자 이름을, `req.headers.cookie`에서 세션 쿠키를 읽습니다. `res.send()`와 `res.status()`로 응답을 보내며, 예를 들어 로그인 정보 불일치에 401을 반환합니다. |
| 10-05 미들웨어 | `app.use(express.json())`과 `app.use(express.urlencoded(...))`로 요청 본문을 파싱합니다. `app.use(express.static(...))`는 정적 파일 요청을 처리합니다. |
| 12 웹 브라우저에서의 자바스크립트 | `public/auth.js`에서 `fetch()`와 `async/await`로 인증 API를 호출합니다. 기본 플래너는 `public/planner.js`의 `localStorage.getItem()`과 `setItem()`으로 할 일과 메모를 브라우저에 저장합니다. |
| 13 문서 객체 모델 | 인증 화면은 `document.querySelector()`로 폼과 버튼을 선택하고 `addEventListener()`로 제출·클릭을 처리하며 `textContent`로 상태를 표시합니다. 기본 플래너는 `document.createElement()`와 `replaceChildren()`으로 일자 버튼과 할 일 목록을 렌더링합니다. |
| 14 jQuery | 해당 구현은 `querySelector()`, `addEventListener()` 등 브라우저 기본 DOM API를 사용합니다. |
| 15 프로젝트 — 이미지 슬라이더 | 이전·다음 달 버튼 클릭 시 표시 상태를 바꾸고 캘린더를 다시 그리는 흐름을 슬라이더의 이전·다음 버튼 처리와 연결해 볼 수 있습니다. |
| 16 최종 프로젝트 — 온라인 그림판 | 브라우저 이벤트로 화면을 갱신하고 서버와 데이터를 주고받는 구조가 공통됩니다. 플래너에서는 로그인 폼 제출과 일정 조회·저장이 이 구조의 예입니다. |

### 인증 통합에서 연결한 HTTP API

| 메서드와 경로 | 역할 |
| --- | --- |
| `POST /auth/register` | 회원가입 요청 처리 |
| `POST /auth/login` | 로그인 요청 처리 및 세션 생성 |
| `GET /auth/me` | 세션 쿠키를 읽어 현재 로그인 사용자 조회 |
| `POST /auth/logout` | 세션 종료 |
| `GET /planner/:username` | 해당 사용자의 할 일과 메모 조회 |
| `PUT /planner/:username` | 해당 사용자의 할 일과 메모 갱신 |

코드 근거는 [기본 플래너](../../commit/40b3d24), [인증 통합](../../commit/b3f7ec9), [Render 배포용 바인딩 변경](../../commit/ade4f65)에서 확인할 수 있습니다.
