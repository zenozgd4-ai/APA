"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { DirectionProvider } from "@/components/ui/direction";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  getLocaleSnapshot,
  getServerLocale,
  subscribeClientStore,
  writeLocale,
} from "@/lib/client-store";
import { copy, type Copy } from "@/lib/i18n";
import type { Locale } from "@/lib/engine/types";

type LocaleContextValue = {
  locale: Locale;
  t: Copy;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeClientStore,
    getLocaleSnapshot,
    getServerLocale,
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      t: copy[locale],
      setLocale: writeLocale,
    }),
    [locale],
  );

  return (
    <LocaleContext.Provider value={value}>
      <DirectionProvider direction={locale === "ar" ? "rtl" : "ltr"}>
        <TooltipProvider>{children}</TooltipProvider>
      </DirectionProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) {
    throw new Error("useLocale must be used within Providers");
  }
  return value;
}
