import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toast";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Jollimo",
  description: "The friend who has run this event before. From Day 1 to Day 0.",
  icons: { icon: [{ url: "/favicon.ico" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // One tag, two colours: a phone's status bar follows whichever the page is currently using.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f1" },
    { media: "(prefers-color-scheme: dark)", color: "#17160f" },
  ],
};

// The colour is chosen in the browser, so this has to run before the first paint rather than after
// React arrives - otherwise somebody who chose dark on a light machine gets a white flash on every
// page. It is nine lines and it cannot be a component, which is why it is written out here.
const themeScript = `
try {
  var c = localStorage.getItem("jollimo-theme");
  if (c === "light" || c === "dark") document.documentElement.dataset.theme = c;
} catch (e) {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Toaster>{children}</Toaster>
        {/* One control for the whole site, bottom right, out of the way of every page's own layout. */}
        <div className="fixed bottom-4 right-4 z-40">
          <ThemeToggle />
        </div>
      </body>
    </html>
  );
}
