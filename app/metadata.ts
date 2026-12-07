import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reverse Melody",
  description:
    "Pass the phone. Sing a song, play it backwards, and guess what it was.",
  applicationName: "Reverse Melody",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: "/reversemelody-logo.svg",
  },
  openGraph: {
    title: "Reverse Melody",
    description:
      "Pass the phone. Sing a song, play it backwards, and guess what it was.",
    siteName: "Reverse Melody",
  },
};
