import { NextRequest, NextResponse } from "next/server";
import { findVideos } from "@/lib/youtube";

// 답변 하나에 추천은 많아야 3개다.
const MAX_QUERIES = 3;
const MAX_QUERY_CHARS = 100;

/** 예전 답변의 검색어로 영상을 찾는다. 화면에 보인 답변만 클라이언트가 요청한다. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");

  // 검색은 한도를 쓰므로 다른 사이트의 페이지가 대신 부르지 못하게 한다.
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

  return NextResponse.json({ videos: await findVideos(queries) });
}
