import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/gemini", () => ({
  getVideoRecommendation: vi.fn(),
  searchUrl: (query: string) => `https://www.youtube.com/results?q=${query}`,
  SEARCH_LABEL: "찾아보기",
  WATCH_LABEL: "보기",
}));
vi.mock("@/lib/youtube", () => ({
  findVideos: vi.fn(async (groups: string[][]) =>
    groups.map(([id]) =>
      id ? { id, title: "", channel: "채널", duration: "10분" } : null
    )
  ),
}));
vi.mock("@/lib/rateLimit", () => ({ allowChat: vi.fn(() => true) }));

import { POST } from "./route";
import { getVideoRecommendation } from "@/lib/gemini";
import { findVideos } from "@/lib/youtube";
import { allowChat } from "@/lib/rateLimit";

const originalApiKey = process.env.GEMINI_API_KEY;
const mockRecommendation = vi.mocked(getVideoRecommendation);
const recommended = {
  response: "추천 결과 [찾아보기](https://www.youtube.com/results?q=검색어)",
  reply: "골랐어요.",
  recommendations: [
    {
      title: "특집",
      members: ["유재석"],
      reason: "이유",
      searchQuery: "검색어",
      episode: {
        no: 1,
        airDate: "2006-05-06",
        videoIds: ["abcdefghijk", "bbbbbbbbbbb"],
      },
    },
  ],
};

