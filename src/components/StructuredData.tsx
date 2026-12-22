export function StructuredData() {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "오무무",
    url: "https://omumu.vercel.app",
    description: "밥 먹으면서 볼 무한도전 편을 골라주는 채팅.",
    sameAs: [],
  };

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "오무무 - 무한도전 영상 추천 AI",
    description:
      "분위기나 멤버를 말하면 밥 먹으면서 볼 무한도전 편을 유튜브 검색 링크와 함께 추천해요.",
    url: "https://omumu.vercel.app",
    provider: {
      "@type": "Organization",
      name: "오무무",
      url: "https://omumu.vercel.app",
    },
    areaServed: "KR",
    availableLanguage: "ko",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(serviceSchema),
        }}
      />
    </>
  );
}
