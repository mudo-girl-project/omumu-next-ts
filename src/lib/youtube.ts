import type { Video } from "./chatHistory";

const API = "https://www.googleapis.com/youtube/v3";
const TIMEOUT_MS = 4_000;

// shortcut: 인스턴스 메모리 캐시라 서버가 다시 뜨면 비워진다, 하루 한도(검색 약 100회)에 걸리면 외부 저장소로 옮긴다.
const cache = new Map<string, string>();

/** "PT1H15M38S" → "1시간 15분" */
export function formatDuration(iso: string): string {
  const [, h, m, s] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso) ?? [];

  if (h) return m ? `${h}시간 ${m}분` : `${h}시간`;
  if (m) return `${m}분`;
  return s ? `${s}초` : "";
}

async function get(path: string, params: Record<string, string>, key: string) {
  const response = await fetch(
    `${API}/${path}?${new URLSearchParams(params)}`,
    {
      // 키를 주소가 아니라 헤더로 보내 로그에 남지 않게 한다.
      headers: { "X-Goog-Api-Key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }
  );

  if (!response.ok) {
    throw new Error(`YouTube ${path} ${response.status}`);
  }

  return response.json();
}

async function searchVideoId(
  query: string,
  key: string
): Promise<string | null> {
  const cached = cache.get(query);

  if (cached) return cached;

  const data = await get(
    "search",
    {
      part: "id",
      type: "video",
      maxResults: "1",
      videoEmbeddable: "true",
      regionCode: "KR",
      relevanceLanguage: "ko",
      q: query,
    },
    key
  );
  const id: unknown = data?.items?.[0]?.id?.videoId;

  if (typeof id !== "string") return null;

  cache.set(query, id);
  return id;
}

/**
 * 검색어마다 실제 영상을 하나씩 찾는다. 결과는 queries 와 같은 순서이고, 못 찾으면 null.
 * 키가 없거나 유튜브가 실패해도 예외를 던지지 않는다: 추천 글은 영상 없이도 쓸 수 있다.
 */
export async function findVideos(queries: string[]): Promise<(Video | null)[]> {
  const key = process.env.YOUTUBE_API_KEY;

  if (!key || queries.length === 0) return queries.map(() => null);

  try {
    const ids = await Promise.all(
      queries.map((query) =>
        searchVideoId(query, key).catch((error) => {
          // 키 오류나 한도 초과(403)를 알 수 있게 남긴다.
          console.error("YouTube 검색 오류:", error);
          return null;
        })
      )
    );
    const found = [...new Set(ids.filter((id): id is string => id !== null))];

    if (found.length === 0) return queries.map(() => null);

    // 검색 결과의 제목은 HTML 이스케이프돼 있어, 제목·길이는 videos 에서 한 번에 받는다.
    const data = await get(
      "videos",
      { part: "snippet,contentDetails", id: found.join(",") },
      key
    );
    const byId = new Map<string, Video>();

    for (const item of Array.isArray(data?.items) ? data.items : []) {
      if (
        typeof item?.id === "string" &&
        typeof item.snippet?.title === "string" &&
        typeof item.snippet?.channelTitle === "string"
      ) {
        byId.set(item.id, {
          id: item.id,
          title: item.snippet.title,
          channel: item.snippet.channelTitle,
          duration: formatDuration(String(item.contentDetails?.duration ?? "")),
        });
      }
    }

    return ids.map((id, index) => {
      const video = id ? byId.get(id) : undefined;

      // 삭제·비공개된 영상은 다음 요청에서 다시 찾도록 캐시에서 지운다.
      if (id && !video) cache.delete(queries[index]);

      // 두 검색어가 같은 영상을 찾으면 같은 카드가 두 장 나오므로 처음 것만 쓴다.
      return (ids.indexOf(id) === index && video) || null;
    });
  } catch (error) {
    console.error("YouTube 오류:", error);
    return queries.map(() => null);
  }
}
