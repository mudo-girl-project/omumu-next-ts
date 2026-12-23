import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.hoisted(() => vi.fn());

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    // 실제 SDK 처럼 조각을 차례로 내는 스트림을 돌려준다. 테스트는 generateContent 로 응답을 정한다.
    models = {
      generateContentStream: async (args: unknown) => {
        const result = await generateContent(args);

        return (async function* () {
          for (const chunk of Array.isArray(result) ? result : [result]) {
            // 조각 자리에 오류를 두면 답 도중에 끊긴 것을 흉내 낸다.
            if (chunk instanceof Error) throw chunk;
            yield chunk;
          }
        })();
      },
    };
  },
  ThinkingLevel: { LOW: "LOW" },
  Type: {
    OBJECT: "OBJECT",
    ARRAY: "ARRAY",
    STRING: "STRING",
    INTEGER: "INTEGER",
  },
}));

import {
  partialReply,
  buildInstruction,
  formatRecommendation,
  getVideoRecommendation,
  parseRecommendationReply,
  resolveRecommendations,
  SEARCH_LABEL,
  searchUrl,
} from "./gemini";
import { getEpisode } from "./episodes";

// 250회 "무한상사 야유회": 회차 데이터에 실제로 있는 번호를 쓴다.
const picked = getEpisode(250)!;
// 모델이 내는 모양: 제목 대신 회차 번호
const modelReply = {
  reply: "이건 어때요? 😆",
  recommendations: [
    {
      episode: 250,
      members: ["유재석", "박명수"],
      reason: "콩트라 가볍게 보기 좋아요.",
    },
  ],
};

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
    expect(parseRecommendationReply(JSON.stringify(modelReply))).toEqual(
      modelReply
    );
  });

  it.each([
    ["non-JSON text", "죄송해요"],
    ["null", "null"],
    ["missing reply", '{"recommendations":[]}'],
    ["non-array recommendations", '{"reply":"a","recommendations":"b"}'],
    [
      "item without an episode number",
      '{"reply":"a","recommendations":[{"title":"t","members":[],"reason":"r"}]}',
    ],
    [
      "episode given as text",
      '{"reply":"a","recommendations":[{"episode":"250","members":[],"reason":"r"}]}',
    ],
    [
      "non-string member",
      '{"reply":"a","recommendations":[{"episode":250,"members":[1],"reason":"r"}]}',
    ],
  ])("rejects %s", (_name, text) => {
    expect(parseRecommendationReply(text)).toBeNull();
  });
});

describe("resolveRecommendations", () => {
  it("fills title, air date and videos from the episode list", () => {
    const [item] = resolveRecommendations(modelReply.recommendations);

    expect(item.title).toBe("무한상사 야유회");
    expect(item.searchQuery).toBe("무한도전 무한상사 야유회");
    expect(item.episode).toBe(picked);
    expect(item.reason).toBe("콩트라 가볍게 보기 좋아요.");
  });

  it("drops numbers that are not in the list and repeats of one episode", () => {
    const pick = (episode: number) => ({ episode, members: [], reason: "r" });

    expect(
      resolveRecommendations([
        pick(0),
        pick(564),
        pick(1.5),
        pick(250),
        pick(250),
      ]).map((item) => item.episode?.no)
    ).toEqual([250]);
  });

  it("keeps one part of a special so two items never share a search link", () => {
    // 1회 "미셸 위 특집(1)", 2회 "미셸 위 특집(2)"
    const items = resolveRecommendations([
      { episode: 1, members: [], reason: "r" },
      { episode: 2, members: [], reason: "r" },
    ]);

    expect(items.map((item) => item.episode?.no)).toEqual([1]);
  });

  it("searches by the first special's name without the part number", () => {
    // 301회: "신 해님달님(2)/300회 특집 쉼표(2)/박명수의 어떤가요(1)"
    expect(
      resolveRecommendations([{ episode: 301, members: [], reason: "r" }])[0]
        .searchQuery
    ).toBe("무한도전 신 해님달님");
  });
});

describe("buildInstruction", () => {
  it("lists every episode and adds synopses only for episodes the question hits", () => {
    const instruction = buildInstruction("무한상사 야유회 어땠어?");

    expect(instruction).toContain("\n1|");
    expect(instruction).toContain("\n563|");
    expect(instruction).toContain(`250|${picked.airDate}|${picked.synopsis}`);
    expect(buildInstruction("ㅎㅎ")).not.toContain("## 관련 회차 줄거리");
  });
});

