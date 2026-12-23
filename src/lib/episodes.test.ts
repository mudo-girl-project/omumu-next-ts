import { describe, expect, it } from "vitest";
import {
  CATALOG,
  episodes,
  findByQuery,
  findRelated,
  getEpisode,
  parseSeen,
  pickRandom,
} from "./episodes";

describe("episode data", () => {
  it("holds 563 numbered episodes with safe video ids", () => {
    expect(episodes).toHaveLength(563);

    const ids = episodes.flatMap((episode) => episode.videoIds);

    episodes.forEach((episode, index) => {
      expect(episode.no).toBe(index + 1);
      expect(episode.title.trim()).not.toBe("");
      expect(episode.airDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(episode.synopsis.trim()).not.toBe("");
    });
    // ID 는 유튜브 주소와 썸네일 주소에 그대로 들어간다.
    expect(ids.every((id) => /^[\w-]{11}$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("getEpisode", () => {
  it.each([0, 564, 1.5, "1", null, undefined])("rejects %j", (no) => {
    expect(getEpisode(no)).toBeNull();
  });

  it("finds an episode by its number", () => {
    expect(getEpisode(250)?.title).toBe("무한상사 야유회");
  });
});

describe("CATALOG", () => {
  it("has one line per episode and marks the ones without a video", () => {
    const lines = CATALOG.split("\n");
    const without = episodes.filter((episode) => !episode.videoIds.length);

    expect(lines).toHaveLength(563);
    expect(lines[249]).toBe("250|무한상사 야유회|2011");
    expect(lines.filter((line) => line.endsWith("|영상없음"))).toHaveLength(
      without.length
    );
  });
});

describe("findRelated", () => {
  it("finds episodes by a word in the title even with a particle attached", () => {
    expect(
      findRelated("텔레파시가 나오는 편")
        .slice(0, 2)
        .map((episode) => episode.title)
    ).toEqual(["텔레파시(1)", "텔레파시(2)"]);
  });

  it("ignores punctuation inside a title", () => {
    // 304회 "못.친.소 페스티벌(1)"
    expect(findRelated("못친소 보고 싶어")[0].title).toContain("못.친.소");
  });

  it("puts an episode known by a nickname first", () => {
    expect(findRelated("토토가 볼래")[0].no).toBe(402);
    expect(findRelated("wm7")[0].no).toBe(207);
  });

  it("returns nothing for a question with no distinguishing word", () => {
    expect(findRelated("무한도전 추천해줘")).toEqual([]);
    expect(findRelated("ㅋㅋ")).toEqual([]);
  });

  it("caps the number of episodes", () => {
    expect(findRelated("가요제", 5)).toHaveLength(5);
  });
});

describe("findByQuery", () => {
  it.each([
    ["무한도전 무한상사 야유회", 250],
    ["무한도전 돈가방을 갖고 튀어라", 110],
    ["무한도전 자유로 가요제 (2013)", 349],
    ["무한도전 여드름 브레이크", 158],
    // 2010년 레슬링 특집(205~215회) 중 영상이 있는 첫 회
    ["무한도전 레슬링 WM7", 207],
  ])("matches the old search query %j to episode %i", (query, no) => {
    expect(findByQuery(query)?.no).toBe(no);
  });

  it.each([
    "무한도전",
    "무한도전 없는 특집 이름",
    "ab",
    // 특집 이름의 일부뿐이라 어느 회차인지 알 수 없다.
    "무한도전 가요제",
    "무한도전 토토가",
    "무한도전 하나마나",
    // 여러 특집이 같이 쓰는 이름이다.
    "무한도전 무한상사",
  ])("returns null for %j instead of guessing", (query) => {
    expect(findByQuery(query)).toBeNull();
  });

  it("only returns episodes that have a video", () => {
    expect(findByQuery("무한도전 텔레파시")?.videoIds.length).toBeGreaterThan(
      0
    );
  });
});

describe("parseSeen", () => {
  it("keeps known episode numbers once and drops everything else", () => {
    expect(parseSeen([250, 250, 0, 564, "1", null, 1.5, 3])).toEqual([250, 3]);
    expect(parseSeen("250")).toEqual([]);
    expect(parseSeen(undefined)).toEqual([]);
  });

  it("keeps only the latest 200", () => {
    const all = Array.from({ length: 300 }, (_, index) => index + 1);

    expect(parseSeen(all)).toEqual(all.slice(-200));
  });
});

describe("pickRandom", () => {
  const watchable = episodes.filter((episode) => episode.videoIds.length);

  it("picks only episodes that have a video", () => {
    expect(pickRandom(new Set(), () => 0)).toBe(watchable[0]);
    expect(pickRandom(new Set(), () => 0.999999)).toBe(watchable.at(-1));
  });

  it("avoids seen episodes until every one has been seen", () => {
    const first = watchable[0].no;

    expect(pickRandom(new Set([first]), () => 0)).toBe(watchable[1]);
    expect(
      pickRandom(new Set(watchable.map((episode) => episode.no)), () => 0)
    ).toBe(watchable[0]);
  });
});
