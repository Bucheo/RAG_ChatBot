# DataSheet AI — RAG 데이터시트 분석 & Q&A 챗봇

iLovePDF의 UI/UX(화이트 배경, 레드 포인트 컬러, 드래그앤드롭 업로드, 카드형 레이아웃)를 참고해 만든
RAG(Retrieval-Augmented Generation) 기반 데이터시트 분석 챗봇 프론트엔드입니다.

## 실행 방법

```bash
npm install
npm run dev
```

`npm run dev`는 프론트엔드(Vite, :5173)와 인증 API 서버(Express, :4000)를 동시에 실행합니다.
문서 업로드와 질의응답에는 FastAPI 백엔드(:8000)도 필요합니다. 저장소 루트에서 `uv run uvicorn app.main:app --reload`로 실행하세요.

Vite 프록시가 `/api/auth` 요청은 인증 서버로, 나머지 `/api` 요청은 FastAPI 백엔드로 전달하므로 브라우저에는 하나의 origin(5173)으로만 보입니다.

## 인증(로그인/회원가입/마이페이지) 구조

- `server/index.js` — 인증 API 서버. bcrypt로 비밀번호를 해싱하고, 로그인 성공 시 JWT를 httpOnly 쿠키로 발급한다.
- `server/store.js` — 사용자 데이터를 프로젝트 루트의 `.data/users.json`에 저장하는 초경량 저장소 (데모용, 실서비스에서는 실제 DB로 교체).
  - `server/` 안이 아니라 바깥에 두는 이유: `node --watch`가 `server/` 디렉터리를 재귀 감시하므로, 그 안에 데이터 파일을 두면 로그인/가입 때마다 서버가 자신이 쓴 파일을 변경 감지해 재시작을 반복하는 버그가 생긴다.
- `src/lib/auth.ts` — 위 API를 호출하는 프론트 클라이언트 (fetch 기반, 세션 쿠키 자동 포함).
- `src/hooks/useAuth.tsx` — 로그인 상태를 앱 전역에 제공하는 컨텍스트.
- `src/components/AuthModal.tsx`, `src/components/MyPage.tsx`, `src/components/Navbar.tsx` — 로그인/가입 모달, 마이페이지, 로그인 상태에 따른 내비게이션 UI.

문서 업로드와 질의응답은 로그인해야 쓸 수 있고, 각 사용자에게는 자기 문서만 보입니다.
FastAPI 는 요청의 세션 쿠키를 인증 서버(`AUTH_URL`, 기본 `http://localhost:4000`)에 확인한 뒤(`app/auth.py`),
채팅방의 `owner_id` 로 소유권을 검사합니다.

## RAG 백엔드 연동

PDF 파싱, 청크 분할, 임베딩, 검색, 답변 생성은 모두 FastAPI 백엔드에서 처리합니다. API 키는 백엔드의 `.env`에만 두고 프론트엔드에는 넣지 않습니다.

- `src/lib/api.ts` — 백엔드 호출 (채팅방 생성/삭제, 문서 업로드/조회, 질문)
- `src/hooks/useRagChat.ts` — 상태 관리. 파일마다 채팅방을 만들어 업로드하고, 분석이 끝날 때까지 상태를 조회합니다.
- `src/components/*`, `src/App.tsx` — 화면 구성

업로드는 PDF만 지원합니다. 대화 내역은 백엔드의 `data/chats/`에 채팅방별로 저장되며, 채팅방을 삭제하면 함께 지워집니다.

## 프로덕션 배포 전 반드시 확인할 것 (인증)

- `JWT_SECRET` 환경변수를 충분히 긴 무작위 값으로 설정 (기본값은 개발용 더미 시크릿).
- HTTPS 환경에서는 `server/index.js`의 쿠키 옵션에 `secure: true` 추가.
- `.data/users.json` 대신 실제 DB(PostgreSQL 등)로 교체 — 파일 기반 저장은 동시 쓰기 충돌에 안전하지 않습니다.
