import type { Metadata } from "next";
import { Geologica } from "next/font/google";
import type { ReactNode } from "react";
import { Counter } from "@/components/counter";
import { basePath, siteUrl } from "@/lib/data";
import "./globals.css";

// Its corners can be cut sharp, as if struck in metal.
const geologica = Geologica({ subsets: ["latin", "latin-ext"], axes: ["SHRP"], variable: "--font-geologica" });

const description = "Search all current EU grants, and let AI find those that fit your idea, with your own Gemini key.";

export const metadata: Metadata = {
  title: { default: "Grants Assistant", template: "%s | Grants Assistant" },
  description,
  ...(siteUrl && {
    openGraph: {
      title: "Grants Assistant",
      description,
      type: "website",
      url: `${siteUrl}/`,
      images: [
        {
          url: `${siteUrl}/brand/share.png`,
          width: 1200,
          height: 630,
          alt: "A large euro coin made of small coins, one for each EU grant",
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  }),
  icons: { icon: `${basePath}/brand/icon.svg` },
  // Until it is announced.
  robots: { index: false, follow: false },
};

// scripts/policy.mjs adds the security policy to the finished pages.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={geologica.variable}>
      <body className="font-sans antialiased">
        <Counter />
        {children}
      </body>
    </html>
  );
}
