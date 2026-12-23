"use client";

import { useState, useRef, useEffect } from "react";
import ChatMessage, { MessageTime } from "./ChatMessage";
import ChatInput from "./ChatInput";
import ChatWelcome, { buildPrompt } from "./ChatWelcome";
import PopularVideos, { type PopularVideo } from "./PopularVideos";
import {
  CHAT_HISTORY_KEY,
  SEEN_KEY,
  parseSeenEpisodes,
  toggleSeenEpisode,
  limitChatHistory,
  parseChatHistory,
  serializeChatHistory,
  parseRecommendationCards,
  type ChatHistoryMessage,
} from "@/lib/chatHistory";

type Reply = Pick<ChatHistoryMessage, "content" | "reply" | "recommendations">;

// 서버로 보내는 이전 대화 수 (route.ts 의 MAX_HISTORY_TURNS 와 같다)
const HISTORY_TURNS = 10;

interface RequestOptions {
  /** 모델 없이 바로 한 편을 뽑는다 ("아무거나"). */
  random?: boolean;
  /** "봤어요"로 표시한 회차 번호 */
  seen?: number[];
  /** 답 글이 오는 대로, 그때까지의 글 전체로 불린다. */
  onReply?: (reply: string) => void;
}

/** 한 줄에 JSON 하나씩 오는 답을 읽는다: {"reply"} 여러 번, 끝에 {"done"} 또는 {"error"}. */
async function readReplyStream(
  body: ReadableStream<Uint8Array>,
  onReply?: (reply: string) => void
): Promise<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer: unknown;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      const lines = (buffer + decoder.decode(value, { stream: !done })).split(
        "\n"
      );

      // 마지막 조각은 아직 다 오지 않은 줄일 수 있다.
      buffer = done ? "" : (lines.pop() ?? "");

      for (const line of lines) {
        if (!line.trim()) continue;

        const data = JSON.parse(line) as {
          reply?: unknown;
          done?: unknown;
          error?: unknown;
        };

        if (typeof data.error === "string") throw new Error(data.error);
        if (typeof data.reply === "string") onReply?.(data.reply);
        if (data.done !== undefined) answer = data.done;
      }

      if (done) return answer;
    }
  } finally {
    // 오류로 그만 읽을 때 연결을 붙잡아 두지 않는다. 다 읽은 뒤에는 아무 일도 하지 않는다.
    void reader.cancel().catch(() => {});
  }
}

export async function requestChatReply(
  message: string,
  history: ChatHistoryMessage[] = [],
  fetcher: typeof fetch = fetch,
  { random, seen = [], onReply }: RequestOptions = {}
): Promise<Reply> {
  const response = await fetcher(random ? "/api/pick" : "/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      random
        ? { seen }
        : {
            message,
            history: history
              .slice(-HISTORY_TURNS)
              .map(({ isUser, content }) => ({ isUser, content })),
            seen,
          }
    ),
  });
  const data: unknown =
    response.ok &&
    response.body &&
    response.headers.get("content-type")?.includes("ndjson")
      ? await readReplyStream(response.body, onReply)
      : await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data === "object" &&
        data !== null &&
        "error" in data &&
        typeof data.error === "string"
        ? data.error
        : "답변을 불러오지 못했어요.",
      // 호출 제한(429)은 안내 문구를 그대로 보여 줘야 해서 상태 코드를 남긴다.
      { cause: response.status }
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

/** 답 글이 오는 동안 보여 주는 말풍선. 다 오면 같은 자리에 ChatMessage 가 들어온다. */
function StreamingReply({ text }: { text: string }) {
  return (
    <p className="bg-paper-light text-ink max-w-full self-start rounded-xl px-4 py-3 text-base leading-relaxed break-words whitespace-pre-wrap sm:max-w-[85%]">
      {text}
    </p>
  );
}

function Skeleton() {
  return (
    <div className="bg-paper-light text-ink-light flex items-center gap-3 self-start rounded-xl px-4 py-3 text-base">
      볼 만한 편을 고르고 있어요
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2].map((key) => (
          <span
            key={key}
            className="bg-ink-light h-1.5 w-1.5 animate-pulse rounded-full motion-reduce:animate-none"
            style={{ animationDelay: `${key * 200}ms` }}
          />
        ))}
      </span>
    </div>
  );
}

