"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import VideoCard from "./VideoCard";
import type { RecommendationCard } from "@/lib/chatHistory";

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
}

/** 답변: 글 말풍선 아래에, 찾은 영상의 링크 미리보기가 붙는다. */
export default function ChatMessage({
  message,
  createdAt,
  recommendations,
}: ChatMessageProps) {
  const [copyStatus, setCopyStatus] = useState("");
  const previews = recommendations?.filter((card) => card.video) ?? [];

  return (
    <div className="flex flex-col items-start gap-2">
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
            <VideoCard key={card.video?.id} card={card} index={index} />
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
