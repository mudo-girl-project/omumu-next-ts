import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.hoisted(() => vi.fn());

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
  ThinkingLevel: { LOW: "LOW" },
  Type: { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING" },
}));

import {
  formatRecommendation,
  getVideoRecommendation,
  parseRecommendationReply,
  SEARCH_LABEL,
  searchUrl,
} from "./gemini";

const reply = {
  reply: "이건 어때요? 😆",
  recommendations: [
    {
      title: "무한상사 야유회",
      members: ["유재석", "박명수"],
      reason: "콩트라 가볍게 보기 좋아요.",
      searchQuery: "무한도전 무한상사 야유회",
    },
  ],
};

describe("parseRecommendationReply", () => {
  it("accepts the expected shape", () => {
    expect(parseRecommendationReply(JSON.stringify(reply))).toEqual(reply);
  });

  it.each([
    ["non-JSON text", "죄송해요"],
    ["null", "null"],
    ["missing reply", '{"recommendations":[]}'],
    ["non-array recommendations", '{"reply":"a","recommendations":"b"}'],
    [
      "item without searchQuery",
      '{"reply":"a","recommendations":[{"title":"t","members":[],"reason":"r"}]}',
    ],
    [
      "non-string member",
      '{"reply":"a","recommendations":[{"title":"t","members":[1],"reason":"r","searchQuery":"q"}]}',
    ],
  ])("rejects %s", (_name, text) => {
    expect(parseRecommendationReply(text)).toBeNull();
  });
});

describe("formatRecommendation", () => {
  it("builds the YouTube search link from the query instead of trusting a model URL", () => {
    const markdown = formatRecommendation(reply);

    expect(markdown).toContain("### 1. 무한상사 야유회");
    expect(markdown).toContain(
      `[▶ 유튜브에서 찾아보기](https://www.youtube.com/results?search_query=${encodeURIComponent("무한도전 무한상사 야유회")})`
    );
    expect(markdown).toContain("출연: 유재석, 박명수");
  });

  it("writes the search link exactly as the route looks it up to swap in a found video", () => {
    const item = {
      title: "특집 (2009)",
      members: [],
      reason: "이유",
      searchQuery: "무한도전 [특집] (2009)",
    };

    expect(
      formatRecommendation({ reply: "답", recommendations: [item] })
    ).toContain(`[${SEARCH_LABEL}](${searchUrl(item.searchQuery)})`);
  });

  it("returns only the reply when there is nothing to recommend", () => {
    expect(
      formatRecommendation({
        reply: " 무도 얘기만 할 수 있어요 ",
        recommendations: [],
      })
    ).toBe("무도 얘기만 할 수 있어요");
  });

  it.each(["# 큰제목", "- 항목", "> 인용", "1. 첫째", "---"])(
    "keeps a reason starting with %j from becoming another block",
    (reason) => {
      const markdown = formatRecommendation({
        reply: "답",
        recommendations: [
          {
            title: "특집\\",
            members: [],
            reason,
            searchQuery: "무한도전 특집",
          },
        ],
      });
      const lines = markdown.split("\n").filter(Boolean);

      expect(lines[1]).toBe("### 1. 특집");
      expect(lines.slice(2).join("")).not.toMatch(/^(#|-|>|\d+\.)/);
    }
  );

  it.each(["**유재석**이 중심이라 좋아요.", "-10도 추위에서 찍은 편이에요."])(
    "leaves an ordinary reason like %j untouched",
    (reason) => {
      const markdown = formatRecommendation({
        reply: "답",
        recommendations: [
          { title: "특집", members: [], reason, searchQuery: "무한도전 특집" },
        ],
      });

      expect(markdown.split("\n\n")[2]).toBe(reason);
    }
  );

  it("skips items whose title or query is empty once cleaned", () => {
    expect(
      formatRecommendation({
        reply: "답",
        recommendations: [
          { title: "특집", members: [], reason: "이유", searchQuery: "[]" },
        ],
      })
    ).toBe("답");
  });

  it("keeps model text from breaking out of the markdown link", () => {
    const markdown = formatRecommendation({
      reply: "",
      recommendations: [
        {
          title: "특집](https://evil.example)\n# 제목",
          members: [],
          reason: "이유",
          searchQuery: "무한도전 a&b) [x]",
        },
      ],
    });

    expect(markdown).not.toContain("](https://evil.example)");
    expect(markdown).not.toContain("\n# 제목");
    expect(markdown).not.toContain("출연:");
    expect(markdown).toContain(
      "search_query=%EB%AC%B4%ED%95%9C%EB%8F%84%EC%A0%84%20a%26b%29%20%20x)"
    );
  });
});

describe("getVideoRecommendation", () => {
  beforeEach(() => {
    generateContent.mockReset();
  });

  it("sends prior turns with Gemini roles and returns formatted markdown", async () => {
    generateContent.mockResolvedValueOnce({ text: JSON.stringify(reply) });

    const result = await getVideoRecommendation("다른 거", [
      { isUser: true, content: "웃긴 거" },
      { isUser: false, content: "무한상사" },
    ]);

    expect(result.response).toBe(formatRecommendation(reply));
    expect(result.reply).toBe(reply.reply);
    expect(result.recommendations).toHaveLength(reply.recommendations.length);
    expect(generateContent.mock.calls[0][0].model).toBe("gemini-helium");
    expect(generateContent.mock.calls[0][0].contents).toEqual([
      { role: "user", parts: [{ text: "웃긴 거" }] },
      { role: "model", parts: [{ text: "무한상사" }] },
      { role: "user", parts: [{ text: "다른 거" }] },
    ]);
  });

  it.each([429, 503])(
    "falls back to the lighter model on %i",
    async (status) => {
      generateContent
        .mockRejectedValueOnce(Object.assign(new Error("busy"), { status }))
        .mockResolvedValueOnce({ text: JSON.stringify(reply) });

      expect((await getVideoRecommendation("추천")).response).toContain(
        "무한상사 야유회"
      );
      expect(generateContent.mock.calls[1][0].model).toBe(
        "gemini-3.5-flash-lite"
      );
    }
  );

  it("falls back when the primary model times out", async () => {
    generateContent
      .mockRejectedValueOnce(
        Object.assign(new Error("aborted"), { name: "AbortError" })
      )
      .mockResolvedValueOnce({ text: JSON.stringify(reply) });

    expect((await getVideoRecommendation("추천")).response).toContain(
      "무한상사 야유회"
    );
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient failures", async () => {
    generateContent.mockRejectedValueOnce(
      Object.assign(new Error("bad key"), { status: 400 })
    );

    await expect(getVideoRecommendation("추천")).rejects.toThrow("bad key");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("throws instead of returning an empty reply", async () => {
    generateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        reply: " ",
        recommendations: [{ ...reply.recommendations[0], searchQuery: "" }],
      }),
    });

    await expect(getVideoRecommendation("추천")).rejects.toThrow("empty reply");
  });

  it("throws when the model returns an unexpected shape", async () => {
    generateContent.mockResolvedValueOnce({ text: "그냥 텍스트" });

    await expect(getVideoRecommendation("추천")).rejects.toThrow(
      "unexpected response shape"
    );
  });
});
