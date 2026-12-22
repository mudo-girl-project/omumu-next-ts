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
    <form onSubmit={handleSubmit} className="flex items-start gap-2 sm:gap-3">
      <div className="min-w-0 flex-1">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={500}
          placeholder="예: 유재석 나오는 웃긴 편"
          aria-label="무한도전 영상 요청"
          aria-describedby="chat-input-hint"
          className="sticker bg-paper-light text-ink-dark placeholder:text-ink-light focus:ring-accent block max-h-[120px] min-h-14 w-full resize-none rounded-xl px-4 py-3.5 text-base focus:ring-4 focus:outline-none sm:text-lg"
          rows={1}
        />
        <div
          id="chat-input-hint"
          className="text-ink-light flex justify-between gap-2 px-1 text-xs"
        >
          <span className="sr-only">Enter 전송 · Shift+Enter 줄바꿈</span>
          {input.length >= 450 && (
            <span className="mt-1.5 ml-auto">{input.length}/500</span>
          )}
        </div>
      </div>
      <button
        type="submit"
        aria-label="추천 찾기"
        disabled={!input.trim() || submitting}
        className="sticker bg-accent text-ink-dark hover:bg-accent-light focus-visible:ring-ink font-display flex min-h-14 items-center gap-2 rounded-xl px-4 text-lg focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-6"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="h-5 w-5"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden sm:inline">찾기</span>
      </button>
    </form>
  );
}
