"use client";

import { useState } from "react";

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
  /** 아무것도 고르지 않고 누르면 모델 없이 바로 한 편을 뽑는다. */
  onRandom: () => void;
  submitting?: boolean;
}

/** 입력 없이 분위기와 멤버를 골라 바로 찾는다. */
export default function ChatWelcome({
  onPrompt,
  onRandom,
  submitting,
}: ChatWelcomeProps) {
  const [mood, setMood] = useState<string | null>(null);
  const [member, setMember] = useState<string | null>(null);

  const chips = (
    label: string,
    options: string[],
    selected: string | null,
    onSelect: (value: string | null) => void
  ) => (
    <fieldset className="flex min-w-0 items-center gap-3">
      <legend className="text-ink-light float-left w-12 shrink-0 text-xs font-bold">
        {label}
      </legend>
      {/* 좁은 화면에서는 줄을 늘리지 않고 옆으로 민다. */}
      <div className="-my-2 -ml-2 flex min-w-0 flex-1 gap-2 overflow-x-auto p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={selected === option}
            // 다시 누르면 선택을 푼다.
            onClick={() => onSelect(selected === option ? null : option)}
            className={`border-line min-h-11 shrink-0 rounded-full border-2 px-4 text-base font-bold transition-[background-color,transform] active:translate-y-0.5 motion-reduce:transition-none ${
              selected === option
                ? "bg-accent text-on-accent"
                : "bg-paper-light text-ink hover:bg-paper-dark"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section aria-label="골라서 물어보기" className="mt-6 flex flex-col gap-3">
      {chips("분위기", moods, mood, setMood)}
      {chips("멤버", members, member, setMember)}
      <button
        type="button"
        // 보내는 중에 또 누르면 같은 질문이 두 번 간다.
        onClick={() => {
          if (submitting) return;
          if (mood || member) onPrompt(buildPrompt(mood, member));
          else onRandom();
        }}
        aria-disabled={submitting}
        className="sticker bg-accent text-on-accent mt-1 h-11 self-start rounded-full px-5 text-base font-bold"
      >
        {mood || member ? "이걸로 추천 받기" : "아무거나 한 편 뽑기"}
      </button>
    </section>
  );
}
