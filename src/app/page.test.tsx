import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("keeps the search bar pinned and the navigation usable", () => {
    const html = renderToStaticMarkup(<Home />);
    const navigation = html.match(/<nav[^>]*>/)?.[0];

    // 검색창이 머리글 바로 아래에 붙어 스크롤해도 화면에 남는다.
    expect(html).toMatch(/<header class="[^"]*sticky top-0[^"]*h-14/);
    expect(html).toMatch(/class="[^"]*sticky top-14/);
    expect(html).toContain("뭐 보지?");
    expect(navigation).toBeDefined();
    expect(navigation).not.toContain("hidden");
    expect(html).toContain('aria-hidden="true"');
  });
});
