// 서버 전용: 241KB 데이터라 클라이언트 컴포넌트에서 불러오지 않는다.
import data from "@/data/episodes.json";

export interface Episode {
  no: number;
  title: string;
  airDate: string;
  duration: string;
  synopsis: string;
  /** 앞에 있을수록 본편에 가까운 영상이다 (src/data/README.md). */
  videoIds: string[];
}

export const episodes: Episode[] = data;

export function getEpisode(no: unknown): Episode | null {
  return (
    (typeof no === "number" && Number.isInteger(no) && episodes[no - 1]) || null
  );
}

/** 모델에게 주는 전체 목록. 줄거리를 빼서 요청마다 보내도 될 만큼 작다. */
export const CATALOG = episodes
  .map(
    (episode) =>
      `${episode.no}|${episode.title}|${episode.airDate.slice(0, 4)}${
        episode.videoIds.length ? "" : "|영상없음"
      }`
  )
  .join("\n");

// 거의 모든 질문에 들어 있어 회차를 가려내지 못하는 말
const STOPWORDS = new Set([
  "무한도전",
  "무도",
  "추천",
  "추천해줘",
  "추천해",
  "에피소드",
  "영상",
  "특집",
  "아무거나",
  "알려줘",
  "보기",
  "좋은",
  "나오는",
  "먹으면서",
]);

// 방송 제목과 다르게 불리는 이름. 목록의 제목·줄거리만으로는 찾을 수 없는 것만 적는다.
export const ALIASES: [name: string, no: number][] = [
  // 402회 "토요일 토요일은 가수다(1)"
  ["토토가", 402],
  // 110회 "돈 가방을 갖고 튀어라(1)"
  ["돈갖튀", 110],
  // 207회 "시크릿 바캉스(1)/레슬링(3)": 레슬링 특집 중 영상이 있는 첫 회
  ["WM7", 207],
];

/**
 * 질문에 나온 말이 제목·줄거리에 있는 회차를 찾는다. 모델에게 줄거리를 골라 주는 용도다.
 * shortcut: 글자 일치만 본다("웃긴 편" 같은 분위기 질문은 못 찾는다), 정확도가 문제면 임베딩 검색으로 바꾼다.
 */
export function findRelated(text: string, limit = 20): Episode[] {
  const words = (text.match(/[가-힣a-zA-Z0-9]{2,}/g) ?? []).filter(
    (word) => !STOPWORDS.has(word)
  );

  const named = new Set(
    ALIASES.filter(([name]) =>
      text.toUpperCase().includes(name.toUpperCase())
    ).map(([, no]) => no)
  );

  if (!words.length && !named.size) return [];

  return episodes
    .map((episode) => {
      // "못.친.소 페스티벌"처럼 제목에 낀 문장부호는 빼고 본다.
      const title = episode.title.replace(/[^가-힣a-zA-Z0-9]/g, "");
      const body = episode.synopsis.replace(/\s/g, "");
      // 별칭으로 부른 회차는 맨 앞에 둔다.
      let score = named.has(episode.no) ? 1000 : 0;

      for (const word of words) {
        // "박명수가"처럼 조사가 붙은 말은 뒤에서 두 글자까지 떼어 본다.
        for (let cut = 0; cut <= 2 && word.length - cut >= 2; cut++) {
          const stem = word.slice(0, word.length - cut);

          if (title.includes(stem)) {
            score += stem.length * 2;
            break;
          }

          if (body.includes(stem)) {
            score += stem.length;
            break;
          }
        }
      }

      return { episode, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ episode }) => episode);
}

const squash = (value: string) =>
  value
    .replace(/무한도전/g, "")
    // "(1)", "(2011)" 같은 편 번호·연도
    .replace(/\(\d+\)/g, "")
    .replace(/[^가-힣a-zA-Z0-9]/g, "");

// 회차 제목을 특집 단위로 나눠 둔다: "신 해님달님(2)/300회 특집 쉼표(2)" → ["신해님달님", "300회특집쉼표"]
// 앞에 연도가 붙은 이름("2013 자유로 가요제")은 연도를 뗀 이름으로도 찾는다.
// 연도를 떼면 "가요제"만 남는 이름("2015 무한도전 가요제")은 어느 해인지 알 수 없어 뺀다.
const TITLE_PARTS = episodes.map((episode) =>
  episode.title
    .split("/")
    .map(squash)
    .flatMap((part) => {
      const bare = part.replace(/^20\d\d/, "");

      return bare.length >= 4 ? [part, bare] : [part];
    })
    .filter((part) => part.length >= 3)
);

// 같은 이름이 이만큼 넘게 떨어진 회차에 다시 나오면 서로 다른 특집으로 본다 ("레슬링": 96회와 207회).
const SAME_RUN = 12;

/**
 * 예전 답변의 검색어("무한도전 무한상사 야유회")에 해당하는 회차를 찾는다. 영상이 있는 회차만 돌려준다.
 * 특집 이름이 통째로 검색어에 들어 있을 때만 맞는 것으로 친다. "가요제", "토토가"처럼 이름의 일부만 있거나
 * "무한상사", "레슬링"처럼 여러 특집이 같이 쓰는 이름은 어느 회차인지 알 수 없어 붙이지 않는다.
 */
export function findByQuery(query: string): Episode | null {
  const wanted = squash(query);
  let matches: Episode[] = [];
  let bestLength = 0;

  if (wanted.length < 3) return null;

  episodes.forEach((episode, index) => {
    const length = Math.max(
      0,
      ...TITLE_PARTS[index]
        .filter((part) => wanted.includes(part))
        .map((part) => part.length)
    );

    if (length > bestLength) {
      matches = [episode];
      bestLength = length;
    } else if (length && length === bestLength) {
      matches.push(episode);
    }
  });

  if (
    !matches.length ||
    matches[matches.length - 1].no - matches[0].no > SAME_RUN
  ) {
    return null;
  }

  // 여러 편 중 영상이 있는 가장 앞 회차
  return matches.find((episode) => episode.videoIds.length) ?? null;
}

/** 사용자가 봤다고 표시한 회차 번호 목록. 추천을 돕는 참고 값이라, 틀린 항목은 버리고 최근 200개만 쓴다. */
export function parseSeen(value: unknown): number[] {
  if (!Array.isArray(value)) return [];

  return [...new Set(value.filter((no) => getEpisode(no)) as number[])].slice(
    -200
  );
}

/** 영상이 있는 회차 중 하나를 고른다. 본 회차는 피하고, 다 봤으면 전체에서 고른다. */
export function pickRandom(
  seen: Set<number> = new Set(),
  random: () => number = Math.random
): Episode {
  const watchable = episodes.filter((episode) => episode.videoIds.length);
  const fresh = watchable.filter((episode) => !seen.has(episode.no));
  const pool = fresh.length ? fresh : watchable;

  return pool[Math.floor(random() * pool.length)];
}
