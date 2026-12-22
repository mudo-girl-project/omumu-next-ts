export const CHAT_HISTORY_KEY = "omumu-chat-history";
const MAX_CHAT_HISTORY = 100;

export interface Video {
  id: string;
  title: string;
  channel: string;
  duration: string;
}

export interface RecommendationCard {
  title: string;
  reason: string;
  members: string[];
  searchUrl: string;
  video: Video | null;
}

export interface ChatHistoryMessage {
  id: string;
  /** 마크다운 전문. 복사, 서버로 보내는 대화 맥락, 카드가 없는 예전 답변 표시에 쓴다. */
  content: string;
  isUser: boolean;
  createdAt: number;
  /** 카드로 그릴 때의 한마디 답과 추천 목록 */
  reply?: string;
  recommendations?: RecommendationCard[];
}

const isString = (value: unknown): value is string => typeof value === "string";

/** 서버 응답과 저장된 기록 양쪽에서 쓴다. 모양이 틀리면 null (카드 없이 글로 보여 준다). */
export function parseRecommendationCards(
  value: unknown
): RecommendationCard[] | null {
  if (!Array.isArray(value)) return null;

  const valid = value.every(
    (card) =>
      typeof card === "object" &&
      card !== null &&
      isString(card.title) &&
      isString(card.reason) &&
      isString(card.searchUrl) &&
      // 저장된 기록은 사용자가 고칠 수 있다: 링크는 유튜브 검색 주소만 받는다.
      card.searchUrl.startsWith("https://www.youtube.com/results?") &&
      Array.isArray(card.members) &&
      card.members.every(isString) &&
      (card.video === null ||
        (typeof card.video === "object" &&
          // 영상 ID 는 iframe 주소에 들어가므로 형식을 확인한다.
          isString(card.video.id) &&
          /^[\w-]{11}$/.test(card.video.id) &&
          isString(card.video.title) &&
          isString(card.video.channel) &&
          isString(card.video.duration)))
  );

  return valid ? (value as RecommendationCard[]) : null;
}

/** 영상 정보 없이 저장된 예전 답변에서 유튜브 검색 링크를 꺼낸다 (많아야 3개). */
export function extractSearchLinks(
  markdown: string
): { title: string; searchUrl: string; query: string }[] {
  const links = markdown.matchAll(
    /\[([^\]]*)\]\((https:\/\/www\.youtube\.com\/results\?search_query=([^)\s&]+))\)/g
  );

  return [...links]
    .flatMap(([, title, searchUrl, encoded]) => {
      try {
        // 검색 주소는 공백을 + 로 적기도 한다.
        const query = decodeURIComponent(encoded.replace(/\+/g, " ")).trim();

        return query ? [{ title, searchUrl, query: query.slice(0, 100) }] : [];
      } catch {
        return [];
      }
    })
    .slice(0, 3);
}

export function limitChatHistory(
  messages: ChatHistoryMessage[]
): ChatHistoryMessage[] {
  return messages
    .filter((message) => message.id !== "welcome")
    .slice(-MAX_CHAT_HISTORY);
}

export function parseChatHistory(
  value: string | null
): ChatHistoryMessage[] | null {
  if (!value) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (
      !Array.isArray(parsed) ||
      !parsed.every(
        (message) =>
          typeof message === "object" &&
          message !== null &&
          typeof message.id === "string" &&
          typeof message.content === "string" &&
          typeof message.isUser === "boolean" &&
          typeof message.createdAt === "number" &&
          Number.isFinite(message.createdAt) &&
          Math.abs(message.createdAt) <= 8.64e15
      )
    ) {
      return null;
    }

    return limitChatHistory(
      (parsed as ChatHistoryMessage[]).map((message) => {
        const recommendations = parseRecommendationCards(
          message.recommendations
        );

        return {
          id: message.id,
          content: message.content,
          isUser: message.isUser,
          createdAt: message.createdAt,
          // 예전 답변에 나중에 붙인 미리보기는 reply 없이 저장된다.
          ...(isString(message.reply) && { reply: message.reply }),
          ...(recommendations && { recommendations }),
        };
      })
    );
  } catch {
    return null;
  }
}

export function serializeChatHistory(messages: ChatHistoryMessage[]): string {
  return JSON.stringify(limitChatHistory(messages));
}
