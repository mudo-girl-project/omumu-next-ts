import Chatbot from "@/components/Chatbot";
import Logo from "@/components/Logo";
import Link from "next/link";
import { popularVideos } from "@/lib/popular";

export default function Home() {
  return (
    <main className="bg-paper flex min-h-dvh flex-col">
      <header className="bg-paper text-ink border-paper-dark sticky top-0 z-20 h-14 border-b px-4 sm:px-6">
        <div className="mx-auto flex h-full w-full max-w-3xl items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="오무무 홈"
            className="flex min-h-11 items-center gap-2 rounded-full"
          >
            <span className="bg-accent text-on-accent flex h-8 w-8 items-center justify-center rounded-full">
              <Logo className="h-5 w-5" />
            </span>
            <span className="font-display text-xl">오무무</span>
          </Link>
          <nav aria-label="주요 메뉴">
            <Link
              href="/about"
              className="hover:text-accent inline-flex min-h-11 items-center rounded-full px-3 text-base font-bold transition-colors motion-reduce:transition-none"
            >
              소개
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-2 sm:px-6 sm:pt-12">
        <p className="text-ink-light mb-2 text-base font-bold">
          밥 먹으면서 볼 한 편
        </p>
        <h1 className="font-display text-ink-dark text-4xl leading-tight sm:text-6xl">
          오늘{" "}
          <span className="bg-accent border-line text-on-accent inline-block -rotate-2 rounded-xl border-2 px-2">
            무도
          </span>{" "}
          뭐 보지?
        </h1>
      </div>

      <Chatbot popular={popularVideos} />

      <footer className="border-paper-dark text-ink-light border-t px-4 py-3 text-center text-xs">
        <p>AI가 고른 추천이라 틀릴 수 있어요 · Google Gemini · YouTube</p>
      </footer>
    </main>
  );
}