describe("partialReply", () => {
  it.each([
    ["", ""],
    ['{"rep', ""],
    ['{"reply":"안녕', "안녕"],
    ['{"reply": "줄\\', "줄"],
    ['{"reply":"줄\\n다음', "줄\n다음"],
    ['{"reply":"a\\u00', "a"],
    ['{"reply":"a\\uac00b', "a가b"],
    ['{"reply":"끝","recommendations":[{"reason":"x"}]}', "끝"],
  ])("reads %j as %j", (json, reply) => {
    expect(partialReply(json)).toBe(reply);
  });
});

describe("buildInstruction with history", () => {
  it("lists episodes already recommended in this conversation", () => {
    const answer = formatRecommendation({
      reply: "골랐어요.",
      recommendations: resolveRecommendations([
        { episode: 250, members: [], reason: "r" },
        { episode: 110, members: [], reason: "r" },
      ]),
    });
    const instruction = buildInstruction("다른 거", [
      { isUser: true, content: "웃긴 거" },
      { isUser: false, content: answer },
      // 사용자가 쓴 글은 추천 기록으로 치지 않는다.
      { isUser: true, content: "1회 · 2006.05.06 방송" },
    ]);

    expect(instruction).toContain(
      "## 이 대화에서 이미 추천한 회차\n250, 110\n"
    );
    expect(buildInstruction("다른 거")).not.toContain(
      "## 이 대화에서 이미 추천한 회차"
    );
  });

  it("points a nickname at the episode it means", () => {
    expect(buildInstruction("토토가 볼래")).toMatch(
      /## 관련 회차 줄거리[^\n]*\n402\|[^\n]*\|흔히 "토토가"라고 부름/
    );
  });
});

