import { NextRequest, NextResponse } from "next/server";
import { getVideoRecommendation, type ChatTurn } from "@/lib/gemini";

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
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "메시지가 필요합니다." },
      { status: 400 }
    );
  }

  const message =
    typeof body === "object" && body !== null && "message" in body
      ? (body as { message?: unknown }).message
      : undefined;

  if (typeof message !== "string") {
    return NextResponse.json(
      { error: "메시지가 필요합니다." },
      { status: 400 }
    );
  }

  const normalizedMessage = message.trim();

  if (!normalizedMessage || normalizedMessage.length > 500) {
    return NextResponse.json(
      { error: "메시지가 필요합니다." },
      { status: 400 }
    );
  }

  const history = parseHistory((body as { history?: unknown }).history);

  if (!history) {
    return NextResponse.json(
      { error: "대화 기록 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "서비스 설정 오류입니다." },
      { status: 503 }
    );
  }

  try {
    const recommendation = await getVideoRecommendation(
      normalizedMessage,
      history
    );

    return NextResponse.json({ response: recommendation });
  } catch (error) {
    console.error("API 오류:", error);
    return NextResponse.json(
      { error: "영상 추천을 가져오지 못했습니다. 잠시 후 다시 시도해주세요." },
      { status: 502 }
    );
  }
}
