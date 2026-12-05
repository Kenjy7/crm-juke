"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

// Cookie-based theme provider — replaces next-themes 0.4.x. The theme
// class is applied to <html> server-side from a cookie (see layout.tsx),
// so there is no FOUC and no inline init script — that script was the
// source of React 19's "script tag in component" console.error.

export type Theme = "light" | "dark" | "system";
export const THEME_COOKIE = "theme";
const ONE_YEAR = 60 * 60 * 24 * 365;

type Ctx = {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<Ctx | null>(null);

function applyClass(root: HTMLElement, t: "light" | "dark") {
  root.classList.remove("light", "dark");
  root.classList.add(t);
  root.style.colorScheme = t;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeToSystemTheme(onChange: () => void) {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function systemPrefersDark() {
  return window.matchMedia(DARK_QUERY).matches;
}

function writeCookie(value: Theme) {
  if (typeof document === "undefined") return;
  document.cookie = `${THEME_COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`;
}

export function ThemeProvider({
  children,
  initialTheme = "system",
  initialResolved = "light",
}: {
  children: React.ReactNode;
  initialTheme?: Theme;
  initialResolved?: "light" | "dark";
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  // Server-side we don't know the user's system preference, so the server
  // snapshot falls back to what the layout rendered from the cookie. In the
  // browser this follows the real prefers-color-scheme value, live.
  const systemDark = useSyncExternalStore(
    subscribeToSystemTheme,
    systemPrefersDark,
    () => initialResolved === "dark",
  );
  const resolved: "light" | "dark" =
    theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    applyClass(document.documentElement, resolved);
  }, [resolved]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    writeCookie(next);
  }, []);

  const value = useMemo(
    () => ({ theme, resolvedTheme: resolved, setTheme }),
    [theme, resolved, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: "system" as Theme,
      resolvedTheme: "light" as const,
      setTheme: () => {},
    };
  }
  return ctx;
}
