import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/youtube", () => ({
  findVideos: vi.fn(async (groups: string[][]) =>
    groups.map(([id]) =>
      id ? { id, title: "", channel: "", duration: "" } : null
    )
  ),
}));
vi.mock("@/lib/rateLimit", () => ({ allowVideos: vi.fn(() => true) }));

import { POST } from "./route";
import { findVideos } from "@/lib/youtube";
import { getEpisode } from "@/lib/episodes";
import { allowVideos } from "@/lib/rateLimit";

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost/api/videos", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    })
  );

describe("POST /api/videos", () => {
  it("matches old search queries to episodes instead of searching YouTube", async () => {
    const episode = getEpisode(250)!;
    const response = await post(
      '{"queries":["무한도전 무한상사 야유회","무한도전 없는 특집 이름"]}'
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      videos: [
        {
          id: episode.videoIds[0],
          title: "무한상사 야유회",
          channel: "",
          duration: "",
        },
        // 회차 목록에 없는 검색어는 영상을 붙이지 않는다.
        null,
      ],
    });
    expect(findVideos).toHaveBeenCalledWith([episode.videoIds, []]);
  });

  it("refuses with 429 when called too often", async () => {
    vi.mocked(allowVideos).mockReturnValueOnce(false);
    vi.mocked(findVideos).mockClear();

    expect((await post('{"queries":["a"]}')).status).toBe(429);
    expect(findVideos).not.toHaveBeenCalled();
  });

  it.each([
    "nope",
    "{}",
    '{"queries":[]}',
    '{"queries":["a","b","c","d"]}',
    '{"queries":[1]}',
    '{"queries":[" "]}',
    JSON.stringify({ queries: ["a".repeat(101)] }),
  ])("rejects %s without a lookup", async (body) => {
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
