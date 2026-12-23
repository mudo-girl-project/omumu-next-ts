import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ChatMessage, { copyChatMessage } from "./ChatMessage";

describe("ChatMessage", () => {
  it("shows the answer text with link previews for found videos", () => {
    const html = renderToStaticMarkup(
      <ChatMessage
        message={
          "골랐어요\n\n### 1. 돈가방을 갖고 튀어라\n\n[▶ 유튜브에서 보기](https://www.youtube.com/watch?v=abcdefghijk)"
        }
        createdAt={0}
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

    // 글이 먼저고, 미리보기는 그 아래에 붙는다.
    expect(html.indexOf("골랐어요")).toBeLessThan(html.indexOf("<ul"));
    expect(html).toContain("<time");
    expect(html).toContain('aria-label="답변 복사"');
    expect(html).toContain("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
    // 썸네일은 오무무 안에서 틀지 않고 유튜브 영상 페이지로 보낸다.
    expect(html).toContain("실제 영상 제목");
    expect(html).not.toContain("<iframe");
    expect(html).toContain("1시간 15분");
    expect(html).toContain("https://www.youtube.com/watch?v=abcdefghijk");
    // 영상을 못 찾은 편은 미리보기를 만들지 않는다.
    expect(html.match(/<li class="rise/g)).toHaveLength(1);
    expect(html).not.toContain("search_query=b");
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
    ).toBe("답변을 복사했어요");
    expect(copied).toBe("추천 답변");
    expect(
      await copyChatMessage("추천 답변", async () => {
        throw new Error("denied");
      })
    ).toBe("복사하지 못했어요");
  });

  it("offers a seen toggle only on cards that know their episode", () => {
    const card = (id: string, episode?: number) => ({
      title: `특집 ${id}`,
      reason: "",
      members: [],
      searchUrl: "https://www.youtube.com/results?search_query=x",
      video: { id, title: "영상", channel: "", duration: "" },
      ...(episode && { episode }),
    });
    const html = renderToStaticMarkup(
      <ChatMessage
        message="답"
        recommendations={[
          card("aaaaaaaaaaa", 110),
          card("bbbbbbbbbbb", 250),
          card("ccccccccccc"),
        ]}
        seen={[250]}
        onSeen={() => {}}
      />
    );

    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    // 채널 이름을 받지 못한 영상은 "YouTube"만 적는다.
    expect(html).not.toContain("YouTube · ");
  });
});
