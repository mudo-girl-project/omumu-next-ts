import type { Metadata } from "next";
import Link from "next/link";

const description =
  "오무무는 밥 먹을 때 틀어둘 무한도전 편을 골라주는 채팅이에요. 어떻게 추천하는지, 무엇을 알아두면 좋은지 적었어요.";

export const metadata: Metadata = {
  title: "오무무 소개 | 무한도전 영상 추천 AI",
  description,
};

const aboutPageSchema = {
  "@context": "https://schema.org",
  "@type": "AboutPage",
  name: "오무무 소개",
  url: "https://omumu.vercel.app/about",
  description,
  mainEntity: {
    "@type": "Service",
    name: "오무무",
    description:
      "밥 먹으면서 볼 무한도전 편을 골라주는 채팅. 분위기나 멤버를 말하면 유튜브 검색 링크와 함께 추천해요.",
    url: "https://omumu.vercel.app",
    offers: {
      "@type": "Offer",
      priceCurrency: "KRW",
      price: "0",
    },
    areaServed: "KR",
    availableLanguage: "ko",
  },
};

const examples = [
  "유재석이 나오는 웃긴 편 추천해줘",
  "추격전 중에 제일 유명한 거",
  "방금 추천한 거 말고 다른 편",
];

const notes = [
  {
    title: "추천이 틀릴 수 있어요",
    body: "추천은 Google Gemini가 기억하는 내용으로 만들어요. 없는 편을 말하거나 출연진을 헷갈릴 때가 있어요. 그래서 영상 주소를 직접 드리지 않고, 유튜브에서 그 편을 찾는 검색 링크를 붙여요.",
  },
  {
    title: "대화 기록은 이 브라우저에만 저장돼요",
    body: "‘대화 지우기’를 누르면 사라져요. 다만 추천을 만들려면 질문과 직전 대화 일부를 Google Gemini로 보내야 해요.",
  },
  {
    title: "무료예요",
    body: "대신 화면에 광고가 보일 수 있어요.",
  },
];

const linkClass =
  "text-brown hover:text-brown-dark focus-visible:ring-brown rounded font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";

export default function About() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(aboutPageSchema),
        }}
      />
      <main className="bg-ivory text-brown-dark min-h-dvh px-5 py-10 sm:py-16">
        <div className="mx-auto max-w-xl">
          <Link
            href="/"
            className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
          >
            ← 추천 받으러 가기
          </Link>

          <h1 className="mt-6 text-3xl font-bold tracking-tight">오무무</h1>
          <p className="text-brown mt-4 leading-relaxed">
            밥 먹을 때 틀어둘 무한도전 편을 골라주는 채팅이에요. 보고 싶은
            분위기나 좋아하는 멤버를 말하면 어울리는 편을 한두 개 추천하고,
            유튜브에서 바로 찾을 수 있게 검색 링크를 붙여드려요.
          </p>

          <section aria-labelledby="about-examples" className="mt-10">
            <h2 id="about-examples" className="text-lg font-bold">
              이렇게 물어보세요
            </h2>
            <ul className="text-brown border-brown-light/30 mt-3 space-y-2 border-l-2 pl-4">
              {examples.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="about-notes" className="mt-10">
            <h2 id="about-notes" className="text-lg font-bold">
              알아두면 좋은 점
            </h2>
            <dl className="mt-3 space-y-5">
              {notes.map((note) => (
                <div key={note.title}>
                  <dt className="font-semibold">{note.title}</dt>
                  <dd className="text-brown mt-1 leading-relaxed">
                    {note.body}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>
    </>
  );
}
