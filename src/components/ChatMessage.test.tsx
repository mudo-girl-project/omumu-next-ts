import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ChatMessage, { copyChatMessage } from "./ChatMessage";

describe("ChatMessage", () => {
  it("renders recommendations as video cards instead of markdown", () => {
    const html = renderToStaticMarkup(
      <ChatMessage
        message="### 1. [특집](https://example.com)"
        isUser={false}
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
    expect(html).toContain('aria-label="돈가방을 갖고 튀어라 재생"');
    expect(html).toContain("1시간 15분");
    expect(html).toContain("https://www.youtube.com/watch?v=abcdefghijk");
    // 영상을 못 찾은 편은 검색 주소로 보낸다.
    expect(html).toContain("https://www.youtube.com/results?search_query=b");
    expect(html).not.toContain("example.com");
  });

  it("offers copy only for assistant responses", () => {
    const assistant = renderToStaticMarkup(
      <ChatMessage message="추천 답변" isUser={false} />
    );
    const user = renderToStaticMarkup(
      <ChatMessage message="추천 질문" isUser={true} />
    );

    expect(assistant).toContain("답변 복사");
    expect(user).not.toContain("답변 복사");
  });

  it("identifies speakers and links that open a new window", () => {
    const assistant = renderToStaticMarkup(
      <ChatMessage message="[추천 영상](https://example.com)" isUser={false} />
    );
    const user = renderToStaticMarkup(
      <ChatMessage message="추천 질문" isUser={true} />
    );

    expect(assistant).toContain("오무무:");
    expect(user).toContain("사용자:");
    expect(assistant).toContain("새 창에서 열림");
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
