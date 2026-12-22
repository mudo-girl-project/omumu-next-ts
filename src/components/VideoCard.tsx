"use client";

import { useState } from "react";
import type { RecommendationCard } from "@/lib/chatHistory";

// 컴포넌트 밖에 둔다: 안에서 만들면 리렌더마다 다시 불려 재생 중에 포커스를 빼앗는다.
const focusFrame = (frame: HTMLIFrameElement | null) => frame?.focus();

interface VideoCardProps {
  card: RecommendationCard;
  index: number;
}

export default function VideoCard({ card, index }: VideoCardProps) {
  const [playing, setPlaying] = useState(false);
  const { video } = card;

  return (
    <article className="border-paper-dark bg-paper-light flex flex-col overflow-hidden rounded-2xl border">
      {video && (
        <div className="bg-ink-dark relative aspect-video">
          {playing ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1`}
              title={video.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              // 사라진 재생 버튼 대신 플레이어가 키보드 포커스를 받는다.
              ref={focusFrame}
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`${card.title} 재생`}
              className="group absolute inset-0 focus-visible:outline-none"
            >
              {/* 썸네일은 유튜브가 직접 준다. next/image 를 거치면 이미지 최적화 한도만 쓴다. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span className="bg-accent text-ink-dark absolute top-1/2 left-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-110 motion-reduce:transition-none">
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  className="ml-1 h-6 w-6"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              {/* 포커스 표시는 썸네일 위에 그린다: 버튼 자신의 안쪽 링은 이미지에 가린다. */}
              <span className="ring-accent pointer-events-none absolute inset-0 ring-inset group-focus-visible:ring-4" />
              {video.duration && (
                <span className="bg-ink-dark text-paper-light absolute right-2 bottom-2 rounded px-1.5 py-0.5 text-xs font-medium">
                  {video.duration}
                </span>
              )}
            </button>
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-ink-dark flex items-start gap-2 text-base leading-snug font-bold">
          <span
            aria-hidden="true"
            className="bg-accent mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm"
          >
            {index + 1}
          </span>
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
          <ul aria-label="출연" className="flex flex-wrap gap-1">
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
        <a
          href={
            video
              ? `https://www.youtube.com/watch?v=${video.id}`
              : card.searchUrl
          }
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink hover:text-ink-dark focus-visible:ring-ink mt-auto inline-flex min-h-11 items-center self-start rounded text-sm font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {video ? "유튜브에서 열기" : "유튜브에서 찾아보기"}
          <span className="sr-only"> (새 창에서 열림)</span>
        </a>
      </div>
    </article>
  );
}
