import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("keeps the composer pinned and the navigation usable", () => {
    const html = renderToStaticMarkup(<Home />);
    const navigation = html.match(/<nav[^>]*>/)?.[0];

    // 머리글은 위에, 입력창은 아래에 붙어 대화가 길어져도 화면에 남는다.
    expect(html).toMatch(/<header class="[^"]*sticky top-0/);
    expect(html).toMatch(/class="[^"]*sticky bottom-0/);
    expect(html).toContain("<form");
    expect(html).toContain("뭐 보지?");
    expect(navigation).toBeDefined();
    expect(navigation).not.toContain("hidden");
    expect(html).toContain('aria-hidden="true"');
  });
});

describe("popular videos", () => {
  it("takes all eight first-screen videos from the episode data", async () => {
    const { popularVideos } = await import("@/lib/popular");
    const { episodes } = await import("@/lib/episodes");
    const known = new Set(episodes.flatMap((episode) => episode.videoIds));

    expect(popularVideos).toHaveLength(8);
    expect(popularVideos.every((video) => known.has(video.id))).toBe(true);
    expect(renderToStaticMarkup(<Home />)).toContain(
      `https://www.youtube.com/watch?v=${popularVideos[0].id}`
    );
  });
});
