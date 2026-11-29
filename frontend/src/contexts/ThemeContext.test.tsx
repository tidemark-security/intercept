import { act, cleanup, renderHook } from "@testing-library/react";
import { useTheme as useUxTheme } from "@tidemark-security/ux";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountThemeProvider, ThemeProvider, useThemePalette } from "./ThemeContext";
import type { SessionState } from "./sessionContext";
import { initialDraft, presets } from "@/theme/palette";
import { PALETTE_PREFERENCE_STORAGE_KEY, readAccountPalette, type PalettePreference } from "@/theme/palettePreference";
import { formatThemeDocument } from "@/theme/themeDocument";
import { THEME_PREFERENCE_STORAGE_KEY } from "@/utils/themePreference";

const root = document.documentElement;
const { session } = vi.hoisted(() => ({
  session: { status: "authenticated" as SessionState["status"], user: { id: "account-a" } as { id: string } | null },
}));

vi.mock("@/contexts/sessionContext", () => ({ useSession: () => session }));

function Providers({ children }: { children: ReactNode }) {
  return <ThemeProvider><AccountThemeProvider>{children}</AccountThemeProvider></ThemeProvider>;
}

beforeEach(() => {
  session.status = "authenticated";
  session.user = { id: "account-a" };
});

afterEach(() => {
  cleanup();
  root.removeAttribute("data-theme");
  root.removeAttribute("data-palette");
  root.removeAttribute("style");
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("theme palette preference", () => {
  it("applies and restores both modes without changing appearance", () => {
    window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, "dark");

    const { result, unmount } = renderHook(() => ({ theme: useUxTheme(), palette: useThemePalette() }), { wrapper: Providers });
    const draft = initialDraft(presets[1]);
    draft.dark["default-background"] = "#102030";
    draft.light["default-background"] = "#FAFAFA";
    const preference: PalettePreference = { method: "guided", draft };

    act(() => result.current.palette.setPalettePreference(preference));
    expect(root.hasAttribute("data-palette")).toBe(true);
    expect(root.style.getPropertyValue("--color-default-background")).toBe("16 32 48");
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe("dark");

    act(() => result.current.theme.setThemePreference("light"));
    expect(root.style.getPropertyValue("--color-default-background")).toBe("250 250 250");
    unmount();

    const { result: restored } = renderHook(useThemePalette, { wrapper: Providers });
    expect(restored.current.palettePreference).toEqual({ version: 1, ...preference });
    expect(root.style.getPropertyValue("--color-default-background")).toBe("250 250 250");

    act(() => restored.current.setPalettePreference(null));
    expect(readAccountPalette("account-a")).toBeNull();
    expect(root.hasAttribute("data-palette")).toBe(false);
    expect(root.style.getPropertyValue("--color-default-background")).toBe("");
    expect(root.style.getPropertyValue("--on-brand-primary")).toBe("");
    expect(root.dataset.theme).toBe("light");
  });

  it("updates the palette when the system appearance changes", () => {
    const media = Object.assign(new window.EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", vi.fn(() => media));
    const preference: PalettePreference = { method: "guided", draft: initialDraft(presets[2]) };
    const { result } = renderHook(useThemePalette, { wrapper: Providers });
    act(() => result.current.setPalettePreference(preference));

    const lightBackground = root.style.getPropertyValue("--color-default-background");
    expect(root.dataset.theme).toBe("light");

    act(() => {
      media.matches = true;
      media.dispatchEvent(new window.Event("change"));
    });
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.getPropertyValue("--color-default-background")).not.toBe(lightBackground);
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe("system");
  });

  it("clears the active palette on logout and preserves both accounts' saved palettes", () => {
    const iris: PalettePreference = { method: "guided", draft: initialDraft(presets[1]) };
    const tide: PalettePreference = { method: "tokens", draft: initialDraft(presets[2]) };
    const unownedDocument = formatThemeDocument({ method: "guided", draft: initialDraft(presets[3]) });
    window.localStorage.setItem(PALETTE_PREFERENCE_STORAGE_KEY, unownedDocument);

    const { result, rerender } = renderHook(useThemePalette, { wrapper: Providers });
    expect(result.current.palettePreference).toBeNull();

    act(() => result.current.setPalettePreference(iris));
    expect(root.style.getPropertyValue("--color-brand-primary")).toBe("181 160 255");

    // A pending auth transition can still have the last user in its state.
    session.status = "authenticating";
    rerender();
    expect(result.current.palettePreference).toBeNull();
    expect(root.hasAttribute("data-palette")).toBe(false);
    expect(root.style.getPropertyValue("--color-brand-primary")).toBe("");
    expect(() => result.current.setPalettePreference(tide)).toThrow("Sign in");

    session.user = null;
    session.status = "unauthenticated";
    rerender();
    expect(root.hasAttribute("data-palette")).toBe(false);

    session.user = { id: "account-b" };
    session.status = "authenticated";
    rerender();
    expect(result.current.palettePreference).toBeNull();
    act(() => result.current.setPalettePreference(tide));
    expect(root.style.getPropertyValue("--color-brand-primary")).toBe("104 218 198");

    session.user = { id: "account-a" };
    rerender();
    expect(result.current.palettePreference).toEqual({ version: 1, ...iris });
    expect(root.style.getPropertyValue("--color-brand-primary")).toBe("181 160 255");
    act(() => result.current.setPalettePreference(null));
    expect(readAccountPalette("account-a")).toBeNull();
    expect(readAccountPalette("account-b")).toBe(formatThemeDocument(tide));
    expect(window.localStorage.getItem(PALETTE_PREFERENCE_STORAGE_KEY)).toBe(unownedDocument);
  });
});
