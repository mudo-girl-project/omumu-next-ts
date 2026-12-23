import type { CSSProperties } from "react";
import type { RecommendationCard } from "@/lib/chatHistory";

interface VideoCardProps {
  card: RecommendationCard;
  index: number;
}

/** 답변 속 유튜브 링크의 미리보기. 영상을 찾지 못한 추천은 글의 링크만 남는다. */
export default function VideoCard({ card, index }: VideoCardProps) {
  const { video } = card;

  if (!video) {
    return null;
  }

  return (
    <li className="rise" style={{ "--i": index } as CSSProperties}>
      <a
        href={`https://www.youtube.com/watch?v=${video.id}`}
        target="_blank"
        rel="noopener noreferrer"
        className="sticker group bg-paper-light block h-full overflow-hidden rounded-xl"
      >
        <span className="bg-paper-dark relative block aspect-video overflow-hidden">
          {/* 썸네일은 유튜브가 직접 준다. next/image 를 거치면 이미지 최적화 한도만 쓴다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
          />
          {video.duration && (
            <span className="bg-paper text-ink absolute right-2 bottom-2 rounded-full px-2 py-0.5 text-xs">
              {video.duration}
            </span>
          )}
        </span>
        <span className="block p-3">
          <span className="text-ink-dark line-clamp-2 text-base leading-snug font-bold">
            {video.title}
          </span>
          <span className="text-ink-light mt-1 block truncate text-xs">
            {/* 유튜브에서 채널 이름을 받지 못한 영상은 "YouTube"만 적는다. */}
            {video.channel ? `YouTube · ${video.channel}` : "YouTube"}
          </span>
        </span>
        <span className="sr-only"> (새 창에서 열림)</span>
      </a>
    </li>
  );
}
