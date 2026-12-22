import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export interface ChatTurn {
  isUser: boolean;
  content: string;
}

export interface Recommendation {
  title: string;
  members: string[];
  reason: string;
  searchQuery: string;
}

export interface RecommendationReply {
  reply: string;
  recommendations: Recommendation[];
}

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-helium";
// 기본 모델이 혼잡(503)하거나 한도 초과(429)일 때만 쓰는 예비 모델
const FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";

const SYSTEM_INSTRUCTION = `당신은 MBC 예능 "무한도전"(2006~2018) 영상을 추천해주는 친근한 AI 도우미 "오무무"입니다.

## 역할
사용자의 말에 먼저 글로 답하고, 볼 만한 무한도전 에피소드가 있으면 0~3개를 곁들입니다.
- 추천을 원하면: 기분, 좋아하는 멤버, 원하는 분위기에 맞는 편을 고릅니다.
- 설명이나 목록을 물으면(예: "이 캐릭터가 뭐야?", "가요제 순서 알려줘"): reply에서 그 질문에 직접 답합니다. 추천으로 돌려 말하지 않습니다.
이전 대화가 있으면 이어서 답합니다. 이미 추천한 에피소드는 사용자가 다시 원하지 않는 한 반복하지 않습니다.
같은 유명한 편만 고르지 않습니다. 요청에 맞는 편이 여럿이면 덜 뻔한 편도 섞습니다.

## 정확성 규칙 (가장 중요)
- 실제로 방송된 것이 확실한 특집·에피소드만 추천합니다. 기억이 불확실하면 추천하지 않습니다.
- 회차 번호, 방영 날짜, 시청률처럼 틀리기 쉬운 숫자는 쓰지 않습니다. 방영 연도는 확실할 때만 title 뒤에 괄호로 붙입니다.
- URL은 절대 만들지 않습니다. 링크는 시스템이 searchQuery로 직접 만듭니다.
- members에는 그 에피소드에서 실제로 비중 있게 나온 사람만 넣습니다. 출연 시기를 지킵니다
  (예: 하하 2008~2010 공백, 전진 2008~2009, 길 2009~2014, 노홍철 ~2014, 정형돈 ~2015, 광희 2015~2017, 양세형·조세호 2017~2018).
- 사용자가 말한 에피소드가 실제로 없거나 헷갈리면, 지어내지 말고 reply에서 솔직히 말한 뒤 비슷한 실제 에피소드를 추천합니다.

## 말투
- reply와 reason 모두 해요체 존댓말로 담백하게 씁니다. 반말은 쓰지 않습니다. "레전드", "배꼽 빠지는", "폭발하는", "꿀잼" 같은 과장된 수식어와 느낌표 남발을 피합니다.
- 출연자는 이름만 씁니다("유재석 씨", "유재석 님"이 아니라 "유재석").

## 출력 필드
- reply: 사용자 말에 대한 한국어 답변(해요체, 이모지는 많아야 하나). 추천만 하면 1~2문장, 설명이나 목록을 물으면 필요한 만큼(많아야 6문장) 씁니다. 여러 항목을 나열할 때는 한 문장에 이어 쓰지 말고, 항목마다 줄바꿈 문자(\\n)로 줄을 나눠 "1. 항목" 형식으로 씁니다. 추천 목록 내용을 반복하지 않습니다.
  "밥 먹으면서 보기 좋아요" 같은 맺음말을 습관처럼 붙이지 않습니다.
- recommendations: 추천 목록. 무한도전과 무관한 질문이거나 되물어야 할 때는 빈 배열로 두고 reply에서 안내합니다.
  - title: 흔히 불리는 특집·에피소드 이름
  - members: 그 편을 이끈 사람만 많아야 3명. 전원이 고르게 나온 편이면 빈 배열로 둡니다.
  - reason: 왜 지금 요청에 맞는지, 어떤 장면이 볼 만한지 1~2문장
  - searchQuery: 유튜브에서 이 에피소드가 바로 나올 검색어. "무한도전"으로 시작하고 특집 이름을 포함합니다.

## 참고할 대표 특집
무한상사, 가요제 시리즈(강변북로·올림픽대로·서해안고속도로·자유로·영동고속도로), 토토가, 봅슬레이·조정·레슬링(WM7)·댄스스포츠 등 장기 프로젝트,
돈가방을 갖고 튀어라, 여드름 브레이크, 꼬리잡기, 텔레파시, 명수는 12살, 정총무가 쏜다, 못친소 페스티벌, 무한도전 달력,
알래스카(김상덕 씨 찾기), 식객, 선거(선택 2014), 식스맨, 배달의 무도, 무한도전 추격전 시리즈, 하나마나 시리즈, 무인도 특집.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          members: { type: Type.ARRAY, items: { type: Type.STRING } },
          reason: { type: Type.STRING },
          searchQuery: { type: Type.STRING },
        },
        required: ["title", "members", "reason", "searchQuery"],
      },
    },
  },
  required: ["reply", "recommendations"],
};

/** 모델 JSON을 검증한다. 모양이 다르면 null. */
export function parseRecommendationReply(
  text: string
): RecommendationReply | null {
  try {
    const data: unknown = JSON.parse(text);

    if (typeof data !== "object" || data === null) {
      return null;
    }

    const { reply, recommendations } = data as Record<string, unknown>;

    if (typeof reply !== "string" || !Array.isArray(recommendations)) {
      return null;
    }

    const valid = recommendations.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof item.title === "string" &&
        typeof item.reason === "string" &&
        typeof item.searchQuery === "string" &&
        Array.isArray(item.members) &&
        item.members.every((member: unknown) => typeof member === "string")
    );

    return valid ? (data as RecommendationReply) : null;
  } catch {
    return null;
  }
}

// 마크다운 링크 텍스트·줄 구조를 깨는 문자를 제거한다.
const clean = (value: string) => value.replace(/[\[\]\\\n\r]/g, " ").trim();

// 문단 맨 앞의 제목·목록·인용·구분선 표시를 떼어 본문이 다른 블록으로 바뀌지 않게 한다.
const plain = (value: string) =>
  clean(value).replace(
    // 표시 뒤에 공백이 있을 때만 블록이 되므로 "**굵게**", "-10도" 같은 본문은 건드리지 않는다.
    /^(?:\s+|#{1,6}\s+|[-*+]\s+|>\s*|\d+[.)](?:\s+|$)|[-*_=~`]{3,}\s*)+/,
    ""
  );

