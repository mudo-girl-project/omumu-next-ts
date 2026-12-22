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
  /** 마크다운 전문. 복사에 쓰고, 카드가 없는 예전 답변은 이것을 그대로 보여 준다. */
  message: string;
  createdAt?: number;
  reply?: string;
  recommendations?: RecommendationCard[];
}

/** 질문 하나에 대한 답변: 한마디 답과 영상 카드, 또는 예전 형식의 글. */
export default function ChatMessage({
  message,
  createdAt,
  reply,
  recommendations,
}: ChatMessageProps) {
  const [copyStatus, setCopyStatus] = useState("");
  const time =
    typeof createdAt === "number" ? timeFormatter.format(createdAt) : null;

  return (
    <div>
      {recommendations?.length ? (
        <>
          {reply && (
            <p className="text-ink mb-4 text-base leading-relaxed">{reply}</p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommendations.map((card, index) => (
              <VideoCard key={index} card={card} index={index} />
            ))}
          </div>
        </>
      ) : (
        <div className="border-ink-dark bg-paper-light text-ink-dark rounded-xl border-2 p-4 text-sm leading-relaxed">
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
              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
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
      <div className="text-ink-light mt-2 flex items-center justify-end gap-2 text-xs">
        <button
          type="button"
          onClick={async () =>
            setCopyStatus(
              await copyChatMessage(message, (text) =>
                navigator.clipboard.writeText(text)
              )
            )
          }
          className="hover:text-ink-dark focus-visible:ring-ink inline-flex min-h-11 items-center rounded px-2 underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          답변 복사
        </button>
        {typeof createdAt === "number" && time && (
          <time dateTime={new Date(createdAt).toISOString()}>{time}</time>
        )}
      </div>
      <span aria-live="polite" className="sr-only">
        {copyStatus}
      </span>
    </div>
  );
}
