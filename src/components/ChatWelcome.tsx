"use client";

import { useState } from "react";
import Logo from "./Logo";

const moods = ["웃긴", "감동적인", "추격전", "가요제", "짧게 볼 만한"];
const members = [
  "유재석",
  "박명수",
  "정준하",
  "정형돈",
  "노홍철",
  "하하",
  "길",
];

export function buildPrompt(mood: string | null, member: string | null) {
  if (!mood && !member) {
    return "밥 먹으면서 보기 좋은 편 아무거나 추천해줘";
  }

  return `${member ? `${member} 나오는 ` : ""}${mood ? `${mood} ` : ""}편 추천해줘`;
}

interface ChatWelcomeProps {
  onPrompt: (prompt: string) => void;
}

export default function ChatWelcome({ onPrompt }: ChatWelcomeProps) {
  const [mood, setMood] = useState<string | null>(null);
  const [member, setMember] = useState<string | null>(null);

  const chips = (
    label: string,
    options: string[],
    selected: string | null,
    onSelect: (value: string | null) => void
  ) => (
    <fieldset className="w-full">
      <legend className="text-ink-light mb-2 text-xs font-medium">
        {label}
      </legend>
      <div className="flex flex-wrap justify-center gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={selected === option}
            // 다시 누르면 선택을 푼다.
            onClick={() => onSelect(selected === option ? null : option)}
            className={`focus-visible:ring-ink min-h-11 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none ${
              selected === option
                ? "border-ink-dark bg-accent text-ink-dark"
                : "border-ink-light bg-paper-light text-ink hover:bg-paper-dark"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section
      aria-labelledby="chat-welcome-title"
      className="mx-auto flex min-h-full w-full max-w-xl flex-col items-center justify-center gap-6 px-2 py-8 text-center sm:px-6"
    >
      <div>
        <Logo className="text-ink mx-auto mb-3 h-10 w-10" />
        <h2
          id="chat-welcome-title"
          className="text-ink-dark text-2xl font-bold"
        >
          오늘은 어떤 무도를 볼까요?
        </h2>
        <p className="text-ink-light mt-2 text-sm leading-relaxed">
          고르기만 해도 되고, 아래 입력창에 직접 써도 돼요.
        </p>
      </div>
      {chips("분위기", moods, mood, setMood)}
      {chips("멤버", members, member, setMember)}
      <button
        type="button"
        onClick={() => onPrompt(buildPrompt(mood, member))}
        className="bg-ink text-paper-light hover:bg-ink-dark focus-visible:ring-ink min-h-12 rounded-xl px-6 text-base font-bold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        {mood || member ? "이걸로 추천 받기" : "아무거나 추천 받기"}
      </button>
    </section>
  );
}
