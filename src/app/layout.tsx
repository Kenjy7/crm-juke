import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Geist,
  Geist_Mono,
} from "next/font/google";
import { cookies } from "next/headers";
import { Toaster } from "@/components/ui/sonner";
import {
  ThemeProvider,
  THEME_COOKIE,
  type Theme,
} from "@/components/theme-provider";
import "./globals.css";

// Juke house style: one clean grotesque for body and headings alike.
// Bricolage is reserved for the "juke" wordmark (see .wordmark in globals.css).
const sans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const display = Geist({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

const wordmark = Bricolage_Grotesque({
  variable: "--font-wordmark",
  subsets: ["latin"],
  display: "swap",
});

const mono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Juke CRM",
  description:
    "A modern CRM for freelance developers and small agencies in BE/NL.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Read theme from cookie and apply server-side. Server can't see the
  // user's system preference, so a "system" cookie defaults to light here
  // and the client provider corrects it on mount via prefers-color-scheme.
  const cookieStore = await cookies();
  const stored = cookieStore.get(THEME_COOKIE)?.value;
  const initialTheme: Theme =
    stored === "light" || stored === "dark" || stored === "system"
      ? stored
      : "system";
  const initialResolved: "light" | "dark" =
    initialTheme === "dark" ? "dark" : "light";

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${display.variable} ${wordmark.variable} ${mono.variable} h-full antialiased ${initialResolved}`}
      style={{ colorScheme: initialResolved }}
    >
      <body className="bg-background text-foreground min-h-full font-sans flex flex-col">
        <ThemeProvider
          initialTheme={initialTheme}
          initialResolved={initialResolved}
        >
          {children}
          <Toaster richColors position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
