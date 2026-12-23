"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";

interface ChatInputProps {
  onSend: (message: string) => void;
  submitting?: boolean;
}

export default function ChatInput({ onSend, submitting }: ChatInputProps) {
  const [input, setInput] = useState("");

  const handleSend = () => {
    if (input.trim() && !submitting) {
      onSend(input.trim());
      setInput("");
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleSend();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) {
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-w-0 flex-1 items-start gap-2"
    >
      <div className="min-w-0 flex-1">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={500}
          placeholder="어떤 무도 볼까요?"
          aria-label="무한도전 영상 요청"
          aria-describedby="chat-input-hint"
          className="sticker bg-paper-light text-ink-dark placeholder:text-ink-light block max-h-[120px] min-h-11 w-full resize-none rounded-xl px-4 py-2 text-base"
          rows={1}
        />
        <div
          id="chat-input-hint"
          className="text-ink-light flex justify-between gap-2 px-1 text-xs"
        >
          <span className="sr-only">
            Enter로 보내고 Shift+Enter로 줄을 바꿔요
          </span>
          {input.length >= 450 && (
            <span className="mt-1.5 ml-auto">{input.length}/500</span>
          )}
        </div>
      </div>
      <button
        type="submit"
        aria-label="메시지 보내기"
        title="보내기"
        disabled={!input.trim() || submitting}
        className="sticker bg-accent text-on-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-5 w-5"
        >
          <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
        </svg>
      </button>
    </form>
  );
}
