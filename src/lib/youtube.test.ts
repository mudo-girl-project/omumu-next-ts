import { afterEach, describe, expect, it, vi } from "vitest";
import { findVideos, formatDuration } from "./youtube";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("formatDuration", () => {
  it.each([
    ["PT1H15M38S", "1시간 15분"],
    ["PT2H", "2시간"],
    ["PT12M5S", "12분"],
    ["PT45S", "45초"],
    ["P0D", ""],
    ["", ""],
  ])("turns %j into %j", (iso, text) => {
    expect(formatDuration(iso)).toBe(text);
  });
});

describe("findVideos", () => {
  it("does not call YouTube without a key", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    expect(await findVideos(["무한도전 a"])).toEqual([null]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns one video per query, in order, with null where nothing was found", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    const fetcher = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));

      // 키는 주소가 아니라 헤더로만 나간다.
      expect(url.searchParams.has("key")).toBe(false);
      expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("test-key");

      if (url.pathname.endsWith("/search")) {
        const q = url.searchParams.get("q");

        return Response.json({
          items: q === "없는 편" ? [] : [{ id: { videoId: "abcdefghijk" } }],
        });
      }

      return Response.json({
        items: [
          {
            id: "abcdefghijk",
            snippet: { title: "실제 제목", channelTitle: "올끌" },
            contentDetails: { duration: "PT1H3M59S" },
          },
        ],
      });
    });
    vi.stubGlobal("fetch", fetcher);

    expect(await findVideos(["있는 편", "없는 편"])).toEqual([
      {
        id: "abcdefghijk",
        title: "실제 제목",
        channel: "올끌",
        duration: "1시간 3분",
      },
      null,
    ]);
  });

  it("shows a video once when two queries find the same one", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) =>
        Response.json({
          items: String(input).includes("/search")
            ? [{ id: { videoId: "sameVideo01" } }]
            : [
                {
                  id: "sameVideo01",
                  snippet: { title: "제목", channelTitle: "채널" },
                  contentDetails: { duration: "PT5M" },
                },
              ],
        })
      )
    );

    const [first, second] = await findVideos(["같은 편 1", "같은 편 2"]);

    expect(first?.id).toBe("sameVideo01");
    expect(second).toBeNull();
  });

  it("gives nulls instead of throwing when YouTube fails", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("quota", { status: 403 }))
    );

    expect(await findVideos(["실패하는 편"])).toEqual([null]);
  });
});
