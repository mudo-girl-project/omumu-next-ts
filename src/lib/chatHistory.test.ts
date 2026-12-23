import { describe, expect, it } from "vitest";
import {
  parseChatHistory,
  parseRecommendationCards,
  serializeChatHistory,
  parseSeenEpisodes,
  toggleSeenEpisode,
} from "./chatHistory";

describe("parseChatHistory", () => {
  it("restores valid persisted messages", () => {
    const stored = JSON.stringify([
      {
        id: "1",
        content: "유재석 나오는 편 추천해줘",
        isUser: true,
        createdAt: 1_723_214_800_000,
      },
    ]);

    expect(parseChatHistory(stored)).toEqual([
      {
        id: "1",
        content: "유재석 나오는 편 추천해줘",
        isUser: true,
        createdAt: 1_723_214_800_000,
      },
    ]);
  });

  it("removes the legacy welcome message", () => {
    expect(
      parseChatHistory(
        JSON.stringify([
          {
            id: "welcome",
            content: "old welcome",
            isUser: false,
            createdAt: 1,
          },
          { id: "2", content: "추천해줘", isUser: true, createdAt: 2 },
        ])
      )
    ).toEqual([{ id: "2", content: "추천해줘", isUser: true, createdAt: 2 }]);
  });

  it("restores only the newest 100 messages", () => {
    const stored = JSON.stringify(
      Array.from({ length: 101 }, (_, index) => ({
        id: String(index + 1),
        content: `message ${index + 1}`,
        isUser: index % 2 === 0,
        createdAt: index + 1,
      }))
    );
    const history = parseChatHistory(stored);

    expect(history).toHaveLength(100);
    expect(history?.[0].id).toBe("2");
    expect(history?.at(-1)?.id).toBe("101");
  });

  it("serializes only the newest 100 messages", () => {
    const messages = Array.from({ length: 101 }, (_, index) => ({
      id: String(index + 1),
      content: `message ${index + 1}`,
      isUser: index % 2 === 0,
      createdAt: index + 1,
    }));

    const serialized = JSON.parse(serializeChatHistory(messages));
    expect(serialized).toHaveLength(100);
    expect(serialized[0].id).toBe("2");
    expect(serialized.at(-1).id).toBe("101");
  });

  it("ignores malformed persisted data", () => {
    expect(parseChatHistory("{")).toBeNull();
  });

  it("ignores entries with an invalid message shape", () => {
    expect(
      parseChatHistory(
        '[{"id":"1","content":"추천해줘","isUser":"true","createdAt":1}]'
      )
    ).toBeNull();
  });

  it("ignores timestamps outside the JavaScript Date range", () => {
    expect(
      parseChatHistory(
        '[{"id":"1","content":"추천해줘","isUser":true,"createdAt":8640000000000001}]'
      )
    ).toBeNull();
  });
});

describe("parseRecommendationCards", () => {
  const card = {
    title: "특집",
    reason: "이유",
    members: ["유재석"],
    searchUrl: "https://www.youtube.com/results?search_query=x",
    video: null,
  };

  it("accepts cards with or without a video", () => {
    const withVideo = {
      ...card,
      video: {
        id: "abc-DEF_123",
        title: "영상",
        channel: "채널",
        duration: "",
      },
    };

    expect(parseRecommendationCards([card, withVideo])).toEqual([
      card,
      withVideo,
    ]);
  });

  it.each([
    ["a non-YouTube link", { ...card, searchUrl: "javascript:alert(1)" }],
    [
      "a malformed video id",
      {
        ...card,
        video: { id: "../evil", title: "", channel: "", duration: "" },
      },
    ],
    ["a missing title", { ...card, title: undefined }],
  ])("rejects %s", (_, bad) => {
    expect(parseRecommendationCards([bad])).toBeNull();
  });

  it("keeps valid cards through a save and reload", () => {
    const message = {
      id: "1",
      content: "글",
      isUser: false,
      createdAt: 1,
      reply: "답",
      recommendations: [card],
    };

    expect(parseChatHistory(serializeChatHistory([message]))).toEqual([
      message,
    ]);
  });

  it("drops invalid cards from stored history but keeps the text", () => {
    const stored = JSON.stringify([
      {
        id: "1",
        content: "글",
        isUser: false,
        createdAt: 1,
        reply: "답",
        recommendations: [{ ...card, searchUrl: "https://evil.example" }],
      },
    ]);

    expect(parseChatHistory(stored)).toEqual([
      { id: "1", content: "글", isUser: false, createdAt: 1, reply: "답" },
    ]);
  });
});

describe("previews added to an old answer", () => {
  it("survive a reload even though the answer has no reply field", async () => {
    const { parseChatHistory, serializeChatHistory } =
      await import("./chatHistory");
    const recommendations = [
      {
        title: "편",
        reason: "",
        members: [],
        searchUrl: "https://www.youtube.com/results?search_query=a",
        video: null,
      },
    ];
    const stored = serializeChatHistory([
      { id: "1", content: "질문", isUser: true, createdAt: 1 },
      { id: "2", content: "답", isUser: false, createdAt: 2, recommendations },
    ]);

    expect(parseChatHistory(stored)?.[1].recommendations).toEqual(
      recommendations
    );
  });
});

describe("extractSearchLinks", () => {
  it("pulls up to three youtube search queries out of an old answer", async () => {
    const { extractSearchLinks } = await import("./chatHistory");
    const link = (query: string) =>
      `[▶ 유튜브에서 찾아보기](https://www.youtube.com/results?search_query=${query})`;
    const markdown = [
      link(encodeURIComponent("무한도전 여드름 브레이크")),
      link("a+b"),
      "[다른 곳](https://example.com/results?search_query=x)",
      link("%E0%A4%A"),
      link("c"),
      link("d"),
    ].join("\n");

    expect(extractSearchLinks(markdown).map((item) => item.query)).toEqual([
      "무한도전 여드름 브레이크",
      "a b",
      "c",
    ]);
    expect(extractSearchLinks("링크 없는 글")).toEqual([]);
  });
});

describe("seen episodes", () => {
  it("reads a stored list and ignores anything malformed", () => {
    expect(parseSeenEpisodes("[3,250]")).toEqual([3, 250]);
    expect(parseSeenEpisodes('[3,"x",-1,1.5,null]')).toEqual([3]);
    expect(parseSeenEpisodes("{")).toEqual([]);
    expect(parseSeenEpisodes('{"a":1}')).toEqual([]);
    expect(parseSeenEpisodes(null)).toEqual([]);
  });

  it("adds a mark once at the end and removes it again", () => {
    expect(toggleSeenEpisode([1, 2], 1, true)).toEqual([2, 1]);
    expect(toggleSeenEpisode([1, 2], 3, true)).toEqual([1, 2, 3]);
    expect(toggleSeenEpisode([1, 2], 1, false)).toEqual([2]);
  });

  it("keeps a card's episode number only when it is a positive integer", () => {
    const card = {
      title: "특집",
      reason: "",
      members: [],
      searchUrl: "https://www.youtube.com/results?search_query=x",
      video: null,
    };

    expect(
      parseRecommendationCards([{ ...card, episode: 250 }])
    ).not.toBeNull();
    expect(parseRecommendationCards([{ ...card, episode: "250" }])).toBeNull();
    expect(parseRecommendationCards([{ ...card, episode: 0 }])).toBeNull();
  });
});
