import { useTheme } from "@tidemark-security/ux";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useSession } from "@/contexts/sessionContext";
import {
  applyPalettePreference,
  DEFAULT_PALETTE_PREFERENCE,
  readAccountPalette,
  subscribeToPaletteStorage,
  writeAccountPalette,
  type PalettePreference,
} from "@/theme/palettePreference";
import { formatThemeDocument, parseThemeDocument, type ThemeDocument } from "@/theme/themeDocument";

export { ThemeProvider, useTheme } from "@tidemark-security/ux";

interface ThemePaletteContextValue {
  palettePreference: ThemeDocument | null;
  setPalettePreference: (preference: PalettePreference | null) => void;
}

const ThemePaletteContext = createContext<ThemePaletteContextValue | null>(null);

export function AccountThemeProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const { status, user } = useSession();
  const accountId = status === "authenticated" ? user?.id : undefined;
  const storedDocument = useSyncExternalStore(
    subscribeToPaletteStorage,
    () => accountId ? readAccountPalette(accountId) : null,
    () => null,
  );
  const palettePreference = useMemo(() => {
    if (storedDocument === null) return null;
    try {
      return parseThemeDocument(storedDocument);
    } catch {
      return null;
    }
  }, [storedDocument]);

  useLayoutEffect(() => {
    applyPalettePreference(palettePreference ?? DEFAULT_PALETTE_PREFERENCE, resolvedTheme);
  }, [accountId, palettePreference, resolvedTheme]);

  const setPalettePreference = useCallback((preference: PalettePreference | null) => {
    if (!accountId) throw new Error("Sign in to apply a personal theme.");
    writeAccountPalette(accountId, preference === null ? null : formatThemeDocument(preference));
  }, [accountId]);

  const value = useMemo(() => ({
    palettePreference,
    setPalettePreference,
  }), [palettePreference, setPalettePreference]);

  return <ThemePaletteContext.Provider value={value}>{children}</ThemePaletteContext.Provider>;
}

export function useThemePalette(): ThemePaletteContextValue {
  const context = useContext(ThemePaletteContext);
  if (!context) throw new Error("useThemePalette must be used within AccountThemeProvider");
  return context;
}
