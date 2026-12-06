# 팀 플래너 기여 내역

2026년 12월 3~6일의 `master` 커밋을 기준으로 정리했습니다. 계정은 GitHub 기록을 기준으로 표기했습니다. 인증 초안처럼 한 계정이 작업한 내용을 다른 계정이 올린 경우에는 커밋 메시지와 변경 내용을 함께 확인했습니다.

| GitHub 계정 | 구현 기능 | API 및 외부 연동 |
| --- | --- | --- |
| `nathankim324nk-lab` | Express 서버와 기본 플래너 화면 구성, 할 일 관리, CSS 정리, 인증 초안의 메인 서버·화면 통합 | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`을 메인 서버에 연결. `GET·PUT /planner/:username`으로 플래너 조회·저장 지원. 브라우저의 `fetch`와 `localStorage` 사용. |
| `Park901` | 회원가입·로그인 및 사용자 관리 초안, 인증 상태 전달, 로그아웃 시 이전 할 일 정리 | 인증 초안에서 `POST /auth/register`, `POST /auth/login` 및 `/user`, `/user/:id`의 사용자 관리 엔드포인트 구현. 이후 기존 플래너 조회·저장 API와 로그아웃 API 사용. |
| `salmonth-0105` | 캘린더 날짜 선택 및 이동, 다크모드, 마감 일정 등록·D-Day·임박 마감 강조, 팀 변경 병합 | `localStorage`로 테마 설정 저장. 기존 e-캠퍼스 동기화가 가져온 과제 데이터를 마감 일정에 연계. |
| `angelsys1031-rgb` | 창원대 e-캠퍼스 과제·공지·쪽지 수집, 계정 자동 연동 및 로그인 시 동기화 | `POST /api/ecampus/sync` 추가. 기존 회원가입·로그인 API에 연동 로직 추가. Puppeteer를 사용한 웹 크롤링으로 데이터 수집. |
| `zirunge1` | 카테고리 필터, 주말·공휴일 표시, 캘린더 배치 및 마감일 표시 개선 | `GET /api/holidays/:year` 추가. 서버에서 Nager.Date의 `/api/v3/PublicHolidays/{year}/KR` 호출. |

## 관련 커밋

- `nathankim324nk-lab` — [초기화](../../commit/7ba6fb3), [기본 플래너](../../commit/40b3d24), [CSS 정리](../../commit/54b3da7), [인증 통합](../../commit/b3f7ec9)
- `Park901` — [인증 초안](../../commit/29906ce), [인증 상태 처리](../../commit/b0ec0eb), [할 일 상태 관리](../../commit/beb2efd)
- `salmonth-0105` — [날짜 선택](../../commit/546483a), [다크모드](../../commit/d46ac88), [마감 일정](../../commit/63c0cec), [팀 변경 병합](../../commit/692a21e)
- `angelsys1031-rgb` — [e-캠퍼스 수집](../../commit/95449ce), [자동 연동](../../commit/0e78814)
- `zirunge1` — [카테고리 필터](../../commit/97860d2), [팀 변경 병합](../../commit/77fd823), [휴일 표시](../../commit/db68bb3), [공휴일 API](../../commit/228edff), [캘린더 배치](../../commit/70de664)
