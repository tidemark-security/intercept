import { describe, expect, it } from "vitest";
import { contrastChecks, initialDraft, isStockPalette, presets, resolvePalette, withTokenColour, type Method } from "./palette";
import { paletteStyles } from "./palettePreference";

describe("palette resolution", () => {
  it.each<Method>(["guided", "simple", "tokens"])("preserves the stock Intercept palette in %s", method => {
    const draft = initialDraft();
    expect(isStockPalette(method, draft)).toBe(true);
    expect(resolvePalette(method, "dark", draft)).toMatchObject({
      "default-background": "#0A0A0A", "brand-primary": "#D0FF00", "neutral-50": "#171717", "accent-3-600": "#5F40EB",
    });
    expect(resolvePalette(method, "light", draft)).toMatchObject({
      "default-background": "#F5F5F5", "brand-primary": "#D0FF00", "neutral-50": "#FAFAFA", "p1": "#2A1E5C",
    });
  });

  it.each(["dark", "light"] as const)("uses the %s panel shadow unless explicitly customised", mode => {
    for (const preset of presets) {
      const draft = initialDraft(preset);
      const palette = resolvePalette("tokens", mode, draft);
      expect(palette["default-shadow"]).toBe(palette["neutral-200"]);
      draft[mode] = { "default-shadow": "#345678" };
      expect(resolvePalette("tokens", mode, draft)["default-shadow"]).toBe("#345678");
    }
  });

  it("keeps each named preset consistent across the editors before edits", () => {
    for (const preset of presets.slice(1)) {
      const draft = initialDraft(preset);
      for (const mode of ["dark", "light"] as const) {
        const guided = resolvePalette("guided", mode, draft);
        expect(guided["brand-primary"]).toBe(preset.accent);
        expect(resolvePalette("simple", mode, draft)).toEqual(guided);
        expect(resolvePalette("tokens", mode, draft)).toEqual(guided);
      }
    }
  });

  it("rotates guided companion accents and honors overrides for each mode", () => {
    const draft = { ...initialDraft(), seed: "#B5A0FF", dark: { "accent-1-600": "#7AC0F0" } };
    const dark = resolvePalette("guided", "dark", draft);
    const light = resolvePalette("guided", "light", draft);
    expect(dark["brand-primary"]).toBe("#B5A0FF");
    expect(dark["accent-1-primary"]).toBe("#7AC0F0");
    expect(light["accent-1-primary"]).not.toBe("#00FFD9");
    expect(light["accent-1-primary"]).not.toBe(dark["accent-1-primary"]);
    expect(dark.p2).toBe("#FF0055");
  });

  it("generates readable light and dark surfaces from two colors", () => {
    const draft = { ...initialDraft(), accent: "#35AF95", surface: "#223344" };
    for (const mode of ["dark", "light"] as const) {
      const stock = resolvePalette("simple", mode, initialDraft());
      const palette = resolvePalette("simple", mode, draft);
      expect(palette["default-background"]).not.toBe(stock["default-background"]);
      expect(palette.p1).toBe(stock.p1);
      expect(contrastChecks(palette).every(check => check.ratio >= check.minimum)).toBe(true);
    }
  });

  it("keeps imported two-colour palettes intact when editing a single token", () => {
    for (const preset of presets) {
      const original = { ...initialDraft(preset), accent: "#316789", surface: "#242036" };
      const changed = withTokenColour({ method: "simple", draft: original }, "dark", "p0", "#123456");
      for (const mode of ["light", "dark"] as const) {
        const expected = resolvePalette("simple", mode, original);
        if (mode === "dark") expected.p0 = "#123456";
        expect(resolvePalette(changed.method, mode, changed.draft)).toEqual(expected);
      }
    }
  });

  it("applies family aliases and optional alpha", () => {
    const draft = {
      ...initialDraft(),
      dark: { "error-600": "#A23456", "brand-primary-blush": "#D0FF0080" },
      light: { "brand-primary-blush": "#D0FF00" },
    };
    const dark = paletteStyles(resolvePalette("tokens", "dark", draft));
    expect(dark["--color-p2"]).toBe("162 52 86");
    expect(Number(dark["--alpha-brand-primary-blush"])).toBeCloseTo(0.502);
    expect(dark["--on-brand-primary"]).toBe("#0A0A0A");

    const light = paletteStyles(resolvePalette("tokens", "light", draft));
    expect(light["--alpha-brand-primary-blush"]).toBe("1");
  });

  it.each([
    ["#AD006C", "#FFFFFF"],
    ["#FF65C9", "#000000"],
  ])("falls back to readable ink on %s when both theme inks match the fill", (fill, ink) => {
    const draft = { ...initialDraft(), light: { "brand-600": fill, black: fill, white: fill } };
    const palette = resolvePalette("tokens", "light", draft);
    expect(paletteStyles(palette)["--on-brand-primary"]).toBe(ink);
    const action = contrastChecks(palette).find(check => check.label === "Action label");
    expect(action?.fg).toBe(ink);
    expect(action?.ratio).toBeGreaterThanOrEqual(4.5);
  });
});
