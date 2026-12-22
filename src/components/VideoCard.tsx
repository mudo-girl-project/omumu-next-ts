import type { CSSProperties } from "react";
import type { RecommendationCard } from "@/lib/chatHistory";

interface VideoCardProps {
  card: RecommendationCard;
  index: number;
}

export default function VideoCard({ card, index }: VideoCardProps) {
  const { video } = card;
  const href = video
    ? `https://www.youtube.com/watch?v=${video.id}`
    : card.searchUrl;

  return (
    <article
      className="rise sticker bg-paper-light flex flex-col overflow-hidden rounded-xl"
      style={{ "--i": index } as CSSProperties}
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${card.title}, ${video ? "유튜브에서 보기" : "유튜브에서 찾아보기"} (새 창에서 열림)`}
        className="group bg-paper-dark relative block aspect-video overflow-hidden focus-visible:outline-none"
      >
        {video ? (
          // 썸네일은 유튜브가 직접 준다. next/image 를 거치면 이미지 최적화 한도만 쓴다.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
          />
        ) : (
          <span className="bg-accent text-on-accent font-display flex h-full w-full items-center justify-center text-xl">
            유튜브에서 찾아보기 →
          </span>
        )}
        <span
          aria-hidden="true"
          className="bg-accent text-on-accent border-line font-display absolute top-2 left-2 flex h-9 min-w-9 -rotate-6 items-center justify-center rounded-md border-2 px-1 text-lg"
        >
          {index + 1}
        </span>
        {video?.duration && (
          <span className="bg-paper text-ink absolute right-2 bottom-2 rounded px-1.5 py-0.5 text-xs font-medium">
            {video.duration}
          </span>
        )}
        {/* 포커스 표시는 썸네일 위에 그린다: 링크 자신의 안쪽 링은 이미지에 가린다. */}
        <span
          className={`pointer-events-none absolute inset-0 ring-inset group-focus-visible:ring-4 ${
            // 영상이 없으면 바탕이 노랑이라 노란 링이 보이지 않는다.
            video ? "ring-accent" : "ring-on-accent"
          }`}
        />
      </a>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-ink-dark text-lg leading-snug font-bold">
          {card.title}
        </h3>
        {video && (
          <p className="text-ink-light line-clamp-1 text-xs">
            {video.channel} · {video.title}
          </p>
        )}
        {card.reason && (
          <p className="text-ink text-sm leading-relaxed">{card.reason}</p>
        )}
        {card.members.length > 0 && (
          <ul aria-label="출연" className="mt-auto flex flex-wrap gap-1 pt-1">
            {card.members.map((member) => (
              <li
                key={member}
                className="bg-paper text-ink rounded-full px-2 py-0.5 text-xs"
              >
                {member}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
