# 오무무 (Omumu)

"오늘 무한도전 뭐 보지?"
보고 싶은 분위기나 출연자를 말하면 어울리는 무한도전 편을 골라 주는 채팅 서비스입니다.

<img src="./src/screenshots/chat-example.gif" alt="오무무 채팅 및 답변 예시 이미지" />

## 기술 스택

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS
- **Font**: Pretendard (프리텐다드)
- **AI**: Google Gemini Helium (기본값, `@google/genai` SDK)

## 시작하기

### 1. 의존성 설치

```bash
npm install
```

### 2. 환경 변수 설정

프로젝트 루트에서 예시 파일을 복사한 뒤 값을 입력하세요:

```bash
cp .env.example .env.local
```

- `GEMINI_API_KEY`: Google AI Studio에서 발급한 Gemini API 키
- `GEMINI_MODEL`: 사용할 모델(기본값: `gemini-helium`)
- `GEMINI_FALLBACK_MODEL`: 기본 모델이 혼잡(503)·한도 초과(429)이거나 8초 안에 답하지 않을 때 쓰는 예비 모델(기본값: `gemini-3.5-flash-lite`)
- `YOUTUBE_API_KEY`: 영상 카드에 유튜브 제목·길이를 넣고 내려간 영상을 걸러내는 데 쓰는 YouTube Data API v3 키(선택). 답변 하나에 1 unit을 씁니다(검색은 하지 않습니다). 없어도 영상 카드는 나오고, 제목 자리에 회차 제목이 들어갑니다.
- `ADSENSE_CLIENT`: AdSense publisher ID에서 `ca-pub-`를 제외한 값(광고를 사용할 때만)

