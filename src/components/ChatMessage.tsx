"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import VideoCard from "./VideoCard";
import {
  extractSearchLinks,
  type RecommendationCard,
  type Video,
} from "@/lib/chatHistory";

const timeFormatter = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
});

/** 내 말과 답 아래에 같은 모양으로 붙는 시각. */
export function MessageTime({ createdAt }: { createdAt?: number }) {
  if (typeof createdAt !== "number") {
    return null;
  }

  return (
    <time
      dateTime={new Date(createdAt).toISOString()}
      className="text-ink-light text-xs"
    >
      {timeFormatter.format(createdAt)}
    </time>
  );
}

export async function copyChatMessage(
  message: string,
  writeText: (text: string) => Promise<void>
): Promise<string> {
  try {
    await writeText(message);
    return "답변을 복사했어요";
  } catch {
    return "복사하지 못했어요";
  }
}

interface ChatMessageProps {
  /** 마크다운 전문. 그대로 보여 주고 복사에도 쓴다. */
  message: string;
  createdAt?: number;
  recommendations?: RecommendationCard[];
  /** 영상 정보 없이 저장된 예전 답변이 화면에 들어와 영상을 찾았을 때 불린다. */
  onPreviews?: (cards: RecommendationCard[]) => void;
  /** "봤어요"로 표시한 회차 번호 */
  seen?: number[];
  onSeen?: (episode: number, seen: boolean) => void;
}

/** 답변: 글 말풍선 아래에, 찾은 영상의 링크 미리보기가 붙는다. */
export default function ChatMessage({
  message,
  createdAt,
  recommendations,
  onPreviews,
  seen = [],
  onSeen,
}: ChatMessageProps) {
  const [copyStatus, setCopyStatus] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  // 부모가 매번 새 함수를 넘겨도 관찰을 다시 걸지 않는다.
  const onPreviewsRef = useRef(onPreviews);

  useEffect(() => {
    onPreviewsRef.current = onPreviews;
  });

  useEffect(() => {
    // 영상 정보가 이미 저장된 답변(없음 포함)은 다시 찾지 않는다.
    const links = recommendations ? [] : extractSearchLinks(message);
    const root = rootRef.current;

    if (!links.length || !root || !("IntersectionObserver" in window)) {
      return;
    }

    let dwell: ReturnType<typeof setTimeout> | undefined;

    // 화면에 들어와 잠깐 머문 답변만, 한 번만 찾는다. 보이지 않는 답변에는 요청을 쓰지 않는다.
    const lookUp = () => {
      observer.disconnect();
      fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queries: links.map((link) => link.query) }),
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { videos?: (Video | null)[] } | null) => {
          const videos = data?.videos;

          // 하나도 못 찾았으면 저장하지 않는다: 일시적 실패가 굳지 않게 한다.
          if (!Array.isArray(videos) || !videos.some(Boolean)) {
            return;
          }

          onPreviewsRef.current?.(
            links.map((link, index) => ({
              title: link.title || link.query,
              reason: "",
              members: [],
              searchUrl: link.searchUrl,
              video: videos[index] ?? null,
            }))
          );
        })
        .catch(() => {
          // 미리보기는 덤이다. 실패해도 글의 링크는 그대로 쓸 수 있다.
        });
    };
    const observer = new IntersectionObserver(
      (entries) => {
        clearTimeout(dwell);

        // 스크롤하며 스쳐 지나간 답변은 찾지 않는다. 밀려서 한꺼번에 오면 마지막 상태만 본다.
        if (entries.at(-1)?.isIntersecting) {
          dwell = setTimeout(lookUp, 500);
        }
      },
      // 위의 머리글과 아래 입력창에 가린 부분은 보이는 것으로 치지 않는다.
      { rootMargin: "-96px 0px -160px 0px" }
    );

    observer.observe(root);

    return () => {
      clearTimeout(dwell);
      observer.disconnect();
    };
  }, [message, recommendations]);
  const previews = recommendations?.filter((card) => card.video) ?? [];

  return (
    <div ref={rootRef} className="flex flex-col items-start gap-2">
      <div className="bg-paper-light text-ink max-w-full rounded-xl px-4 py-3 text-base leading-relaxed break-words sm:max-w-[85%]">
        <ReactMarkdown
          remarkPlugins={[remarkBreaks]}
          // 모델이 쓴 글이라 이미지는 그리지 않는다: 열기만 해도 바깥 주소로 요청이 나간다.
          disallowedElements={["img"]}
          components={{
            // 제목 스타일링
            h1: ({ children }) => (
              <h1 className="text-ink-dark mt-3 mb-1 font-bold">{children}</h1>
            ),
            h2: ({ children }) => (
              <h2 className="text-ink-dark mt-3 mb-1 font-bold">{children}</h2>
            ),
            h3: ({ children }) => (
              <h3 className="text-ink-dark mt-3 mb-1 font-bold">{children}</h3>
            ),
            // 단락
            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
            // 강조 (굵은 글씨)
            strong: ({ children }) => (
              <strong className="text-ink-dark font-bold">{children}</strong>
            ),
            // 기울임
            em: ({ children }) => <em className="italic">{children}</em>,
            // 리스트
            ul: ({ children }) => (
              <ul className="mb-2 list-inside list-disc space-y-1">
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol className="mb-2 list-inside list-decimal space-y-1">
                {children}
              </ol>
            ),
            li: ({ children }) => <li>{children}</li>,
            // 수평선
            hr: () => <hr className="border-paper-dark my-3" />,
            // 코드 (인라인)
            code: ({ children }) => (
              <code className="bg-paper-dark rounded-full px-2 py-0.5 font-mono text-xs">
                {children}
              </code>
            ),
            // 링크
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-accent-light underline underline-offset-4"
              >
                {children}
                <span className="sr-only"> (새 창에서 열림)</span>
              </a>
            ),
            // 인용구
            blockquote: ({ children }) => (
              <blockquote className="border-paper-dark my-2 border-l-4 pl-3">
                {children}
              </blockquote>
            ),
          }}
        >
          {message}
        </ReactMarkdown>
      </div>
      {previews.length > 0 && (
        <ul
          aria-label="추천 영상"
          className="grid w-full grid-cols-2 gap-3 pt-1 sm:grid-cols-3"
        >
          {previews.map((card, index) => (
            <VideoCard
              key={card.video?.id}
              card={card}
              index={index}
              seen={card.episode !== undefined && seen.includes(card.episode)}
              onSeen={onSeen}
            />
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1">
        <MessageTime createdAt={createdAt} />
        <button
          type="button"
          aria-label="답변 복사"
          title="답변 복사"
          onClick={async () =>
            setCopyStatus(
              await copyChatMessage(message, (text) =>
                navigator.clipboard.writeText(text)
              )
            )
          }
          className="icon-btn"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
        </button>
        <span role="status" className="text-ink-light text-xs">
          {copyStatus}
        </span>
      </div>
    </div>
  );
}
