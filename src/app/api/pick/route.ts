import { NextRequest, NextResponse } from "next/server";
import { toAnswer } from "@/lib/answer";
import { parseSeen, pickRandom } from "@/lib/episodes";
import { formatRecommendation, resolveRecommendations } from "@/lib/gemini";
import { allowVideos } from "@/lib/rateLimit";
import { isOwnJsonRequest } from "@/lib/requestGuard";

/**
 * "아무거나": 모델을 부르지 않고 영상이 있는 회차 하나를 바로 뽑는다.
 * 답의 모양은 /api/chat 과 같고, 추천 이유 자리에는 회차 줄거리가 들어간다.
 */
export async function POST(request: NextRequest) {
  if (!isOwnJsonRequest(request)) {
    return NextResponse.json(
      { error: "허용되지 않은 요청이에요." },
      { status: 403 }
    );
  }

  if (!allowVideos(request.headers)) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요. 잠시 뒤에 다시 눌러 주세요." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const seen = parseSeen(
    typeof body === "object" && body !== null && "seen" in body
      ? (body as { seen?: unknown }).seen
      : undefined
  );
  const episode = pickRandom(new Set(seen));
  const reply = "이 편은 어때요?";
  const recommendations = resolveRecommendations([
    { episode: episode.no, members: [], reason: episode.synopsis },
  ]);

  console.info(JSON.stringify({ event: "pick", episode: episode.no }));

  return NextResponse.json(
    await toAnswer({
      response: formatRecommendation({ reply, recommendations }),
      reply,
      recommendations,
    })
  );
}
