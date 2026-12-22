import type { CSSProperties } from "react";

// shortcut: 영상 ID 를 손으로 적어 둔 목록이라 영상이 내려가면 썸네일이 깨진다, 깨지면 ID 를 바꾸거나 서버에서 찾도록 옮긴다.
const videos = [
  { id: "Bt5RoYOrkmY", title: "돈가방을 갖고 튀어라", tag: "추격전" },
  { id: "9WCxQtu8IA8", title: "무한상사", tag: "콩트" },
  { id: "FP2-1DjWbLs", title: "여드름 브레이크", tag: "추격전" },
  { id: "HO0AyUK-ASM", title: "명수는 12살", tag: "콩트" },
  { id: "HbfQ6CsFfHQ", title: "자유로 가요제", tag: "가요제" },
  { id: "UzH_L0wX5FE", title: "정총무가 쏜다", tag: "먹방" },
  { id: "o5kiHaK7sPw", title: "토토가", tag: "가요제" },
  { id: "HRLTGcKCG0Y", title: "텔레파시 특집", tag: "감동" },
];

export default function PopularVideos() {
  return (
    <section aria-labelledby="popular-title" className="mt-12">
      <h2
        id="popular-title"
        className="font-display text-ink-dark mb-4 text-2xl sm:text-3xl"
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
              className="sticker group bg-paper-light focus-visible:ring-accent block overflow-hidden rounded-xl focus-visible:ring-4 focus-visible:outline-none"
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
              <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                <span className="text-ink-dark truncate text-sm font-bold">
                  {video.title}
                </span>
                <span className="bg-paper text-ink shrink-0 rounded-full px-2 py-0.5 text-xs">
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