export default function Chatbot({
  popular = [],
}: {
  popular?: PopularVideo[];
}) {
  const [messages, setMessages] = useState<ChatHistoryMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  // 실패 이유를 따로 알려야 할 때만 채운다 (질문이 너무 잦을 때).
  const [failNote, setFailNote] = useState<string | null>(null);
  const [historyReady, setHistoryReady] = useState(false);
  // 오는 중인 답 글. 비어 있으면 아직 첫 글자가 오지 않은 것이다.
  const [streaming, setStreaming] = useState("");
  const [seen, setSeen] = useState<number[]>([]);
  // 다시 시도할 때 같은 방식(바로 뽑기인지)으로 보내려고 기억한다.
  const lastRandom = useRef(false);
  // 스크린리더용 안내. 이번에 받은 답만 알린다: 저장된 대화를 불러올 때는 비워 둔다.
  const [status, setStatus] = useState("");
  const lastTurnRef = useRef<HTMLElement>(null);
  // 저장된 대화를 복원할 때는 애니메이션 없이 마지막 대화로 바로 간다.
  const instantScroll = useRef(false);
  const lastIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const history = parseChatHistory(
        window.localStorage.getItem(CHAT_HISTORY_KEY)
      );

      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
      setSeen(parseSeenEpisodes(window.localStorage.getItem(SEEN_KEY)));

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

    // 예전 답변에 미리보기가 붙는 것처럼 대화 끝이 그대로인 변경에는 움직이지 않는다.
    if (last.id === lastIdRef.current) return;
    lastIdRef.current = last.id;

    const turn = lastTurnRef.current;
    const top = turn?.getBoundingClientRect().top ?? 0;

    // 답이 도착했을 때 위쪽의 지난 대화를 읽고 있으면(마지막 질문이 화면 밖) 끌어내리지 않는다.
    if (
      !last.isUser &&
      !instantScroll.current &&
      (top < 0 || top > window.innerHeight)
    ) {
      return;
    }

    // 마지막 대화의 내 말을 화면 위쪽에 둔다. 답이 도착해 길어져도 질문과 답의 시작이 함께 보인다.
    turn?.scrollIntoView({
      behavior: getScrollBehavior(
        instantScroll.current ||
          Boolean(
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
          )
      ),
      block: "start",
    });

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

  useEffect(() => {
    if (!historyReady) {
      return;
    }

    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch {
      // 저장하지 못해도 이번 방문 동안은 표시가 유지된다.
    }
  }, [historyReady, seen]);

  const requestReply = async (
    message: string,
    history: ChatHistoryMessage[],
    random = false
  ) => {
    lastRandom.current = random;
    setStreaming("");
    setIsLoading(true);
    setFailedMessage(null);
    setStatus("볼 만한 편을 고르고 있어요");

    try {
      const reply = await requestChatReply(message, history, fetch, {
        random,
        seen,
        onReply: setStreaming,
      });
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
    } catch (error) {
      setFailedMessage(message);
      setFailNote(
        error instanceof Error && error.cause === 429 ? error.message : null
      );
      setStatus("");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (message: string, random = false) => {
    const createdAt = Date.now();

    setMessages((prev) =>
      limitChatHistory([
        ...prev,
        { id: createdAt.toString(), content: message, isUser: true, createdAt },
      ])
    );
    await requestReply(message, messages, random);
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
            <ChatWelcome
              onPrompt={handleSend}
              onRandom={() => handleSend(buildPrompt(null, null), true)}
              submitting={isLoading}
            />
            <PopularVideos videos={popular} />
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
                <div className="flex max-w-[85%] flex-col items-end gap-2 self-end">
                  <p className="bg-accent text-on-accent rounded-xl px-4 py-3 text-base leading-relaxed font-bold break-words whitespace-pre-wrap">
                    <span className="sr-only">내 질문: </span>
                    {question.content}
                  </p>
                  <MessageTime createdAt={question.createdAt} />
                </div>
                {answer ? (
                  <ChatMessage
                    message={answer.content}
                    createdAt={answer.createdAt}
                    recommendations={answer.recommendations}
                    seen={seen}
                    onSeen={(episode, on) =>
                      setSeen((prev) => toggleSeenEpisode(prev, episode, on))
                    }
                    onPreviews={(cards) =>
                      setMessages((prev) =>
                        prev.map((item) =>
                          item.id === answer.id
                            ? { ...item, recommendations: cards }
                            : item
                        )
                      )
                    }
                  />
                ) : isLast && isLoading ? (
                  streaming ? (
                    <StreamingReply text={streaming} />
                  ) : (
                    <Skeleton />
                  )
                ) : isLast && failedMessage ? (
                  <div
                    role="alert"
                    className="bg-paper-light text-ink flex items-center gap-3 self-start rounded-xl py-2 pr-2 pl-4 text-base"
                  >
                    <p>{failNote ?? "추천을 불러오지 못했어요"}</p>
                    <button
                      type="button"
                      // 마지막 메시지는 답을 받지 못한 질문 자신이라 이전 대화에서 뺀다.
                      onClick={() =>
                        void requestReply(
                          failedMessage,
                          messages.slice(0, -1),
                          lastRandom.current
                        )
                      }
                      className="sticker bg-accent text-on-accent h-11 shrink-0 rounded-full px-4 font-bold"
                    >
                      다시 시도
                    </button>
                  </div>
                ) : (
                  <p className="bg-paper-light text-ink-light self-start rounded-xl px-4 py-3 text-base">
                    답을 받지 못한 질문이에요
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
        <div className="mx-auto flex w-full max-w-3xl items-start gap-2 px-4 py-3 sm:px-6">
          {turns.length > 0 && (
            <button
              type="button"
              aria-label="대화 지우기"
              title="대화 지우기"
              onClick={handleClear}
              disabled={isLoading}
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
                className="h-5 w-5"
              >
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
              </svg>
            </button>
          )}
          <ChatInput onSend={handleSend} submitting={isLoading} />
        </div>
      </div>
    </>
  );
}
