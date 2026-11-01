import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/AppProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jollimo — Plan anything, together",
  description: "Personal planning for any event, with n+1 organisers, custom roles and one calm plan.",
  icons: { icon: "/brand/jollimo-mark.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
