import type { CSSProperties } from "react";

export interface PopularVideo {
  /** 유튜브 영상 ID */
  id: string;
  title: string;
  tag: string;
}

/** 첫 화면의 썸네일 목록. 영상은 서버가 회차 데이터에서 골라 넘긴다 (src/lib/popular.ts). */
export default function PopularVideos({ videos }: { videos: PopularVideo[] }) {
  if (!videos.length) return null;

  return (
    <section aria-labelledby="popular-title" className="mt-12">
      <h2
        id="popular-title"
        className="font-display text-ink-dark mb-4 text-xl"
      >
        많이 찾는 편
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {videos.map((video, index) => (
          <li
            key={video.id}
            className="rise"
            style={{ "--i": index } as CSSProperties}
          >
            <a
              href={`https://www.youtube.com/watch?v=${video.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="sticker group bg-paper-light block overflow-hidden rounded-xl"
            >
              <span className="bg-paper-dark block aspect-video overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                />
              </span>
              {/* 답변의 링크 미리보기와 같은 짜임: 제목 한 줄, 아래에 작은 보조 글. */}
              <span className="block p-3">
                <span className="text-ink-dark line-clamp-2 text-base leading-snug font-bold">
                  {video.title}
                </span>
                <span className="text-ink-light mt-1 block text-xs">
                  {video.tag}
                </span>
              </span>
              <span className="sr-only"> (새 창에서 열림)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
