import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/AppProviders";
import "./globals.css";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
// Loaded after the base skin: the paper layer wins at equal specificity.
import "./paper.css";

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  themeColor: "#1d3b2f",
  appleWebApp: { capable: true, title: "Jollimo", statusBarStyle: "default" },
  title: "Jollimo — Plan anything, together",
  description: "Personal planning for any event, with n+1 organisers, custom roles and one calm plan.",
icons: { icon: "/brand/jollimo-mark.svg" },
  metadataBase: new URL("https://jollimo.com"),
  openGraph: {
    title: "Jollimo — plan anything, together",
    description: "A birthday, a trip, a wedding, a works do. Roles, responsibilities and the day itself, on one calm page.",
    url: "https://jollimo.com",
    siteName: "Jollimo",
    images: [{ url: "/brand/jollimo-logo.png", width: 2040, height: 800, alt: "Jollimo" }],
    locale: "en_GB",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Jollimo — plan anything, together",
    description: "Roles, responsibilities and the day itself, on one calm page.",
    images: ["/brand/jollimo-logo.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <ServiceWorkerRegistrar />
      <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
