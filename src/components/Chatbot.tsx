"use client";

import { useState, useRef, useEffect } from "react";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import ChatWelcome from "./ChatWelcome";
import PopularVideos from "./PopularVideos";
import {
  CHAT_HISTORY_KEY,
  limitChatHistory,
  parseChatHistory,
  serializeChatHistory,
  parseRecommendationCards,
  type ChatHistoryMessage,
} from "@/lib/chatHistory";

type Reply = Pick<ChatHistoryMessage, "content" | "reply" | "recommendations">;

// 서버로 보내는 이전 대화 수 (route.ts 의 MAX_HISTORY_TURNS 와 같다)
const HISTORY_TURNS = 10;

export async function requestChatReply(
  message: string,
  history: ChatHistoryMessage[] = [],
  fetcher: typeof fetch = fetch
): Promise<Reply> {
  const response = await fetcher("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message,
      history: history
        .slice(-HISTORY_TURNS)
        .map(({ isUser, content }) => ({ isUser, content })),
    }),
  });
  const data: unknown = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data === "object" &&
        data !== null &&
        "error" in data &&
        typeof data.error === "string"
        ? data.error
        : "답변을 불러오지 못했어요."
    );
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !("response" in data) ||
    typeof data.response !== "string"
  ) {
    throw new Error("답변을 읽지 못했어요.");
  }

  // 카드 정보가 없거나 모양이 틀리면 글(마크다운)만으로 보여 준다.
  const recommendations =
    "recommendations" in data
      ? parseRecommendationCards(data.recommendations)
      : null;

  return {
    content: data.response,
    ...(recommendations &&
      "reply" in data &&
      typeof data.reply === "string" && { reply: data.reply, recommendations }),
  };
}

export function getScrollBehavior(
  prefersReducedMotion: boolean
): ScrollBehavior {
  return prefersReducedMotion ? "auto" : "smooth";
}

interface Turn {
  question: ChatHistoryMessage;
  answer?: ChatHistoryMessage;
}

/** 저장된 메시지 목록을 질문-답 묶음으로 바꾼다. 최근 것이 먼저다. */
export function toTurns(messages: ChatHistoryMessage[]): Turn[] {
  const turns: Turn[] = [];

  for (const message of messages) {
    if (message.isUser) {
      turns.push({ question: message });
    } else if (turns.length && !turns[turns.length - 1].answer) {
      turns[turns.length - 1].answer = message;
    }
  }

  return turns.reverse();
}