describe("formatRecommendation", () => {
  it("writes the episode number and air date from the data, not the model", () => {
    const markdown = formatRecommendation({
      reply: modelReply.reply,
      recommendations: resolveRecommendations(modelReply.recommendations),
    });

    expect(markdown.split("\n\n").slice(1, 3)).toEqual([
      "### 1. 무한상사 야유회",
      `250회 · ${picked.airDate.replaceAll("-", ".")} 방송`,
    ]);
  });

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
    generateContent.mockResolvedValueOnce({
      text: JSON.stringify(modelReply),
    });

    const result = await getVideoRecommendation("다른 거", [
      { isUser: true, content: "웃긴 거" },
      { isUser: false, content: "무한상사" },
    ]);

    expect(result.response).toBe(
      formatRecommendation({
        reply: modelReply.reply,
        recommendations: resolveRecommendations(modelReply.recommendations),
      })
    );
    expect(result.reply).toBe(modelReply.reply);
    expect(result.recommendations[0].episode).toBe(picked);
    // 회차 목록은 요청마다 지침에 붙어 간다.
    expect(generateContent.mock.calls[0][0].config.systemInstruction).toContain(
      "250|무한상사 야유회|"
    );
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
        .mockResolvedValueOnce({ text: JSON.stringify(modelReply) });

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
      .mockResolvedValueOnce({ text: JSON.stringify(modelReply) });

    expect((await getVideoRecommendation("추천")).response).toContain(
      "무한상사 야유회"
    );
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("treats a silent primary as a timeout however the SDK reports our abort", async () => {
    vi.useFakeTimers();

    try {
      generateContent
        // 기본 모델은 답이 없고, 끊으면 이름 없는 오류를 낸다.
        .mockImplementationOnce(
          ({ config }) =>
            new Promise((_resolve, reject) =>
              config.abortSignal.addEventListener("abort", () =>
                reject(new Error("socket closed"))
              )
            )
        )
        .mockRejectedValueOnce(
          Object.assign(new Error("busy"), { status: 503 })
        );

      const pending = getVideoRecommendation("추천").catch((error) => error);

      await vi.advanceTimersByTimeAsync(8_000);
      // 시간 초과로 다뤄야 다시 해 볼 만한 실패로 남는다 (이름 없는 오류였다면 예비 모델을 기다리지 않고 끝난다).
      expect((await pending).name).toBe("TimeoutError");
      expect(generateContent).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not start over when the answer stalls until the overall timeout", async () => {
    generateContent.mockResolvedValueOnce([
      { text: '{"reply":"안' },
      Object.assign(new Error("timeout"), { name: "TimeoutError" }),
    ]);

    await expect(getVideoRecommendation("추천")).rejects.toThrow("timeout");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("sends the fallback alongside a slow primary and uses whichever answers first", async () => {
    vi.useFakeTimers();

    try {
      // 기본 모델은 끊길 때까지 답하지 않는다.
      generateContent
        .mockImplementationOnce(
          ({ config }) =>
            new Promise((_resolve, reject) =>
              config.abortSignal.addEventListener("abort", () =>
                reject(
                  Object.assign(new Error("aborted"), { name: "AbortError" })
                )
              )
            )
        )
        .mockResolvedValueOnce({ text: JSON.stringify(modelReply) });

      const pending = getVideoRecommendation("추천");

      await vi.advanceTimersByTimeAsync(3_999);
      expect(generateContent).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1);
      expect(generateContent).toHaveBeenCalledTimes(2);
      const warn = vi.spyOn(console, "warn");

      expect((await pending).model).toBe("gemini-3.5-flash-lite");
      // 진 쪽을 끊은 것을 실패로 기록하지 않는다.
      await vi.advanceTimersByTimeAsync(0);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
      // 답을 받은 뒤에는 기본 모델 요청을 끊는다.
      expect(generateContent.mock.calls[0][0].config.abortSignal.aborted).toBe(
        true
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not send the fallback after a quick primary answer", async () => {
    vi.useFakeTimers();

    try {
      generateContent.mockResolvedValue({ text: JSON.stringify(modelReply) });

      expect((await getVideoRecommendation("추천")).model).toBe(
        "gemini-helium"
      );
      await vi.advanceTimersByTimeAsync(10_000);
      expect(generateContent).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports the reply as it grows while the answer is still arriving", async () => {
    const json = JSON.stringify({
      reply: '첫 줄이에요.\n"둘째" 줄이에요.',
      recommendations: [],
    });
    const seen: string[] = [];

    // 이스케이프(\n, \") 한가운데를 포함해 아무 데서나 잘린 조각으로 보낸다.
    generateContent.mockResolvedValueOnce(
      json.match(/[\s\S]{1,7}/g)!.map((text) => ({ text }))
    );

    const result = await getVideoRecommendation("설명해줘", [], {
      onReply: (reply) => seen.push(reply),
    });

    expect(seen.length).toBeGreaterThan(2);
    expect(
      seen.every((reply, i) => i === 0 || reply.startsWith(seen[i - 1]))
    ).toBe(true);
    expect(seen.at(-1)).toBe('첫 줄이에요.\n"둘째" 줄이에요.');
    expect(result.reply).toBe(seen.at(-1));
  });

  it("starts over on the fallback model when the answer breaks off midway", async () => {
    const json = JSON.stringify(modelReply);
    const seen: string[] = [];

    generateContent
      .mockResolvedValueOnce([
        { text: json.slice(0, 20) },
        Object.assign(new Error("busy"), { status: 503 }),
      ])
      .mockResolvedValueOnce({ text: json });

    const result = await getVideoRecommendation("추천", [], {
      onReply: (reply) => seen.push(reply),
    });

    // 보이던 글을 지운 뒤 새 답을 처음부터 보낸다.
    expect(seen).toEqual([
      modelReply.reply.slice(0, 20 - '{"reply":"'.length),
      "",
      modelReply.reply,
    ]);
    expect(result.model).toBe("gemini-3.5-flash-lite");
    expect(result.reply).toBe(modelReply.reply);
  });

  it("gives up when the answer breaks off midway for a reason a retry cannot fix", async () => {
    generateContent.mockResolvedValueOnce([
      { text: '{"reply":"안' },
      Object.assign(new Error("blocked"), { status: 400 }),
    ]);

    await expect(getVideoRecommendation("추천")).rejects.toThrow("blocked");
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("tells the model which episodes the user marked as seen", async () => {
    generateContent.mockResolvedValueOnce({
      text: JSON.stringify(modelReply),
    });

    await getVideoRecommendation("추천", [], { seen: [110, 250] });

    expect(generateContent.mock.calls[0][0].config.systemInstruction).toContain(
      "## 사용자가 이미 봤다고 표시한 회차\n110, 250\n"
    );
  });

  it("fails when both models fail", async () => {
    generateContent
      .mockRejectedValueOnce(Object.assign(new Error("busy"), { status: 503 }))
      .mockRejectedValueOnce(Object.assign(new Error("down"), { status: 500 }));

    await expect(getVideoRecommendation("추천")).rejects.toThrow("down");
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
        // 목록에 없는 번호라 버려진다.
        recommendations: [{ ...modelReply.recommendations[0], episode: 9999 }],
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
