import { NextRequest, NextResponse } from "next/server";
import { getVideoRecommendation, type ChatTurn } from "@/lib/gemini";
import { toAnswer } from "@/lib/answer";
import { parseSeen } from "@/lib/episodes";
import { allowChat } from "@/lib/rateLimit";
import { isOwnJsonRequest } from "@/lib/requestGuard";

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
  // 다른 사이트의 페이지가 방문자 이름으로 모델을 부르지 못하게 한다.
  if (!isOwnJsonRequest(request)) {
    return NextResponse.json(
      { error: "허용되지 않은 요청이에요." },
      { status: 403 }
    );
  }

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

  const seen = parseSeen((body as { seen?: unknown }).seen);
  const startedAt = Date.now();
  const encoder = new TextEncoder();

  // 답 글이 오는 대로 한 줄에 JSON 하나씩 보낸다: {"reply"} 여러 번, 끝에 {"done"} 또는 {"error"}.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: unknown) => {
        // 사용자가 떠난 뒤에는 보낼 곳이 없다.
        if (request.signal.aborted) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };

      try {
        const { response, reply, recommendations, model } =
          await getVideoRecommendation(normalizedMessage, history, {
            seen,
            signal: request.signal,
            onReply: (text) => send({ reply: text }),
          });
        const answer = await toAnswer({ response, reply, recommendations });

        // 사용 기록: 질문 내용은 남기지 않고 수치만 남긴다.
        console.info(
          JSON.stringify({
            event: "chat",
            // 예비 모델로 넘어간 비율을 볼 수 있게 답한 모델을 남긴다.
            model,
            recommendations: answer.recommendations.length,
            videos: answer.recommendations.filter((card) => card.video).length,
            ms: Date.now() - startedAt,
          })
        );
        send({ done: answer });
      } catch (error) {
        if (request.signal.aborted) return;
        console.error("API 오류:", error);
        // 이미 200 으로 보내기 시작했으므로 실패는 줄로 알린다.
        send({
          error: "추천을 가져오지 못했어요. 잠시 후 다시 시도해주세요.",
        });
      } finally {
        try {
          controller.close();
        } catch {
          // 사용자가 먼저 끊었으면 이미 닫혀 있다.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      // 프록시가 모아서 한꺼번에 보내지 않게 한다.
      "X-Accel-Buffering": "no",
    },
  });
}