function Skeleton() {
  return (
    <div>
      <p className="text-ink mb-4 text-base">볼 만한 편을 고르고 있어요</p>
      <div
        aria-hidden="true"
        className="grid animate-pulse gap-4 motion-reduce:animate-none sm:grid-cols-2 lg:grid-cols-3"
      >
        {[0, 1].map((key) => (
          <div
            key={key}
            className="border-paper-dark overflow-hidden rounded-xl border-2"
          >
            <div className="bg-paper-dark aspect-video" />
            <div className="space-y-2 p-4">
              <div className="bg-paper-dark h-5 w-2/3 rounded" />
              <div className="bg-paper-dark h-3 w-full rounded" />
              <div className="bg-paper-dark h-3 w-4/5 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Chatbot() {
  const [messages, setMessages] = useState<ChatHistoryMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [historyReady, setHistoryReady] = useState(false);
  // 스크린리더용 안내. 이번에 찾은 것만 알린다: 저장된 기록을 불러올 때는 비워 둔다.
  const [status, setStatus] = useState("");
  const resultsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const history = parseChatHistory(
        window.localStorage.getItem(CHAT_HISTORY_KEY)
      );

      if (history?.length) {
        setMessages(history);
      }
    } catch {
      // Start fresh when browser storage is unavailable.
    } finally {
      setHistoryReady(true);
    }
  }, []);

  useEffect(() => {
    if (!historyReady) {
      return;
    }

    try {
      window.localStorage.setItem(
        CHAT_HISTORY_KEY,
        serializeChatHistory(messages)
      );
    } catch {
      // Keep the current results available even when browser storage is unavailable.
    }
  }, [historyReady, messages]);

  const requestReply = async (
    message: string,
    history: ChatHistoryMessage[]
  ) => {
    setIsLoading(true);
    setFailedMessage(null);
    setStatus("볼 만한 편을 고르고 있어요");

    try {
      const reply = await requestChatReply(message, history);
      const responseCreatedAt = Date.now();

      setStatus(
        reply.recommendations?.length
          ? `추천 ${reply.recommendations.length}개를 찾았어요`
          : "답변이 도착했어요"
      );

      setMessages((prev) =>
        limitChatHistory([
          ...prev,
          {
            id: (responseCreatedAt + 1).toString(),
            ...reply,
            isUser: false,
            createdAt: responseCreatedAt,
          },
        ])
      );
    } catch {
      setFailedMessage(message);
      setStatus("");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (message: string) => {
    const createdAt = Date.now();

    setMessages((prev) =>
      limitChatHistory([
        ...prev,
        { id: createdAt.toString(), content: message, isUser: true, createdAt },
      ])
    );
    // 새 결과는 맨 위에 생기므로 결과 영역의 시작으로 올라간다. 질문이 그려진 뒤에 움직인다.
    requestAnimationFrame(() =>
      resultsRef.current?.scrollIntoView({
        behavior: getScrollBehavior(
          Boolean(
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
          )
        ),
        block: "start",
      })
    );
    await requestReply(message, messages);
  };

  const handleClear = () => {
    setMessages([]);
    setFailedMessage(null);
    setStatus("");

    try {
      window.localStorage.removeItem(CHAT_HISTORY_KEY);
    } catch {
      // Keep the UI usable when browser storage is unavailable.
    }
  };

  const turns = toTurns(messages);

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 sm:px-6">
      {/* 스크롤해도 검색창은 머리글 아래에 붙어 있다. */}
      <div className="bg-paper sticky top-14 z-10 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6">
        <ChatInput onSend={handleSend} submitting={isLoading} />
      </div>
      <ChatWelcome onPrompt={handleSend} submitting={isLoading} />
      {/* 항상 떠 있어야 내용이 바뀔 때 읽힌다. aria-busy 인 결과 구역 밖에 둔다. */}
      <p role="status" className="sr-only">
        {status}
      </p>

      <section
        ref={resultsRef}
        aria-label="추천 결과"
        aria-busy={isLoading}
        className="scroll-mt-36"
      >
        {turns.map(({ question, answer }, index) => (
          <article key={question.id} className="rise mt-10">
            <h2 className="font-display text-ink-dark mb-3 text-2xl leading-normal break-words sm:text-3xl">
              <span className="bg-accent box-decoration-clone px-1.5 py-0.5">
                {question.content}
              </span>
            </h2>
            {answer ? (
              <ChatMessage
                message={answer.content}
                createdAt={answer.createdAt}
                reply={answer.reply}
                recommendations={answer.recommendations}
              />
            ) : index === 0 && isLoading ? (
              <Skeleton />
            ) : index === 0 && failedMessage ? (
              <div
                role="alert"
                className="border-ink-dark bg-paper-light flex max-w-lg items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-sm"
              >
                <p>추천을 불러오지 못했어요.</p>
                <button
                  type="button"
                  // 마지막 메시지는 답을 받지 못한 질문 자신이라 이전 대화에서 뺀다.
                  onClick={() =>
                    void requestReply(failedMessage, messages.slice(0, -1))
                  }
                  className="bg-ink text-paper-light hover:bg-ink-dark focus-visible:ring-ink min-h-11 shrink-0 rounded-lg px-3 font-bold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  다시 시도
                </button>
              </div>
            ) : (
              <p className="text-ink-light text-sm">
                답을 받지 못한 질문이에요.
              </p>
            )}
          </article>
        ))}
        {turns.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={isLoading}
            className="text-ink-light hover:text-ink-dark focus-visible:ring-ink mt-8 min-h-11 rounded px-2 text-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            찾은 기록 지우기
          </button>
        )}
      </section>

      <PopularVideos />
    </div>
  );
}
