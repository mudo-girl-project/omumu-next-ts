"use client";

import { useState, useRef, useEffect } from "react";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import ChatWelcome from "./ChatWelcome";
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

export default function Chatbot() {
  const [messages, setMessages] = useState<ChatHistoryMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [lastMessageId, setLastMessageId] = useState<string | null>(null);
  const [historyReady, setHistoryReady] = useState(false);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  // 저장된 대화를 복원할 때는 애니메이션 없이 마지막 대화로 바로 간다.
  const instantScroll = useRef(false);

  const scrollToMessage = (messageId: string) => {
    const messageEl = messageRefs.current.get(messageId);
    if (messageEl) {
      const prefersReducedMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      messageEl.scrollIntoView({
        behavior: getScrollBehavior(
          instantScroll.current || Boolean(prefersReducedMotion)
        ),
        block: "start",
      });
    }
  };

  useEffect(() => {
    if (lastMessageId) {
      scrollToMessage(lastMessageId);
      instantScroll.current = false;
    }
  }, [lastMessageId]);

  useEffect(() => {
    try {
      const history = parseChatHistory(
        window.localStorage.getItem(CHAT_HISTORY_KEY)
      );

      if (history?.length) {
        setMessages(history);
        // 돌아온 사용자는 마지막 대화부터 보게 한다.
        instantScroll.current = true;
        setLastMessageId(history[history.length - 1].id);
      }
    } catch {
      // Start a fresh conversation when browser storage is unavailable.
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
      // Keep the current conversation available even when browser storage is unavailable.
    }
  }, [historyReady, messages]);

  const requestReply = async (
    message: string,
    history: ChatHistoryMessage[]
  ) => {
    setIsLoading(true);
    setFailedMessage(null);

    try {
      const reply = await requestChatReply(message, history);
      const responseCreatedAt = Date.now();
      const aiMessage: ChatHistoryMessage = {
        id: (responseCreatedAt + 1).toString(),
        ...reply,
        isUser: false,
        createdAt: responseCreatedAt,
      };

      setMessages((prev) => limitChatHistory([...prev, aiMessage]));
      setLastMessageId(aiMessage.id);
    } catch {
      setFailedMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (message: string) => {
    const createdAt = Date.now();
    const userMessage: ChatHistoryMessage = {
      id: createdAt.toString(),
      content: message,
      isUser: true,
      createdAt,
    };

    setMessages((prev) => limitChatHistory([...prev, userMessage]));
    setLastMessageId(userMessage.id);
    await requestReply(message, messages);
  };

  const handleClear = () => {
    setMessages([]);
    setFailedMessage(null);
    setLastMessageId(null);

    try {
      window.localStorage.removeItem(CHAT_HISTORY_KEY);
    } catch {
      // Keep the UI usable when browser storage is unavailable.
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex justify-end px-4 pt-3">
        <button
          type="button"
          onClick={handleClear}
          disabled={isLoading || messages.length === 0}
          className="text-ink-light hover:text-ink focus-visible:ring-ink min-h-11 rounded px-2 text-xs underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          대화 지우기
        </button>
      </div>
      {/* 채팅 메시지 영역. relative: 안쪽 sr-only(absolute) 요소가 여기에 묶여야 창 전체가 스크롤되지 않는다. */}
      <div
        role="log"
        aria-label="대화 내용"
        aria-busy={isLoading}
        aria-relevant="additions"
        className="relative min-h-0 flex-1 space-y-2 overflow-y-auto p-4"
      >
        {messages.length === 0 && !isLoading && (
          <ChatWelcome onPrompt={handleSend} />
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            ref={(el) => {
              if (el) {
                messageRefs.current.set(msg.id, el);
              } else {
                messageRefs.current.delete(msg.id);
              }
            }}
          >
            <ChatMessage
              message={msg.content}
              isUser={msg.isUser}
              createdAt={msg.createdAt}
              reply={msg.reply}
              recommendations={msg.recommendations}
            />
          </div>
        ))}
        {failedMessage && !isLoading && (
          <div
            role="alert"
            className="border-ink-light bg-paper mx-auto flex max-w-lg items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
          >
            <p>답변을 불러오지 못했어요.</p>
            <button
              type="button"
              // 마지막 메시지는 답을 받지 못한 질문 자신이라 이전 대화에서 뺀다.
              onClick={() =>
                void requestReply(failedMessage, messages.slice(0, -1))
              }
              className="bg-ink text-paper-light hover:bg-ink-dark focus-visible:ring-ink min-h-11 shrink-0 rounded-lg px-3 font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              다시 시도
            </button>
          </div>
        )}
        {isLoading && (
          <ChatMessage message="" isUser={false} isLoading={true} />
        )}
      </div>

      {/* 입력 영역 */}
      <ChatInput onSend={handleSend} submitting={isLoading} />
    </div>
  );
}
