import type { NextRequest } from "next/server";

/** 이 사이트의 페이지가 보낸 JSON 요청인지 본다. 다른 사이트의 페이지가 대신 부르지 못하게 한다. */
export function isOwnJsonRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  return (
    (!origin ||
      (URL.canParse(origin) &&
        new URL(origin).host === request.headers.get("host"))) &&
    Boolean(request.headers.get("content-type")?.includes("application/json"))
  );
}
