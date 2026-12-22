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

/** 저장된 메시지 목록을 질문-답 묶음으로 바꾼다. 대화 순서 그대로다. */
export function toTurns(messages: ChatHistoryMessage[]): Turn[] {
  const turns: Turn[] = [];

  for (const message of messages) {
    if (message.isUser) {
      turns.push({ question: message });
    } else if (turns.length && !turns[turns.length - 1].answer) {
      turns[turns.length - 1].answer = message;
    }
  }

  return turns;
}

function Skeleton() {
  return (
    <div>
      <p className="text-ink mb-4 text-base">볼 만한 편을 고르고 있어요</p>
      <div
        aria-hidden="true"
        className="grid animate-pulse gap-4 motion-reduce:animate-none sm:grid-cols-2"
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
  // 스크린리더용 안내. 이번에 받은 답만 알린다: 저장된 대화를 불러올 때는 비워 둔다.
  const [status, setStatus] = useState("");
  const lastTurnRef = useRef<HTMLElement>(null);
  // 저장된 대화를 복원할 때는 애니메이션 없이 마지막 대화로 바로 간다.
  const instantScroll = useRef(false);

  useEffect(() => {
    try {
      const history = parseChatHistory(
        window.localStorage.getItem(CHAT_HISTORY_KEY)
      );

      if (history?.length) {
        instantScroll.current = true;
        setMessages(history);
      }
    } catch {
      // Start a fresh conversation when browser storage is unavailable.
    } finally {
      setHistoryReady(true);
    }
  }, []);

  useEffect(() => {
    const last = messages[messages.length - 1];

    // 복원 전의 빈 상태에서는 아무것도 하지 않는다 (복원 표시를 지우면 안 된다).
    if (!last) return;

    // 내가 방금 한 말(또는 복원한 마지막 대화)을 화면 위쪽에 둔다. 답이 도착할 때는 움직이지 않는다.
    if (last.isUser || instantScroll.current) {
      lastTurnRef.current?.scrollIntoView({
        behavior: getScrollBehavior(
          instantScroll.current ||
            Boolean(
              window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            )
        ),
        block: "start",
      });
    }

    instantScroll.current = false;
  }, [messages]);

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
      // Keep the current conversation available even when browser storage is unavailable.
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
    await requestReply(message, messages);
  };

  const handleClear = () => {
    setMessages([]);
    setFailedMessage(null);
    setStatus("");
    // 지우기 버튼이 사라지므로 첫 화면 맨 위와 입력창으로 돌려보낸다.
    window.scrollTo(0, 0);
    // 터치 기기에서는 키보드가 올라와 첫 화면을 가리므로 포커스를 옮기지 않는다.
    if (window.matchMedia?.("(pointer: fine)").matches) {
      document
        .querySelector<HTMLTextAreaElement>("form textarea")
        ?.focus({ preventScroll: true });
    }

    try {
      window.localStorage.removeItem(CHAT_HISTORY_KEY);
    } catch {
      // Keep the UI usable when browser storage is unavailable.
    }
  };

  const turns = toTurns(messages);

  return (
    <>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 pb-8 sm:px-6">
        {turns.length === 0 && (
          <>
            <ChatWelcome onPrompt={handleSend} submitting={isLoading} />
            <PopularVideos />
          </>
        )}

        <section aria-label="대화 내용" aria-busy={isLoading}>
          {turns.map(({ question, answer }, index) => {
            const isLast = index === turns.length - 1;

            return (
              <article
                key={question.id}
                ref={isLast ? lastTurnRef : undefined}
                className="flex flex-col gap-4 pt-8"
              >
                <p className="sticker bg-accent text-on-accent max-w-[85%] self-end rounded-2xl rounded-br-sm px-4 py-2.5 text-base font-bold break-words whitespace-pre-wrap">
                  <span className="sr-only">내 질문: </span>
                  {question.content}
                </p>
                {answer ? (
                  <ChatMessage
                    message={answer.content}
                    createdAt={answer.createdAt}
                    reply={answer.reply}
                    recommendations={answer.recommendations}
                  />
                ) : isLast && isLoading ? (
                  <Skeleton />
                ) : isLast && failedMessage ? (
                  <div
                    role="alert"
                    className="border-ink-light bg-paper-light flex max-w-lg items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-sm"
                  >
                    <p>추천을 불러오지 못했어요.</p>
                    <button
                      type="button"
                      // 마지막 메시지는 답을 받지 못한 질문 자신이라 이전 대화에서 뺀다.
                      onClick={() =>
                        void requestReply(failedMessage, messages.slice(0, -1))
                      }
                      className="bg-accent text-on-accent hover:bg-accent-light focus-visible:ring-ink min-h-11 shrink-0 rounded-lg px-3 font-bold focus-visible:ring-2 focus-visible:outline-none"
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
            );
          })}
        </section>
      </div>

      {/* 항상 떠 있어야 내용이 바뀔 때 읽힌다. aria-busy 인 대화 구역 밖에 둔다. */}
      <p role="status" className="sr-only">
        {status}
      </p>

      {/* 대화가 길어져도 입력창은 화면 아래에 붙어 있다. */}
      <div className="bg-paper border-paper-dark sticky bottom-0 z-10 border-t">
        <div className="mx-auto w-full max-w-3xl px-4 pt-1 pb-3 sm:px-6">
          <div className="flex min-h-9 justify-end">
            {turns.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                disabled={isLoading}
                className="text-ink-light hover:text-ink-dark focus-visible:ring-ink min-h-9 rounded px-2 text-xs underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                대화 지우기
              </button>
            )}
          </div>
          <ChatInput onSend={handleSend} submitting={isLoading} />
        </div>
      </div>
    </>
  );
}
