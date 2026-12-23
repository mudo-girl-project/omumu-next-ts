import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  ALIASES,
  CATALOG,
  findRelated,
  getEpisode,
  type Episode,
} from "./episodes";

export interface ChatTurn {
  isUser: boolean;
  content: string;
}

export interface Recommendation {
  title: string;
  members: string[];
  reason: string;
  searchQuery: string;
  /** 회차 목록에서 고른 추천에만 있다. 영상과 방영일은 여기서 나온다. */
  episode?: Pick<Episode, "no" | "airDate" | "videoIds">;
}

/** 모델이 내는 추천: 제목 대신 회차 번호를 고른다. */
interface EpisodePick {
  episode: number;
  members: string[];
  reason: string;
}

export interface ModelReply {
  reply: string;
  recommendations: EpisodePick[];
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
사용자의 말에 먼저 글로 답하고, 볼 만한 무한도전 회차가 있으면 0~3개를 곁들입니다.
- 추천을 원하면: 기분, 좋아하는 멤버, 원하는 분위기에 맞는 회차를 서로 다른 특집으로 2~3개 고릅니다.
- 특정 편 하나를 찾는 질문이면(예: "박명수가 계산하던 편 뭐였지"): 그 회차만 고릅니다.
- 설명이나 목록을 물으면(예: "이 캐릭터가 뭐야?", "가요제 순서 알려줘"): reply에서 그 질문에 직접 답합니다. 추천으로 돌려 말하지 않습니다.
이전 대화가 있으면 이어서 답합니다. 이미 추천한 회차는 사용자가 다시 원하지 않는 한 반복하지 않습니다.
같은 유명한 편만 고르지 않습니다. 요청에 맞는 회차가 여럿이면 덜 뻔한 회차도 섞습니다.

## 정확성 규칙 (가장 중요)
- 추천은 맨 아래 "회차 목록"에 있는 회차만 합니다. 목록의 번호를 그대로 씁니다. 목록에 없는 편은 추천하지 않습니다.
- 목록의 제목은 방송 당시 이름이라 흔히 부르는 이름과 다를 수 있습니다(예: 토토가 = "토요일 토요일은 가수다"). 별칭으로 물으면 목록에서 그 특집을 찾아 고릅니다.
- "영상없음"이 붙은 회차는 볼 영상이 없습니다. 사용자가 그 편을 콕 집어 물었을 때만 추천합니다.
- 같은 특집의 "(1)", "(2)"를 한 답에 함께 넣지 않습니다. 특집마다 한 회만, 보통 첫 회를 고릅니다.
- reply에서 회차 번호나 방영 연도를 말할 때는 목록에 있는 값만 씁니다. 시청률처럼 목록에 없는 숫자는 쓰지 않습니다.
- "관련 회차 줄거리"가 주어지면 그 내용을 근거로 삼습니다. 줄거리에 없는 장면을 지어내지 않습니다.
- URL은 절대 만들지 않습니다. 링크는 시스템이 붙입니다.
- members에는 그 회차에서 실제로 비중 있게 나온 사람만 넣습니다. 출연 시기를 지킵니다
  (예: 하하 2008~2010 공백, 전진 2008~2009, 길 2009~2014, 노홍철 ~2014, 정형돈 ~2015, 광희 2015~2017, 양세형·조세호 2017~2018).
- 사용자가 말한 편이 목록에 없거나 헷갈리면, 지어내지 말고 reply에서 솔직히 말한 뒤 목록에서 비슷한 회차를 추천합니다.

## 말투
- reply와 reason 모두 해요체 존댓말로 담백하게 씁니다("~해요", "~예요"). "~합니다", "~입니다"로 끝내지 않고 반말도 쓰지 않습니다. "레전드", "배꼽 빠지는", "폭발하는", "꿀잼" 같은 과장된 수식어와 느낌표 남발을 피합니다.
- 출연자는 이름만 씁니다("유재석 씨", "유재석 님"이 아니라 "유재석").

## 출력 필드
- reply: 사용자 말에 대한 한국어 답변(해요체, 이모지는 많아야 하나). 추천만 하면 1~2문장, 설명이나 목록을 물으면 필요한 만큼(많아야 6문장) 씁니다. 여러 항목을 나열할 때는 한 문장에 이어 쓰지 말고, 항목마다 줄바꿈 문자(\\n)로 줄을 나눠 "1. 항목" 형식으로 씁니다. 추천 목록 내용을 반복하지 않습니다.
  "밥 먹으면서 보기 좋아요" 같은 맺음말을 습관처럼 붙이지 않습니다.
- recommendations: 추천 목록. 무한도전과 무관한 질문이거나 되물어야 할 때는 빈 배열로 두고 reply에서 안내합니다.
  - episode: 회차 목록의 번호(정수)
  - members: 그 회차를 이끈 사람만 많아야 3명. 전원이 고르게 나온 회차면 빈 배열로 둡니다.
  - reason: 왜 지금 요청에 맞는지, 어떤 장면이 볼 만한지 1~2문장. 제목과 회차 번호는 시스템이 붙이므로 다시 쓰지 않습니다.`;

/** 지침 뒤에 회차 목록과, 질문에 걸린 회차의 줄거리를 붙인다. 앞부분이 늘 같아 모델 쪽 캐시가 걸린다. */
export function buildInstruction(
  userMessage: string,
  history: ChatTurn[] = [],
  seen: number[] = []
): string {
  const related = findRelated(userMessage);
  // 지난 답변에 서버가 적어 둔 "154회 · 2009.05.16 방송" 줄에서 이미 추천한 회차를 꺼낸다.
  const shown = [
    ...new Set(
      history
        .filter((turn) => !turn.isUser)
        .flatMap((turn) =>
          [...turn.content.matchAll(/^(\d+)회 · [\d.]+ 방송$/gm)].map(
            ([, no]) => no
          )
        )
    ),
  ];
  const alias = (no: number) =>
    ALIASES.filter(([, target]) => target === no).map(
      ([name]) => `|흔히 "${name}"라고 부름`
    );

  return [
    SYSTEM_INSTRUCTION,
    `## 회차 목록 (번호|제목|방영 연도)\n${CATALOG}`,
    related.length &&
      `## 관련 회차 줄거리 (번호|방영일|줄거리)\n${related
        .map(
          (item) =>
            `${item.no}|${item.airDate}|${item.synopsis}${alias(item.no).join("")}`
        )
        .join("\n")}`,
    shown.length &&
      `## 이 대화에서 이미 추천한 회차\n${shown.join(", ")}\n사용자가 다시 원하지 않는 한 이 회차는 고르지 않습니다.`,
    seen.length &&
      `## 사용자가 이미 봤다고 표시한 회차\n${seen.join(", ")}\n사용자가 그 편을 콕 집어 묻지 않는 한 이 회차는 고르지 않습니다.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          episode: { type: Type.INTEGER },
          members: { type: Type.ARRAY, items: { type: Type.STRING } },
          reason: { type: Type.STRING },
        },
        required: ["episode", "members", "reason"],
      },
    },
  },
  required: ["reply", "recommendations"],
};

/** 모델 JSON을 검증한다. 모양이 다르면 null. */
export function parseRecommendationReply(text: string): ModelReply | null {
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
        typeof item.episode === "number" &&
        typeof item.reason === "string" &&
        Array.isArray(item.members) &&
        item.members.every((member: unknown) => typeof member === "string")
    );

    return valid ? (data as ModelReply) : null;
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

/**
 * 모델이 고른 번호를 실제 회차로 바꾼다. 목록에 없는 번호와 같은 회차의 반복은 버린다:
 * 지어낸 편이 사용자에게 가지 않는다.
 * 같은 특집의 다른 회("(1)"과 "(2)")도 처음 것만 남긴다: 검색 링크가 같아져, 영상 링크로 바꿀 때 서로 뒤바뀐다.
 */
export function resolveRecommendations(picks: EpisodePick[]): Recommendation[] {
  const seen = new Set<string>();

  return picks.flatMap((pick) => {
    const episode = getEpisode(pick.episode);
    // 영상이 없는 회차에 붙는 검색 링크용: 첫 특집 이름에서 "(1)" 같은 편 번호를 뗀다.
    const searchQuery =
      episode &&
      `무한도전 ${episode.title.split("/")[0].replace(/\(\d+\)/g, "")}`.trim();

    if (!episode || !searchQuery || seen.has(searchQuery)) return [];
    seen.add(searchQuery);

    return [
      {
        title: episode.title,
        members: pick.members,
        reason: pick.reason,
        searchQuery,
        episode,
      },
    ];
  });
}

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
      // 회차 번호와 방영일은 모델이 아니라 데이터에서 온다.
      item.episode &&
        `${item.episode.no}회 · ${item.episode.airDate.replaceAll("-", ".")} 방송`,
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

// 기본 모델의 첫 조각이 이 시간 안에 오지 않으면 끊는다 (무료 등급에서 혼잡 시 무응답이 잦다).
const PRIMARY_TIMEOUT_MS = 8_000;
// 기본 모델이 이만큼 조용하면 예비 모델을 함께 보낸다. 실측에서 기본 모델은 빠르면 3초대, 혼잡하면 8초를 넘겼다.
const HEDGE_MS = 4_000;
const FALLBACK_TIMEOUT_MS = 25_000;
// 답 전체를 받는 데 쓰는 시간의 상한
const TOTAL_TIMEOUT_MS = 40_000;

/**
 * 아직 다 오지 않은 모델 JSON 에서 reply 글만 꺼낸다. 답이 오는 대로 화면에 보여 주는 데 쓴다.
 * reply 가 아직 시작되지 않았으면 빈 글.
 */
export function partialReply(json: string): string {
  const start = /"reply"\s*:\s*"/.exec(json);

  if (!start) return "";

  let raw = "";

  for (let i = start.index + start[0].length; i < json.length; i++) {
    const char = json[i];

    if (char === '"') break;

    if (char !== "\\") {
      raw += char;
      continue;
    }

    // 이스케이프가 조각 경계에서 잘렸으면 거기까지만 쓴다.
    const length = json[i + 1] === "u" ? 6 : 2;

    if (i + length > json.length) break;
    raw += json.slice(i, i + length);
    i += length - 1;
  }

  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return "";
  }
}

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
  history: ChatTurn[] = [],
  {
    seen,
    onReply,
    signal,
  }: {
    /** 사용자가 떠나면 모델 호출도 끊는다. */
    signal?: AbortSignal;
    /** 사용자가 봤다고 표시한 회차 */
    seen?: number[];
    /** 답 글(reply)이 길어질 때마다 그때까지의 글 전체로 불린다. */
    onReply?: (reply: string) => void;
  } = {}
): Promise<{ response: string; model?: string } & RecommendationReply> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
  const systemInstruction = buildInstruction(userMessage, history, seen);
  const controllers: AbortController[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];

  /** 모델에 요청을 보내고 첫 조각을 받는다. 첫 조각이 firstChunkMs 안에 오지 않으면 끊는다. */
  const open = async (
    model: string,
    firstChunkMs: number,
    attempts: number
  ) => {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, firstChunkMs);

    controllers.push(controller);
    timers.push(timer);

    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: [...history, { isUser: true, content: userMessage }].map(
          (turn) => ({
            role: turn.isUser ? "user" : "model",
            parts: [{ text: turn.content }],
          })
        ),
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          temperature: 0.7,
          abortSignal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(TOTAL_TIMEOUT_MS),
            ...(signal ? [signal] : []),
          ]),
          // 기본 모델은 SDK 재시도 없이 바로 예비 모델로 넘기고, 마지막인 예비 모델만 재시도한다.
          httpOptions: { retryOptions: { attempts } },
        },
      });
      const first = await stream.next();

      return {
        model,
        controller,
        stream,
        text: first.done ? "" : (first.value.text ?? ""),
      };
    } catch (error) {
      // 우리가 끊은 요청은 SDK 가 어떤 오류로 알리든 시간 초과로 다룬다.
      throw timedOut
        ? Object.assign(new Error(`${model} first chunk timeout`), {
            name: "TimeoutError",
          })
        : error;
    } finally {
      clearTimeout(timer);
    }
  };

  let hedge: ReturnType<typeof setTimeout> | undefined;
  // 기본 모델이 실패하면 바로, 느리면 HEDGE_MS 뒤에 예비 모델도 함께 보내 먼저 답하기 시작한 쪽을 쓴다.
  const race = new Promise<Awaited<ReturnType<typeof open>>>(
    (resolve, reject) => {
      let running = 1;
      let decided = false;
      const win = (opened: Awaited<ReturnType<typeof open>>) => {
        decided = true;
        resolve(opened);
      };
      let fallbackStarted = FALLBACK_MODEL === PRIMARY_MODEL;

      const startFallback = () => {
        // 사용자가 떠났으면 예비 모델을 새로 부르지 않는다.
        if (fallbackStarted || signal?.aborted) return;
        fallbackStarted = true;
        running += 1;
        open(FALLBACK_MODEL, FALLBACK_TIMEOUT_MS, 3).then(win, (error) => {
          running -= 1;
          if (running === 0) reject(error);
        });
      };

      hedge = setTimeout(startFallback, HEDGE_MS);

      open(PRIMARY_MODEL, PRIMARY_TIMEOUT_MS, 1).then(win, (error) => {
        // 예비 모델이 이겨서 끊긴 것은 실패가 아니다.
        if (decided) return;
        running -= 1;

        // 키 오류처럼 다시 해도 안 될 실패는 예비 모델을 기다리지 않는다.
        if (!isRetryable(error)) {
          reject(error);
          return;
        }

        // 예비 모델로 넘어간 이유(상태 코드나 시간 초과)를 남긴다. 오류 본문은 남기지 않는다.
        const { status, name } = error as { status?: unknown; name?: unknown };
        console.warn("Gemini 기본 모델 실패:", status ?? name);
        clearTimeout(hedge);
        startFallback();
        if (running === 0) reject(error);
      });
    }
  ).finally(() => {
    // 결과가 정해졌으면 예비 모델을 새로 보내지 않는다.
    clearTimeout(hedge);
    timers.forEach(clearTimeout);
  });

  // 먼저 답하기 시작한 쪽만 남기고, 이미 보낸 다른 쪽은 끊는다. 모두 실패했으면 전부 끊는다.
  const winner = await race.catch((error) => {
    controllers.forEach((controller) => controller.abort());
    throw error;
  });

  controllers
    .filter((controller) => controller !== winner.controller)
    .forEach((controller) => controller.abort());

  let sent = "";
  /** 남은 조각을 받아 JSON 전문을 돌려준다. 받는 동안 답 글이 길어지면 알린다. */
  const consume = async ({ text, stream }: typeof winner) => {
    const emit = () => {
      const reply = partialReply(text);

      if (onReply && reply.length > sent.length) {
        sent = reply;
        onReply(reply);
      }
    };

    emit();

    for await (const chunk of stream) {
      text += chunk.text ?? "";
      emit();
    }

    return text;
  };

  let { model } = winner;
  let text: string;

  try {
    text = await consume(winner);
  } catch (error) {
    // 서버가 바쁘다고 끊은 경우(429·5xx)만 다시 받는다. 시간 초과까지 다시 받으면 대기가 두 배가 된다.
    if (
      typeof (error as { status?: unknown })?.status !== "number" ||
      !isRetryable(error)
    ) {
      throw error;
    }

    // 답이 오던 도중에 끊겼다(혼잡 시 503). 예비 모델로 처음부터 한 번 더 받는다.
    const { status, name } = error as { status?: unknown; name?: unknown };
    console.warn("Gemini 답 도중 실패:", status ?? name);
    // 화면에 보이던 글은 버려진다: 새 답이 올 때까지 다시 기다리는 표시로 돌린다.
    sent = "";
    onReply?.("");
    model = FALLBACK_MODEL;
    text = await consume(await open(FALLBACK_MODEL, FALLBACK_TIMEOUT_MS, 3));
  }

  const picked = parseRecommendationReply(text);

  if (!picked) {
    throw new Error("Gemini returned an unexpected response shape");
  }

  const parsed = {
    reply: picked.reply,
    recommendations: resolveRecommendations(picked.recommendations),
  };
  const markdown = formatRecommendation(parsed);

  // 빈 답이 대화 기록에 저장되면 이후 요청이 계속 실패할 수 있다.
  if (!markdown) {
    throw new Error("Gemini returned an empty reply");
  }

  return {
    response: markdown,
    model,
    reply: parsed.reply.trim(),
    recommendations: parsed.recommendations.filter(usable).map((item) => ({
      title: clean(item.title),
      reason: plain(item.reason),
      members: item.members.map(clean).filter(Boolean),
      searchQuery: clean(item.searchQuery),
      episode: item.episode,
    })),
  };
}
