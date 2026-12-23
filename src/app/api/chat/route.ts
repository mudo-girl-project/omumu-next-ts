import { NextRequest, NextResponse } from "next/server";
import {
  getVideoRecommendation,
  searchUrl,
  SEARCH_LABEL,
  WATCH_LABEL,
  type ChatTurn,
} from "@/lib/gemini";
import { findVideos } from "@/lib/youtube";
import { allowChat } from "@/lib/rateLimit";
import type { RecommendationCard } from "@/lib/chatHistory";

const MAX_HISTORY_TURNS = 10;
const MAX_HISTORY_CHARS = 2000;

/** 이전 대화를 검증한다. 없으면 빈 배열, 모양이 틀리면 null. */
function parseHistory(value: unknown): ChatTurn[] | null {
  if (value === undefined) {
    return [];
  }

  if (
    !Array.isArray(value) ||
    !value.every(
      (turn) =>
        typeof turn === "object" &&
        turn !== null &&
        typeof turn.isUser === "boolean" &&
        typeof turn.content === "string"
    )
  ) {
    return null;
  }

  const turns = value
    .map((turn) => ({
      isUser: turn.isUser as boolean,
      content: (turn.content as string).slice(0, MAX_HISTORY_CHARS),
    }))
    // 빈 턴은 Gemini 가 거부할 수 있어 버린다.
    .filter((turn) => turn.content.trim())
    // 답을 받지 못한 질문 뒤에 새 질문이 오면 같은 역할이 이어진다. 마지막 것만 남긴다.
    // 맨 끝 사용자 턴도 뺀다: 바로 뒤에 이번 메시지가 붙는다.
    .filter(
      (turn, index, all) => turn.isUser !== (all[index + 1]?.isUser ?? true)
    )
    .slice(-MAX_HISTORY_TURNS);
  // Gemini 대화는 사용자 차례로 시작해야 한다.
  const firstUser = turns.findIndex((turn) => turn.isUser);

  return firstUser === -1 ? [] : turns.slice(firstUser);
}

export async function POST(request: NextRequest) {
  // 모델 호출은 요금과 한도를 쓴다. 본문을 읽기 전에 막는다.
  if (!allowChat(request.headers)) {
    return NextResponse.json(
      { error: "질문이 너무 잦아요. 잠시 뒤에 다시 물어봐 주세요." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "메시지를 입력해주세요." },
      { status: 400 }
    );
  }

  const message =
    typeof body === "object" && body !== null && "message" in body
      ? (body as { message?: unknown }).message
      : undefined;

  if (typeof message !== "string") {
    return NextResponse.json(
      { error: "메시지를 입력해주세요." },
      { status: 400 }
    );
  }

  const normalizedMessage = message.trim();

  if (!normalizedMessage || normalizedMessage.length > 500) {
    return NextResponse.json(
      { error: "메시지를 입력해주세요." },
      { status: 400 }
    );
  }

  const history = parseHistory((body as { history?: unknown }).history);

  if (!history) {
    return NextResponse.json(
      { error: "대화 기록을 읽지 못했어요." },
      { status: 400 }
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "지금은 추천을 할 수 없어요." },
      { status: 503 }
    );
  }

  const startedAt = Date.now();

  try {
    const { response, reply, recommendations, model } =
      await getVideoRecommendation(normalizedMessage, history);
    const videos = await findVideos(
      recommendations.map((item) => item.episode?.videoIds ?? [])
    );
    const cards: RecommendationCard[] = recommendations.map((item, index) => {
      const video = videos[index];

      return {
        title: item.title,
        reason: item.reason,
        members: item.members,
        searchUrl: searchUrl(item.searchQuery),
        // 유튜브에서 제목을 받지 못했으면 회차 제목을 쓴다.
        video: video && { ...video, title: video.title || item.title },
      };
    });

    // 사용 기록: 질문 내용은 남기지 않고 수치만 남긴다.
    console.info(
      JSON.stringify({
        event: "chat",
        // 예비 모델로 넘어간 비율을 볼 수 있게 답한 모델을 남긴다.
        model,
        recommendations: cards.length,
        videos: cards.filter((card) => card.video).length,
        ms: Date.now() - startedAt,
      })
    );

    // 영상을 찾은 추천은 글의 검색 링크도 그 영상으로 바꾼다: 아래 미리보기와 같은 곳을 가리킨다.
    const linked = cards.reduce(
      (text, card) =>
        card.video
          ? text.replace(
              `[${SEARCH_LABEL}](${card.searchUrl})`,
              `[${WATCH_LABEL}](https://www.youtube.com/watch?v=${card.video.id})`
            )
          : text,
      response
    );

    return NextResponse.json({
      response: linked,
      reply,
      recommendations: cards,
    });
  } catch (error) {
    console.error("API 오류:", error);
    return NextResponse.json(
      { error: "추천을 가져오지 못했어요. 잠시 후 다시 시도해주세요." },
      { status: 502 }
    );
  }
}
