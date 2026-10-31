import type { Metadata, Viewport } from "next";
import "./globals.css";

// The page for the whole site, for as long as the rebuild takes.
//
// The old app had a layout with a theme script, a toast host and a nav. None of that belongs to a holding page:
// there is nothing to navigate to, nothing to announce, and the colours follow the system on their own.

export const metadata: Metadata = {
  title: "Jollimo — coming soon",
  description:
    "Jollimo is being rebuilt: a plan for the things a group of people do together — a weekend away, a party, a visit — with the days, the people, the money and who is looking after what in one place.",
  applicationName: "Jollimo",
  openGraph: {
    title: "Jollimo — coming soon",
    description: "A plan everyone can see, and answer for themselves. Jollimo is being rebuilt.",
    siteName: "Jollimo",
    type: "website",
  },
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#2b2b2b" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
