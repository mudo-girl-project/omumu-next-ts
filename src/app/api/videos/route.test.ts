import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/youtube", () => ({
  findVideos: vi.fn(async (queries: string[]) => queries.map(() => null)),
}));

import { POST } from "./route";
import { findVideos } from "@/lib/youtube";

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    })
  );

describe("POST /api/videos", () => {
  it("looks up at most three short queries", async () => {
    const response = await post('{"queries":["무한도전 무한상사"]}');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ videos: [null] });
    expect(findVideos).toHaveBeenCalledWith(["무한도전 무한상사"]);
  });

  it.each([
    "nope",
    "{}",
    '{"queries":[]}',
    '{"queries":["a","b","c","d"]}',
    '{"queries":[1]}',
    '{"queries":[" "]}',
    JSON.stringify({ queries: ["a".repeat(101)] }),
  ])("rejects %s without spending a search", async (body) => {
    vi.mocked(findVideos).mockClear();

    expect((await post(body)).status).toBe(400);
    expect(findVideos).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    { origin: "https://evil.example", host: "localhost" },
    { origin: "null", host: "localhost" },
    { "content-type": "text/plain" },
  ])("refuses a cross-site or non-JSON call: %o", async (headers) => {
    vi.mocked(findVideos).mockClear();

    expect((await post('{"queries":["a"]}', headers)).status).toBe(403);
    expect(findVideos).not.toHaveBeenCalled();
  });

  it("accepts a call from its own origin", async () => {
    const response = await post('{"queries":["a"]}', {
      origin: "http://localhost",
      host: "localhost",
    });

    expect(response.status).toBe(200);
  });
});
