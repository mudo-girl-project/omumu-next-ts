import { NextRequest, NextResponse } from "next/server";
import { findVideos } from "@/lib/youtube";
import { findByQuery } from "@/lib/episodes";
import { allowVideos } from "@/lib/rateLimit";

// 답변 하나에 추천은 많아야 3개다.
const MAX_QUERIES = 3;
const MAX_QUERY_CHARS = 100;

/**
 * 예전 답변의 검색어에 해당하는 회차를 찾아 그 영상을 돌려준다. 화면에 보인 답변만 클라이언트가 요청한다.
 * 유튜브 검색은 하지 않는다: 회차 목록에 없는 검색어는 영상 없이 null 이다.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");

  // 다른 사이트의 페이지가 대신 부르지 못하게 한다.
  if (
    (origin &&
      (!URL.canParse(origin) ||
        new URL(origin).host !== request.headers.get("host"))) ||
    !request.headers.get("content-type")?.includes("application/json")
  ) {
    return NextResponse.json(
      { error: "허용되지 않은 요청이에요." },
      { status: 403 }
    );
  }

  if (!allowVideos(request.headers)) {
    return NextResponse.json(
      { error: "요청이 너무 잦아요." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const queries =
    typeof body === "object" && body !== null && "queries" in body
      ? (body as { queries?: unknown }).queries
      : undefined;

  if (
    !Array.isArray(queries) ||
    queries.length === 0 ||
    queries.length > MAX_QUERIES ||
    !queries.every(
      (query) =>
        typeof query === "string" &&
        query.trim() &&
        query.length <= MAX_QUERY_CHARS
    )
  ) {
    return NextResponse.json(
      { error: "검색어를 읽지 못했어요." },
      { status: 400 }
    );
  }

  const found = queries.map((query: string) => findByQuery(query));
  const videos = await findVideos(
    found.map((episode) => episode?.videoIds ?? [])
  );

  return NextResponse.json({
    videos: videos.map(
      (video, index) =>
        video && { ...video, title: video.title || found[index]!.title }
    ),
  });
}
