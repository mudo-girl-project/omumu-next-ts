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

const unchecked = (id: string) => ({
  id,
  title: "",
  channel: "",
  duration: "",
});
const item = (id: string) => ({
  id,
  snippet: { title: `${id} 제목`, channelTitle: "올끌" },
  contentDetails: { duration: "PT12M5S" },
});

describe("findVideos", () => {
  it("returns the first candidate unchecked when there is no key", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    expect(await findVideos([["aaaaaaaaaaa", "bbbbbbbbbbb"], []])).toEqual([
      unchecked("aaaaaaaaaaa"),
      null,
    ]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("asks videos.list once and never searches", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    const fetcher = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));

      // 키는 주소가 아니라 헤더로만 나간다.
      expect(url.searchParams.has("key")).toBe(false);
      expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe("test-key");
      expect(url.pathname).toBe("/youtube/v3/videos");
      // 회차마다 앞의 후보 3개까지만 묻는다.
      expect(url.searchParams.get("id")).toBe(
        "aaaaaaaaaaa,bbbbbbbbbbb,ccccccccccc,eeeeeeeeeee"
      );

      // aaaaaaaaaaa 는 내려간 영상이라 응답에 없다.
      return Response.json({
        items: [item("bbbbbbbbbbb"), item("ccccccccccc")],
      });
    });
    vi.stubGlobal("fetch", fetcher);

    expect(
      await findVideos([
        ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd"],
        ["eeeeeeeeeee"],
        [],
      ])
    ).toEqual([
      // 첫 후보가 없으면 다음 후보를 쓴다.
      {
        id: "bbbbbbbbbbb",
        title: "bbbbbbbbbbb 제목",
        channel: "올끌",
        duration: "12분",
      },
      // 후보가 모두 내려갔으면 카드 없이 둔다.
      null,
      null,
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("falls back to unchecked videos instead of throwing when YouTube fails", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("quota", { status: 403 }))
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await findVideos([["aaaaaaaaaaa"], []])).toEqual([
      unchecked("aaaaaaaaaaa"),
      null,
    ]);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
