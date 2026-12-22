import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Chatbot, { getScrollBehavior, requestChatReply } from "./Chatbot";

describe("Chatbot", () => {
  it("offers useful prompts before the first message", () => {
    const html = renderToStaticMarkup(<Chatbot />);

    expect(html).toContain("유재석이 나오는 웃긴 편 추천해줘");
    expect(html).toContain("마음 따뜻해지는 감동적인 편 알려줘");
    expect(html).toContain("무도 가요제 중 재밌는 편 추천해줘");
    expect(html).toContain("밥 먹는 동안 볼 짧은 편 찾아줘");
    expect(html).not.toContain("박명수랑 정준하가 나오는 영상 찾아줘");
  });

  it("exposes the conversation as a labelled log", () => {
    const html = renderToStaticMarkup(<Chatbot />);

    expect(html).toContain('role="log"');
    expect(html).toContain('aria-label="대화 내용"');
    expect(html).toContain('aria-busy="false"');
  });

  it("uses instant scrolling when reduced motion is requested", () => {
    expect(getScrollBehavior(true)).toBe("auto");
    expect(getScrollBehavior(false)).toBe("smooth");
  });

  it("uses one request function for chat replies", async () => {
    const fetcher: typeof fetch = async (input, init) => {
      expect(input).toBe("/api/chat");
      expect(init?.body).toBe(
        JSON.stringify({
          message: "다른 편",
          history: [
            { isUser: true, content: "웃긴 편" },
            { isUser: false, content: "무한상사" },
          ],
        })
      );
      return Response.json({ response: "무한도전 추천" });
    };
    const response = await requestChatReply(
      "다른 편",
      [
        { id: "1", content: "웃긴 편", isUser: true, createdAt: 1 },
        { id: "2", content: "무한상사", isUser: false, createdAt: 2 },
      ],
      fetcher
    );

    expect(response).toBe("무한도전 추천");
  });

  it("rejects failed and malformed chat responses", async () => {
    const failed: typeof fetch = async () =>
      Response.json({ error: "잠시 후 다시 시도해주세요." }, { status: 503 });
    const malformed: typeof fetch = async () => Response.json({ response: 1 });

    await expect(requestChatReply("추천", [], failed)).rejects.toThrow(
      "잠시 후 다시 시도해주세요."
    );
    await expect(requestChatReply("추천", [], malformed)).rejects.toThrow(
      "올바르지 않은 응답입니다."
    );
  });
});
