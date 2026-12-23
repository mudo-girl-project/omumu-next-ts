import type { Video } from "./chatHistory";

const API = "https://www.googleapis.com/youtube/v3";
const TIMEOUT_MS = 4_000;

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

// 회차 하나에서 확인해 볼 영상 수. 앞의 영상이 내려갔으면 다음 것을 쓴다.
const CANDIDATES = 3;

/**
 * 회차마다 후보 영상 ID 묶음을 받아, 지금 볼 수 있는 첫 영상을 하나씩 돌려준다. 결과는 groups 와 같은 순서다.
 * 검색(100 units)을 쓰지 않는다: ID 는 회차 데이터에 있고, 제목·길이만 videos.list(1 unit)로 받는다.
 * 키가 없거나 유튜브가 실패하면 첫 후보를 제목 없이 돌려준다: 썸네일과 링크는 ID 만으로 만들 수 있다.
 */
export async function findVideos(
  groups: string[][]
): Promise<(Video | null)[]> {
  const key = process.env.YOUTUBE_API_KEY;
  const unchecked = () =>
    groups.map((ids) =>
      ids.length ? { id: ids[0], title: "", channel: "", duration: "" } : null
    );
  const wanted = groups.flatMap((ids) => ids.slice(0, CANDIDATES));

  if (!key || wanted.length === 0) return unchecked();

  try {
    const data = await get(
      "videos",
      { part: "snippet,contentDetails", id: wanted.join(",") },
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

    // 삭제·비공개된 영상은 응답에 없다. 후보가 모두 없으면 카드 없이 검색 링크만 남는다.
    return groups.map(
      (ids) =>
        ids
          .slice(0, CANDIDATES)
          .map((id) => byId.get(id))
          .find(Boolean) ?? null
    );
  } catch (error) {
    // 키 오류나 한도 초과(403)를 알 수 있게 남긴다.
    console.error("YouTube 오류:", error);
    return unchecked();
  }
}
