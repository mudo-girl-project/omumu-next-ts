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
// 모델을 부르지 않는다는 것을 확인하려고 SDK 를 막아 둔다.
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    constructor() {
      throw new Error("the pick route must not call the model");
    }
  },
  ThinkingLevel: {},
  Type: {},
}));

import { POST } from "./route";
import { episodes, getEpisode } from "@/lib/episodes";
import { allowVideos } from "@/lib/rateLimit";

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost/api/pick", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    })
  );

describe("POST /api/pick", () => {
  it("answers with one watchable episode in the chat answer shape, without the model", async () => {
    const response = await post("{}");
    const data = await response.json();
    const [card] = data.recommendations;
    const episode = getEpisode(card.episode)!;

    expect(response.status).toBe(200);
    expect(data.recommendations).toHaveLength(1);
    expect(card.title).toBe(episode.title);
    expect(card.video.id).toBe(episode.videoIds[0]);
    // 추천 이유 자리에는 회차 줄거리가 들어간다.
    expect(data.response).toContain(
      `### 1. ${episode.title.replace(/[[\]]/g, " ")}`
    );
    expect(data.response).toContain(`${episode.no}회 · `);
    expect(data.response).toContain(
      `https://www.youtube.com/watch?v=${episode.videoIds[0]}`
    );
  });

  it("skips episodes the user has seen", async () => {
    const watchable = episodes.filter((episode) => episode.videoIds.length);
    const [last, ...seen] = watchable.map((episode) => episode.no).reverse();
    const data = await (
      await post(JSON.stringify({ seen: seen.slice(0, 200) }))
    ).json();

    expect(seen.slice(0, 200)).not.toContain(data.recommendations[0].episode);
    expect(last).toBeGreaterThan(0);
  });

  it.each<Record<string, string>>([
    { origin: "https://evil.example", host: "localhost" },
    { "content-type": "text/plain" },
  ])("refuses a cross-site or non-JSON call: %o", async (headers) => {
    expect((await post("{}", headers)).status).toBe(403);
  });

  it("refuses with 429 when called too often", async () => {
    vi.mocked(allowVideos).mockReturnValueOnce(false);

    expect((await post("{}")).status).toBe(429);
  });
});
