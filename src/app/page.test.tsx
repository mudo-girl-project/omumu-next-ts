import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("keeps the mobile shell and navigation usable", () => {
    const html = renderToStaticMarkup(<Home />);
    const navigation = html.match(/<nav[^>]*>/)?.[0];

    // 높이가 고정돼야 대화 영역만 스크롤되고 입력창이 화면에 남는다.
    expect(html).toMatch(/<main class="[^"]*(?<!min-)h-dvh/);
    expect(navigation).toBeDefined();
    expect(navigation).not.toContain("hidden");
    expect(html).toContain('aria-hidden="true"');
  });
});
