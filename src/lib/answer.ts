import {
  searchUrl,
  SEARCH_LABEL,
  WATCH_LABEL,
  type RecommendationReply,
} from "./gemini";
import { findVideos } from "./youtube";
import type { RecommendationCard } from "./chatHistory";

export interface Answer {
  response: string;
  reply: string;
  recommendations: RecommendationCard[];
}

/** 추천마다 그 회차의 영상을 붙여 화면에 보낼 답을 만든다. 모델이 고른 답과 바로 뽑은 답이 같이 쓴다. */
export async function toAnswer({
  response,
  reply,
  recommendations,
}: { response: string } & RecommendationReply): Promise<Answer> {
  const videos = await findVideos(
    recommendations.map((item) => item.episode?.videoIds ?? [])
  );
  const cards: RecommendationCard[] = recommendations.map((item, index) => {
    const video = videos[index];

    return {
      title: item.title,
      reason: item.reason,
      members: item.members,
      searchUrl: searchUrl(item.searchQuery),
      // 유튜브에서 제목을 받지 못했으면 회차 제목을 쓴다.
      video: video && { ...video, title: video.title || item.title },
      // "봤어요" 표시가 어느 회차인지 알 수 있게 번호를 함께 보낸다.
      ...(item.episode && { episode: item.episode.no }),
    };
  });

  // 영상을 찾은 추천은 글의 검색 링크도 그 영상으로 바꾼다: 아래 미리보기와 같은 곳을 가리킨다.
  const linked = cards.reduce(
    (text, card) =>
      card.video
        ? text.replace(
            `[${SEARCH_LABEL}](${card.searchUrl})`,
            `[${WATCH_LABEL}](https://www.youtube.com/watch?v=${card.video.id})`
          )
        : text,
    response
  );

  return { response: linked, reply, recommendations: cards };
}
