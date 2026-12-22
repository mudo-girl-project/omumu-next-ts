import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import About from "./page";

describe("About", () => {
  it("tells visitors the limits of the recommendations and links home", () => {
    const html = renderToStaticMarkup(<About />);

    expect(html).toContain("추천이 틀릴 수 있어요");
    expect(html).toContain("Google Gemini로 보내야 해요");
    expect(html).toContain('href="/"');
  });
});
