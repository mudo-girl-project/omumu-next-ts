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

export async function copyChatMessage(
  message: string,
  writeText: (text: string) => Promise<void>
): Promise<string> {
  try {
    await writeText(message);
    return "답변을 복사했어요.";
  } catch {
    return "복사하지 못했어요.";
  }
}

interface ChatMessageProps {
  message: string;
  isUser: boolean;
  isLoading?: boolean;
  createdAt?: number;
  /** 있으면 마크다운 대신 한마디 답과 영상 카드로 그린다. */
  reply?: string;
  recommendations?: RecommendationCard[];
}

export default function ChatMessage({
  message,
  isUser,
  isLoading,
  createdAt,
  reply,
  recommendations,
}: ChatMessageProps) {
  const cards = !isUser && !isLoading && recommendations?.length;

  const [copyStatus, setCopyStatus] = useState("");
  const time =
    typeof createdAt === "number" ? timeFormatter.format(createdAt) : null;

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4`}>
      <div
        className={
          cards
            ? "w-full"
            : `max-w-[80%] rounded-2xl px-4 py-3 ${
                isUser
                  ? "bg-accent text-ink-dark rounded-br-md"
                  : "bg-paper-dark text-ink-dark rounded-bl-md"
              }`
        }
      >
        <span className="sr-only">{isUser ? "사용자:" : "오무무:"}</span>
        {isLoading ? (
          <div
            className="flex items-center gap-2"
            role="status"
            aria-live="polite"
          >
            <span className="text-ink animate-pulse text-sm motion-reduce:animate-none">
              볼 만한 편을 고르고 있어요
            </span>
          </div>
        ) : isUser ? (
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {message}
          </div>
        ) : cards ? (
          <>
            {reply && (
              <p className="text-ink-dark mb-3 text-base leading-relaxed font-medium">
                {reply}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {recommendations.map((card, index) => (
                <VideoCard key={index} card={card} index={index} />
              ))}
            </div>
          </>
        ) : (
          <div className="text-ink-dark text-sm leading-relaxed">
            <ReactMarkdown
              remarkPlugins={[remarkBreaks]}
              components={{
                // 제목 스타일링
                h1: ({ children }) => (
                  <h1 className="text-ink-dark mt-3 mb-2 text-base font-bold">
                    {children}
                  </h1>
                ),
                h2: ({ children }) => (
                  <h2 className="text-ink-dark mt-2 mb-1.5 text-sm font-bold">
                    {children}
                  </h2>
                ),
                h3: ({ children }) => (
                  <h3 className="text-ink-dark mt-4 mb-1 text-sm font-semibold">
                    {children}
                  </h3>
                ),
                // 단락
                p: ({ children }) => (
                  <p className="mb-2 last:mb-0">{children}</p>
                ),
                // 강조 (굵은 글씨)
                strong: ({ children }) => (
                  <strong className="text-ink font-bold">{children}</strong>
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
                hr: () => <hr className="border-ink-light/30 my-3" />,
                // 코드 (인라인)
                code: ({ children }) => (
                  <code className="bg-ink-light/20 rounded px-1 py-0.5 font-mono text-xs">
                    {children}
                  </code>
                ),
                // 링크
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink hover:text-ink-dark focus-visible:ring-ink rounded underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    {children}
                    <span className="sr-only"> (새 창에서 열림)</span>
                  </a>
                ),
                // 인용구
                blockquote: ({ children }) => (
                  <blockquote className="border-ink-light/50 my-2 border-l-4 pl-3 italic">
                    {children}
                  </blockquote>
                ),
              }}
            >
              {message}
            </ReactMarkdown>
          </div>
        )}
        {!isLoading && (
          <div className="mt-1 flex min-h-5 items-center justify-end gap-3 text-xs">
            {!isUser && (
              <button
                type="button"
                onClick={async () =>
                  setCopyStatus(
                    await copyChatMessage(message, (text) =>
                      navigator.clipboard.writeText(text)
                    )
                  )
                }
                className="text-ink hover:text-ink-dark focus-visible:ring-ink -mr-2 inline-flex min-h-11 items-center rounded px-2 underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                답변 복사
              </button>
            )}
            {typeof createdAt === "number" && time && (
              <time
                dateTime={new Date(createdAt).toISOString()}
                className={isUser ? "text-ink-dark" : "text-ink"}
              >
                {time}
              </time>
            )}
          </div>
        )}
        <span aria-live="polite" className="sr-only">
          {copyStatus}
        </span>
      </div>
    </div>
  );
}
