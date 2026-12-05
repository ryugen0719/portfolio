import type { Metadata } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-cormorant",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://ryugenbox.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Ryugen | Creative Portfolio — 3DCG・写真・プログラミング",
  description:
    "Ryugen（16歳）の公式ポートフォリオサイト。Blenderによる3DCG作品、風景写真、ScratchやPythonでのプログラミング学習作品、個人開発のWebツールを紹介しています。",
  keywords: [
    "Ryugen",
    "ポートフォリオ",
    "Portfolio",
    "自己紹介",
    "Blender",
    "3DCG",
    "写真",
    "Photography",
    "プログラミング",
    "Scratch",
    "Python",
    "Web開発",
  ],
  authors: [{ name: "Ryugen", url: siteUrl }],
  creator: "Ryugen",
  publisher: "Ryugen",
  category: "technology",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: "/",
    siteName: "Ryugen Portfolio",
    title: "Ryugen | Creative Portfolio — 3DCG・写真・プログラミング",
    description:
      "Blenderによる3DCG作品、写真、プログラミング学習作品、個人開発のWebツールを展示するRyugenのポートフォリオサイトです。",
    images: [
      {
        url: "/Logo.jpg",
        width: 512,
        height: 512,
        alt: "Ryugen Portfolio Logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Ryugen | Creative Portfolio — 3DCG・写真・プログラミング",
    description:
      "Blenderによる3DCG作品、写真、プログラミング学習作品、個人開発のWebツールを展示するRyugenのポートフォリオサイトです。",
    images: ["/Logo.jpg"],
  },
  other: {
    rating: "general",
    classification: "Portfolio, Creative Arts, Technology, Education",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: "Ryugen Portfolio",
      description:
        "Blenderによる3DCG作品、写真、プログラミング学習作品、個人開発のWebツールを紹介する公式ポートフォリオサイト。",
      inLanguage: "ja",
      isFamilyFriendly: true,
    },
    {
      "@type": "ProfilePage",
      "@id": `${siteUrl}/#profile`,
      url: siteUrl,
      name: "Ryugen | Creative Portfolio",
      inLanguage: "ja",
      isFamilyFriendly: true,
      mainEntity: {
        "@type": "Person",
        name: "Ryugen",
        url: siteUrl,
        image: `${siteUrl}/Logo.jpg`,
        description:
          "16歳のクリエイティブデベロッパー。Blenderでの3DCG制作、写真撮影、Scratch・Pythonによるプログラミング学習、Webアプリ開発に取り組んでいます。",
        knowsAbout: [
          "Blender",
          "3D Computer Graphics",
          "Photography",
          "Python",
          "Scratch",
          "HTML",
          "CSS",
          "Web Development",
        ],
        sameAs: [
          "https://www.youtube.com/@ryugen0719",
          "https://scratch.mit.edu/users/ryugen0719/",
          "https://www.instagram.com/ryugen0719/",
          "https://ryugen0719.itch.io/",
          "https://github.com/ryugen0719",
        ],
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja" className={`${inter.variable} ${cormorant.variable}`}>
      <body suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
      </body>
    </html>
  );
}
