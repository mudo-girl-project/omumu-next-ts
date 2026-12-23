import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Chatbot, {
  getScrollBehavior,
  requestChatReply,
  toTurns,
} from "./Chatbot";
import { buildPrompt } from "./ChatWelcome";

describe("Chatbot", () => {
  it("lets the user pick a mood and a member before the first message", () => {
    const html = renderToStaticMarkup(<Chatbot />);

    expect(html).toContain("분위기");
    expect(html).toContain("추격전");
    expect(html).toContain("유재석");
    expect(html).toContain("아무거나 한 편 뽑기");
  });

  it("builds the prompt from the picked mood and member", () => {
    expect(buildPrompt("웃긴", "유재석")).toBe(
      "유재석 나오는 웃긴 편 추천해줘"
    );
    expect(buildPrompt("추격전", null)).toBe("추격전 편 추천해줘");
    expect(buildPrompt(null, "하하")).toBe("하하 나오는 편 추천해줘");
    expect(buildPrompt(null, null)).toContain("아무거나");
  });

  it("labels the conversation and fills the first screen with popular episodes", () => {
    const html = renderToStaticMarkup(
      <Chatbot
        popular={[{ id: "Bt5RoYOrkmY", title: "돈가방", tag: "추격전" }]}
      />
    );

    expect(html).toContain('aria-label="대화 내용"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain("많이 찾는 편");
    expect(html).toContain("https://www.youtube.com/watch?v=Bt5RoYOrkmY");
  });

  it("groups messages into question-answer turns in conversation order", () => {
    const message = (id: string, isUser: boolean) => ({
      id,
      content: id,
      isUser,
      createdAt: 1,
    });
    const turns = toTurns([
      message("q1", true),
      message("a1", false),
      // 답을 못 받은 질문 뒤에 새 질문이 오면 답은 새 질문에 붙는다.
      message("q2", true),
      message("q3", true),
      message("a3", false),
    ]);

    expect(
      turns.map(({ question, answer }) => [question.id, answer?.id])
    ).toEqual([
      ["q1", "a1"],
      ["q2", undefined],
      ["q3", "a3"],
    ]);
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
          seen: [],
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

    expect(response).toEqual({ content: "무한도전 추천" });
  });

  it("keeps the cards only when the response carries a valid list", async () => {
    const card = {
      title: "특집",
      reason: "이유",
      members: ["유재석"],
      searchUrl: "https://www.youtube.com/results?search_query=x",
      video: {
        id: "abcdefghijk",
        title: "영상",
        channel: "채널",
        duration: "",
      },
    };
    const reply = (recommendations: unknown) =>
      requestChatReply("추천", [], async () =>
        Response.json({ response: "글", reply: "답", recommendations })
      );

    expect(await reply([card])).toEqual({
      content: "글",
      reply: "답",
      recommendations: [card],
    });
    // 영상 ID 가 형식에 안 맞으면 카드를 버리고 글로만 보여 준다.
    expect(
      await reply([{ ...card, video: { ...card.video, id: 'x" onload=' } }])
    ).toEqual({ content: "글" });
  });

  it("rejects failed and malformed chat responses", async () => {
    const failed: typeof fetch = async () =>
      Response.json({ error: "잠시 후 다시 시도해주세요." }, { status: 503 });
    const malformed: typeof fetch = async () => Response.json({ response: 1 });

    await expect(requestChatReply("추천", [], failed)).rejects.toThrow(
      "잠시 후 다시 시도해주세요."
    );
    await expect(requestChatReply("추천", [], malformed)).rejects.toThrow(
      "답변을 읽지 못했어요."
    );
  });

  it("reads a streamed answer line by line and reports the reply as it grows", async () => {
    const lines = [
      { reply: "골랐" },
      { reply: "골랐어요." },
      {
        done: {
          response: "골랐어요.",
          reply: "골랐어요.",
          recommendations: [],
        },
      },
    ]
      .map((line) => `${JSON.stringify(line)}\n`)
      .join("");
    const bytes = new TextEncoder().encode(lines);
    // 줄 한가운데(한글 글자 한가운데 포함)에서 잘린 조각으로 보낸다.
    const streamed: typeof fetch = async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (let i = 0; i < bytes.length; i += 5) {
              controller.enqueue(bytes.slice(i, i + 5));
            }
            controller.close();
          },
        }),
        { headers: { "content-type": "application/x-ndjson; charset=utf-8" } }
      );
    const seen: string[] = [];

    expect(
      await requestChatReply("추천", [], streamed, {
        onReply: (reply) => seen.push(reply),
      })
    ).toEqual({
      content: "골랐어요.",
      reply: "골랐어요.",
      recommendations: [],
    });
    expect(seen).toEqual(["골랐", "골랐어요."]);
  });

  it("fails when the stream reports an error or ends without an answer", async () => {
    const stream =
      (text: string): typeof fetch =>
      async () =>
        new Response(text, {
          headers: { "content-type": "application/x-ndjson" },
        });

    await expect(
      requestChatReply(
        "추천",
        [],
        stream('{"reply":"골"}\n{"error":"실패했어요."}\n')
      )
    ).rejects.toThrow("실패했어요.");
    await expect(
      requestChatReply("추천", [], stream('{"reply":"골"}\n'))
    ).rejects.toThrow("답변을 읽지 못했어요.");
  });

  it("asks the pick endpoint without a model when picking at random", async () => {
    const calls: [string, unknown][] = [];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push([String(input), JSON.parse(String(init?.body))]);
      return Response.json({
        response: "답",
        reply: "답",
        recommendations: [],
      });
    };

    await requestChatReply("아무거나", [], fetcher, {
      random: true,
      seen: [3],
    });
    await requestChatReply("추천", [], fetcher, { seen: [3] });

    expect(calls).toEqual([
      ["/api/pick", { seen: [3] }],
      ["/api/chat", { message: "추천", history: [], seen: [3] }],
    ]);
  });

  it("keeps the status code so a rate-limit notice can be shown as written", async () => {
    const limited: typeof fetch = async () =>
      Response.json({ error: "질문이 너무 잦아요." }, { status: 429 });

    await expect(requestChatReply("추천", [], limited)).rejects.toMatchObject({
      message: "질문이 너무 잦아요.",
      cause: 429,
    });
  });
});
