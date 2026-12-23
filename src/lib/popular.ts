// 서버 전용: 회차 데이터를 읽는다.
import type { PopularVideo } from "@/components/PopularVideos";
import { getEpisode } from "./episodes";

// 첫 화면에 깔아 두는 편. 어느 편인지만 손으로 고르고, 영상은 회차 데이터에서 가져온다.
const picks = [
  { no: 110, title: "돈가방을 갖고 튀어라", tag: "추격전" },
  { no: 284, title: "무한상사", tag: "콩트" },
  { no: 158, title: "여드름 브레이크", tag: "추격전" },
  { no: 278, title: "명수는 12살", tag: "콩트" },
  { no: 349, title: "자유로 가요제", tag: "가요제" },
  { no: 231, title: "정총무가 쏜다", tag: "먹방" },
  // 토토가는 공연 회차(410·411회)에 공식 영상이 없어 넣지 않았다.
  { no: 138, title: "봅슬레이", tag: "도전" },
  { no: 220, title: "텔레파시 특집", tag: "감동" },
];

/** 영상이 없는 회차는 빠진다. */
export const popularVideos: PopularVideo[] = picks.flatMap((pick) => {
  const id = getEpisode(pick.no)?.videoIds[0];

  return id ? [{ id, title: pick.title, tag: pick.tag }] : [];
});