/** 한 줄에 JSON 하나씩 오는 답을 읽는다. */
async function lines(response: Response) {
  expect(response.headers.get("content-type")).toContain("ndjson");

  return (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

function request(body: string) {
  return new NextRequest("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe("POST /api/chat", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  });

  it("rejects a missing message", async () => {
    const response = await POST(request("{}"));

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("rejects a non-string message", async () => {
    const response = await POST(request('{"message": 1}'));

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("rejects a blank message", async () => {
    const response = await POST(request('{"message": "   "}'));

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("rejects a message longer than 500 characters", async () => {
    const response = await POST(
      request(JSON.stringify({ message: "a".repeat(501) }))
    );

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("accepts a message with exactly 500 characters", async () => {
    const message = "a".repeat(500);
    mockRecommendation.mockResolvedValueOnce(recommended);

    const response = await POST(request(JSON.stringify({ message })));

    expect(response.status).toBe(200);
    expect(mockRecommendation).toHaveBeenCalledWith(
      message,
      [],
      expect.anything()
    );
  });

  it("rejects malformed JSON", async () => {
    const response = await POST(request("{"));

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("returns 503 when the Gemini API key is absent", async () => {
    delete process.env.GEMINI_API_KEY;

    const response = await POST(request('{"message": "추천해줘"}'));

    expect(response.status).toBe(503);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("trims a valid message before requesting a recommendation", async () => {
    mockRecommendation.mockResolvedValueOnce(recommended);

    const response = await POST(request('{"message": " 추천해줘 "}'));

    expect(response.status).toBe(200);
    // 회차의 영상 ID 를 그대로 넘긴다: 검색어로 찾지 않는다.
    expect(findVideos).toHaveBeenCalledWith([["abcdefghijk", "bbbbbbbbbbb"]]);
    // 추천마다 영상을 붙이고, 글 속 검색 링크도 그 영상으로 바꿔 보낸다.
    expect(await lines(response)).toEqual([
      {
        done: {
          response:
            "추천 결과 [보기](https://www.youtube.com/watch?v=abcdefghijk)",
          reply: "골랐어요.",
          recommendations: [
            {
              title: "특집",
              members: ["유재석"],
              reason: "이유",
              searchUrl: "https://www.youtube.com/results?q=검색어",
              video: {
                id: "abcdefghijk",
                // 유튜브 제목을 받지 못한 영상에는 회차 제목이 들어간다.
                title: "특집",
                channel: "채널",
                duration: "10분",
              },
              episode: 1,
            },
          ],
        },
      },
    ]);
    expect(mockRecommendation).toHaveBeenCalledWith("추천해줘", [], {
      seen: [],
      signal: expect.any(AbortSignal),
      onReply: expect.any(Function),
    });
  });

  it("keeps the search link when the episode has no video", async () => {
    const { episode, ...item } = recommended.recommendations[0];

    mockRecommendation.mockResolvedValueOnce({
      ...recommended,
      recommendations: [{ ...item, episode: { ...episode, videoIds: [] } }],
    });

    const [{ done: data }] = await lines(
      await POST(request('{"message": "추천해줘"}'))
    );

    expect(data.response).toBe(recommended.response);
    expect(data.recommendations[0].video).toBeNull();
  });

  it("sends the reply as it grows, then the finished answer", async () => {
    mockRecommendation.mockImplementationOnce(
      async (_message, _history, options) => {
        options?.onReply?.("골랐");
        options?.onReply?.("골랐어요.");
        return recommended;
      }
    );

    const sent = await lines(
      await POST(request('{"message": "추천해줘", "seen": [250, 9999, "x"]}'))
    );

    expect(sent.slice(0, 2)).toEqual([
      { reply: "골랐" },
      { reply: "골랐어요." },
    ]);
    expect(sent[2].done.reply).toBe("골랐어요.");
    // 본 회차는 목록에 있는 번호만 모델로 넘긴다.
    expect(mockRecommendation.mock.calls[0][2]?.seen).toEqual([250]);
  });

  it("refuses a call from another site's page before calling the model", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
          host: "localhost",
        },
        body: '{"message": "추천해줘"}',
      })
    );

    expect(response.status).toBe(403);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("refuses with 429 before calling the model when asked too often", async () => {
    vi.mocked(allowChat).mockReturnValueOnce(false);

    const response = await POST(request('{"message": "추천해줘"}'));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("maps Gemini failures without exposing provider details", async () => {
    mockRecommendation.mockRejectedValueOnce(new Error("upstream-secret"));

    const response = await POST(request('{"message": "추천해줘"}'));

    // 답을 보내기 시작한 뒤의 실패라 상태 코드는 200이고, 실패는 줄로 알린다.
    expect(response.status).toBe(200);
    expect(await lines(response)).toEqual([
      { error: "추천을 가져오지 못했어요. 잠시 후 다시 시도해주세요." },
    ]);
  });

  it("rejects a non-object JSON body", async () => {
    const response = await POST(request("null"));

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("rejects a malformed history", async () => {
    const response = await POST(
      request(
        JSON.stringify({
          message: "추천해줘",
          history: [{ isUser: "yes", content: "a" }],
        })
      )
    );

    expect(response.status).toBe(400);
    expect(mockRecommendation).not.toHaveBeenCalled();
  });

  it("passes prior turns starting from the first user turn", async () => {
    mockRecommendation.mockResolvedValueOnce(recommended);

    await POST(
      request(
        JSON.stringify({
          message: "다른 거",
          history: [
            { isUser: false, content: "환영 인사" },
            { isUser: true, content: "웃긴 거", extra: "ignored" },
            { isUser: false, content: "무한상사" },
          ],
        })
      )
    );

    expect(mockRecommendation).toHaveBeenCalledWith(
      "다른 거",
      [
        { isUser: true, content: "웃긴 거" },
        { isUser: false, content: "무한상사" },
      ],
      expect.anything()
    );
  });

  it("keeps only the latest 10 turns and caps each turn's length", async () => {
    mockRecommendation.mockResolvedValueOnce(recommended);
    const history = Array.from({ length: 14 }, (_, index) => ({
      isUser: index % 2 === 0,
      content: `${index}:${"a".repeat(3000)}`,
    }));

    await POST(request(JSON.stringify({ message: "추천해줘", history })));

    const passed = mockRecommendation.mock.calls[0][1]!;
    expect(passed).toHaveLength(10);
    expect(passed[0].content.startsWith("4:")).toBe(true);
    expect(passed.every((turn) => turn.content.length === 2000)).toBe(true);
  });

  it("drops empty turns and unanswered questions so roles alternate", async () => {
    mockRecommendation.mockResolvedValueOnce(recommended);

    await POST(
      request(
        JSON.stringify({
          message: "새 질문",
          history: [
            { isUser: true, content: "웃긴 거" },
            { isUser: false, content: "  " },
            { isUser: true, content: "감동적인 거" },
            { isUser: false, content: "무한상사" },
            { isUser: true, content: "답을 못 받은 질문" },
          ],
        })
      )
    );

    expect(mockRecommendation).toHaveBeenCalledWith(
      "새 질문",
      [
        { isUser: true, content: "감동적인 거" },
        { isUser: false, content: "무한상사" },
      ],
      expect.anything()
    );
  });
});