Gemini API 키는 [Google AI Studio](https://aistudio.google.com/app/apikey)에서 무료로 발급받을 수 있습니다.

### 3. 개발 서버 실행

```bash
npm run dev
```

[http://localhost:3000](http://localhost:3000)에서 확인하세요.

### 4. 검증

GitHub Actions CI는 사용하지 않습니다. PR 전에 로컬에서 전체 검증을 실행하세요.

```bash
npm run check  # format:check + lint + test + build
```

커밋 메시지 규칙은 `.husky/commit-msg` 훅의 `commitlint`가 로컬에서 검증합니다.

## 주요 기능

- 질문에 맞는 편을 몇 개 추천하고 고른 이유를 함께 알려줍니다.
- 추천은 회차 목록(`src/data/episodes.json`, 563회차) 안에서만 고릅니다. 모델은 회차 번호만 내고, 제목·방영일·영상은 서버가 데이터에서 붙입니다. 목록에 없는 번호는 버립니다.
- 추천마다 그 회차의 유튜브 영상을 썸네일 카드로 보여 주고, 누르면 유튜브 영상 페이지로 이동합니다. 영상이 없는 회차는 유튜브 검색 링크가 붙습니다.
- 한 주소에서 보낼 수 있는 질문 수를 제한합니다(1분 8번, 하루 150번).
- 분위기와 멤버를 골라 바로 추천받을 수 있고, 첫 화면에는 많이 찾는 편이 썸네일로 깔려 있습니다.
- 직전 대화를 함께 보내므로 "그거 말고 다른 편"처럼 이어서 물을 수 있습니다.
- 대화 기록은 브라우저(localStorage)에만 저장됩니다.
- AI가 고른 추천이라 편 이름이나 내용이 틀릴 수 있습니다.

## 사용 예시

- "유재석이 나오는 웃긴 영상 추천해줘"
- "감동적인 무한도전 에피소드 알려줘"
- "무도 가요제 중에 제일 재밌는 거 추천해줘"
- "짧게 볼 수 있는 무도 클립 추천해줘"

## 프로젝트 구조

```
omumu-next-ts/
├── src/
│   ├── app/
│   │   ├── about/page.tsx       # 소개 페이지
│   │   ├── api/chat/route.ts    # 채팅 API (입력 검증 후 Gemini 호출)
│   │   ├── api/videos/route.ts  # 예전 답변의 영상 미리보기 찾기
│   │   ├── globals.css          # 색상·폰트
│   │   ├── layout.tsx           # 루트 레이아웃
│   │   └── page.tsx             # 메인 페이지
│   ├── components/
│   │   ├── Chatbot.tsx          # 검색 상태, 요청, 결과 목록, 기록 복원
│   │   ├── ChatWelcome.tsx      # 분위기·멤버 고르기
│   │   ├── ChatInput.tsx        # 입력창
│   │   ├── ChatMessage.tsx      # 답변 (영상 카드 또는 글)
│   │   ├── VideoCard.tsx        # 추천 영상 카드 (썸네일, 유튜브 링크)
│   │   ├── PopularVideos.tsx    # 많이 찾는 편 (영상은 회차 데이터에서)
│   │   └── Logo.tsx             # 로고 (SVG)
│   └── lib/
│       ├── gemini.ts            # 프롬프트, 모델 호출, 답변 형식
│       ├── episodes.ts          # 회차 목록, 줄거리 찾기 (서버 전용)
│       ├── youtube.ts           # 회차 영상의 제목·길이 받기
│       ├── rateLimit.ts         # 호출 횟수 제한
│       └── chatHistory.ts       # 대화 기록 저장 형식
└── .env.local                   # 환경 변수 (직접 만들어야 함)
```

## 커밋 메시지 컨벤션

커밋 제목은 Conventional Commits 형식을 따르고, `commit-msg` 훅의 `commitlint`가 검사합니다. 본문은 한국어로 씁니다.

- 형식: `<type>(<scope>): <subject>`
  - `type`: 아래 표 참조
  - `scope`(선택): 변경 대상(예: `chat`, `api`, `layout`)
  - `subject`: 간결한 변경 요약(명령형, 50자 이내 권장)

| Type     | 설명                                                      | 사용 시점                                    | 예시                                           |
| -------- | --------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| feat     | 새로운 기능 추가                                          | 사용자에게 보이는 기능을 새로 추가할 때      | `feat(chat): add ChatInput component`          |
| fix      | 버그 수정                                                 | 동작이 잘못되거나 오류를 수정할 때           | `fix(api): validate request body in /api/chat` |
| docs     | 문서 관련 변경                                            | README, 주석, 문서 업데이트만 있을 때        | `docs: update README with setup steps`         |
| style    | 코드 포맷팅·공백·세미콜론 등 스타일 변경 (로직 변경 없음) | 코드 동작에는 영향이 없고 스타일만 변경할 때 | `style: format code with prettier`             |
| refactor | 코드 리팩터링(동작 변경 없음)                             | 버그 수정/기능 추가 없이 구조 개선할 때      | `refactor(lib): extract gemini client`         |
| perf     | 성능 개선                                                 | 속도/메모리 등 성능이 향상될 때              | `perf(cache): improve response caching`        |
| test     | 테스트 추가/수정                                          | 단위/통합/e2e 테스트를 추가하거나 수정할 때  | `test(api): add unit tests for chat route`     |
| chore    | 빌드 업무/패키지 업데이트/잡무                            | 코드 변경(기능/버그/테스트)이 아닌 작업      | `chore(deps): upgrade eslint`                  |
| ci       | CI 설정 변경                                              | GitHub Actions 등 CI 설정을 변경할 때        | `ci(github): add commitlint check`             |

- 바디(선택): 필요 시 변경 이유와 구현 상세를 한두 문단으로 설명합니다. 문장은 현재형/명령형으로 작성합니다.

- 푸터(선택): `BREAKING CHANGE:` 또는 이슈 번호(`#123`)를 명시합니다.

예시:

```
feat(chat): add ChatInput component for user messages

- 채팅 입력 컴포넌트 추가
- Enter 키로 전송, 빈 메시지 방지 로직 포함

Refs: #42
```

```
fix(api): validate request body in /api/chat route

- 클라이언트에서 오는 빈 메시지/잘못된 형식 처리 추가
```

### Commitizen

형식을 외우기 번거로우면 `npm run commit`을 실행하세요. 질문에 답하면 메시지가 만들어집니다. 목록에 나오는 `build`, `revert`는 위 표에 없어 `commitlint`가 거부하므로 고르지 마세요.

## 컬러 팔레트

| 이름        | Hex       | 용도                       |
| ----------- | --------- | -------------------------- |
| Paper       | `#151515` | 페이지 배경                |
| Paper Light | `#222222` | 카드, 입력창               |
| Paper Dark  | `#333333` | 테두리, 로딩 뼈대          |
| Ink         | `#E8E8E3` | 글자                       |
| Ink Light   | `#A8A8A0` | 보조 글자                  |
| Ink Dark    | `#FFFFFF` | 강조 글자                  |
| Accent      | `#FFD400` | 내 말풍선, 버튼, 로고      |
| On Accent   | `#151515` | 노랑 위의 글자             |
| Line        | `#F5F5F0` | 스티커 테두리, 포커스 표시 |
