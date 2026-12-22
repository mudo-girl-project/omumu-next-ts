import { GoogleAdSense } from "@/components/Script";
import { StructuredData } from "@/components/StructuredData";
import type { Metadata } from "next";
import { Black_Han_Sans } from "next/font/google";
import "./globals.css";

// 예능 자막 느낌의 제목용 글꼴. 본문은 시스템 글꼴을 그대로 쓴다.
const display = Black_Han_Sans({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-black-han",
  display: "swap",
});

export const metadata: Metadata = {
  title: "오무무 - 무한도전 영상 추천 AI",
  description:
    "밥 먹으면서 볼 무한도전 편을 골라드려요. 보고 싶은 분위기나 유재석, 박명수, 정준하, 하하 같은 멤버 이름을 말하면 유튜브 영상과 함께 추천해요.",
  keywords:
    "무한도전, 영상 추천, AI, 유튜브, 무도, 유재석, 박명수, 하하, 정준하, 노홍철, 정형돈, 길, 광희, 무도 에피소드, 무한도전 클립, 오무무, Google Gemini",
  openGraph: {
    title: "오무무 - 무한도전 영상 추천 AI",
    description: "밥 먹으면서 볼 무한도전, 분위기나 멤버만 말하면 골라드려요.",
    url: "https://omumu.vercel.app",
    siteName: "오무무",
    locale: "ko_KR",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "https://omumu.vercel.app",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={display.variable}>
      <head>
        <StructuredData />
      </head>
      <body className="antialiased">{children}</body>
      <GoogleAdSense />
    </html>
  );
}
