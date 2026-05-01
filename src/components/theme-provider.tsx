"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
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

function resolve(theme: Theme): "light" | "dark" {
  if (theme === "system") {
    if (typeof window === "undefined") return "light";
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return theme;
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
  const [resolved, setResolved] = useState<"light" | "dark">(initialResolved);

  // Recompute resolved theme client-side — server-side we don't know the
  // user's system preference, so cookie="system" defaults to light. Once
  // we're in the browser, sync to the real prefers-color-scheme value.
  useEffect(() => {
    const r = resolve(theme);
    setResolved(r);
    if (typeof document !== "undefined") {
      applyClass(document.documentElement, r);
    }
  }, [theme]);

  // Track system changes only when in "system" mode.
  useEffect(() => {
    if (theme !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const r = mq.matches ? "dark" : "light";
      setResolved(r);
      applyClass(document.documentElement, r);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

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