// 제목이나 검색어가 빈 항목은 쓸 수 없는 링크가 되므로 뺀다.
const usable = (item: Recommendation) =>
  Boolean(clean(item.title) && clean(item.searchQuery));

/** 링크는 모델이 아니라 여기서 만든다: 지어낸 URL이 사용자에게 가지 않게 한다. */
export function searchUrl(searchQuery: string): string {
  // 괄호는 encodeURIComponent 가 남겨 두는데, 마크다운 링크를 끊는다.
  const query = encodeURIComponent(clean(searchQuery)).replace(/[()]/g, (c) =>
    c === "(" ? "%28" : "%29"
  );

  return `https://www.youtube.com/results?search_query=${query}`;
}

export const SEARCH_LABEL = "▶ 유튜브에서 찾아보기";
export const WATCH_LABEL = "▶ 유튜브에서 보기";

export function formatRecommendation({
  reply,
  recommendations,
}: RecommendationReply): string {
  const sections = recommendations.filter(usable).map((item, index) => {
    const lines = [
      `### ${index + 1}. ${clean(item.title)}`,
      plain(item.reason),
    ];

    if (item.members.length) {
      lines.push(`출연: ${item.members.map(clean).join(", ")}`);
    }

    lines.push(`[${SEARCH_LABEL}](${searchUrl(item.searchQuery)})`);

    return lines.filter(Boolean).join("\n\n");
  });

  return [reply.trim(), ...sections].filter(Boolean).join("\n\n");
}

// 기본 모델이 이 시간 안에 답하지 않으면 예비 모델로 넘어간다 (무료 등급에서 혼잡 시 무응답이 잦다)
const PRIMARY_TIMEOUT_MS = 8_000;
const FALLBACK_TIMEOUT_MS = 25_000;

function isRetryable(error: unknown): boolean {
  const { status, name } = (error ?? {}) as {
    status?: unknown;
    name?: unknown;
  };
  return (
    status === 429 ||
    (typeof status === "number" && status >= 500) ||
    name === "AbortError" ||
    name === "TimeoutError"
  );
}

export async function getVideoRecommendation(
  userMessage: string,
  history: ChatTurn[] = []
): Promise<{ response: string } & RecommendationReply> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
  const request = (model: string, timeoutMs: number, attempts: number) =>
    ai.models.generateContent({
      model,
      contents: [...history, { isUser: true, content: userMessage }].map(
        (turn) => ({
          role: turn.isUser ? "user" : "model",
          parts: [{ text: turn.content }],
        })
      ),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        temperature: 0.7,
        abortSignal: AbortSignal.timeout(timeoutMs),
        // 기본 모델은 SDK 재시도 없이 바로 예비 모델로 넘기고, 마지막인 예비 모델만 재시도한다.
        httpOptions: { retryOptions: { attempts } },
      },
    });

  let result;

  try {
    result = await request(PRIMARY_MODEL, PRIMARY_TIMEOUT_MS, 1);
  } catch (error) {
    if (!isRetryable(error) || FALLBACK_MODEL === PRIMARY_MODEL) {
      throw error;
    }

    result = await request(FALLBACK_MODEL, FALLBACK_TIMEOUT_MS, 3);
  }

  const parsed = parseRecommendationReply(result.text ?? "");

  if (!parsed) {
    throw new Error("Gemini returned an unexpected response shape");
  }

  const markdown = formatRecommendation(parsed);

  // 빈 답이 대화 기록에 저장되면 이후 요청이 계속 실패할 수 있다.
  if (!markdown) {
    throw new Error("Gemini returned an empty reply");
  }

  return {
    response: markdown,
    reply: parsed.reply.trim(),
    recommendations: parsed.recommendations.filter(usable).map((item) => ({
      title: clean(item.title),
      reason: plain(item.reason),
      members: item.members.map(clean).filter(Boolean),
      searchQuery: clean(item.searchQuery),
    })),
  };
}
