import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/gemini", () => ({
  getVideoRecommendation: vi.fn(),
  searchUrl: (query: string) => `https://www.youtube.com/results?q=${query}`,
  SEARCH_LABEL: "찾아보기",
  WATCH_LABEL: "보기",
}));
vi.mock("@/lib/youtube", () => ({
  findVideos: vi.fn(async (queries: string[]) =>
    queries.map((query) => ({
      id: "abcdefghijk",
      title: `${query} 영상`,
      channel: "채널",
      duration: "10분",
    }))
  ),
}));

import { POST } from "./route";
import { getVideoRecommendation } from "@/lib/gemini";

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
    },
  ],
};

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
    expect(mockRecommendation).toHaveBeenCalledWith(message, []);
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
    // 추천마다 찾은 영상을 붙이고, 글 속 검색 링크도 그 영상으로 바꿔 보낸다.
    expect(await response.json()).toEqual({
      response: "추천 결과 [보기](https://www.youtube.com/watch?v=abcdefghijk)",
      reply: "골랐어요.",
      recommendations: [
        {
          title: "특집",
          members: ["유재석"],
          reason: "이유",
          searchUrl: "https://www.youtube.com/results?q=검색어",
          video: {
            id: "abcdefghijk",
            title: "검색어 영상",
            channel: "채널",
            duration: "10분",
          },
        },
      ],
    });
    expect(mockRecommendation).toHaveBeenCalledWith("추천해줘", []);
  });

  it("maps Gemini failures without exposing provider details", async () => {
    mockRecommendation.mockRejectedValueOnce(new Error("upstream-secret"));

    const response = await POST(request('{"message": "추천해줘"}'));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "추천을 가져오지 못했어요. 잠시 후 다시 시도해주세요.",
    });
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

    expect(mockRecommendation).toHaveBeenCalledWith("다른 거", [
      { isUser: true, content: "웃긴 거" },
      { isUser: false, content: "무한상사" },
    ]);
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

    expect(mockRecommendation).toHaveBeenCalledWith("새 질문", [
      { isUser: true, content: "감동적인 거" },
      { isUser: false, content: "무한상사" },
    ]);
  });
});
