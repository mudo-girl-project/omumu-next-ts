import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ChatMessage, { copyChatMessage } from "./ChatMessage";

describe("ChatMessage", () => {
  it("renders recommendations as video cards instead of markdown", () => {
    const html = renderToStaticMarkup(
      <ChatMessage
        message="### 1. [특집](https://example.com)"
        reply="골랐어요."
        recommendations={[
          {
            title: "돈가방을 갖고 튀어라",
            reason: "추격전이에요.",
            members: ["유재석"],
            searchUrl: "https://www.youtube.com/results?search_query=a",
            video: {
              id: "abcdefghijk",
              title: "실제 영상 제목",
              channel: "올끌",
              duration: "1시간 15분",
            },
          },
          {
            title: "영상 없는 편",
            reason: "",
            members: [],
            searchUrl: "https://www.youtube.com/results?search_query=b",
            video: null,
          },
        ]}
      />
    );

    expect(html).toContain("골랐어요.");
    expect(html).toContain("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
    // 썸네일은 오무무 안에서 틀지 않고 유튜브 영상 페이지로 보낸다.
    expect(html).toContain("돈가방을 갖고 튀어라, 유튜브에서 보기");
    expect(html).not.toContain("<iframe");
    expect(html).toContain("1시간 15분");
    expect(html).toContain("https://www.youtube.com/watch?v=abcdefghijk");
    // 영상을 못 찾은 편은 검색 주소로 보낸다.
    expect(html).toContain("https://www.youtube.com/results?search_query=b");
    expect(html).not.toContain("example.com");
  });

  it("shows an older text-only answer as markdown with a copy button", () => {
    const html = renderToStaticMarkup(
      <ChatMessage message="[추천 영상](https://example.com)" />
    );

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain("새 창에서 열림");
    expect(html).toContain("답변 복사");
  });

  it("reports clipboard success and failure", async () => {
    let copied = "";
    expect(
      await copyChatMessage("추천 답변", async (text: string) => {
        copied = text;
      })
    ).toBe("답변을 복사했어요.");
    expect(copied).toBe("추천 답변");
    expect(
      await copyChatMessage("추천 답변", async () => {
        throw new Error("denied");
      })
    ).toBe("복사하지 못했어요.");
  });
});
