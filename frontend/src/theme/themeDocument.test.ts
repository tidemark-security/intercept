import { describe, expect, it } from "vitest";
import { controls, initialDraft, presets } from "./palette";
import schema from "./theme-v1.schema.json";
import { formatThemeDocument, parseThemeDocument } from "./themeDocument";

const theme = { method: "guided" as const, draft: initialDraft(presets[2]) };

describe("theme document v1", () => {
  it("accepts all editable controls and the same presets as the palette engine", () => {
    const fields = schema.definitions.overrides.properties;
    expect(Object.keys(fields).sort()).toEqual(controls.map(c => c.id).sort());
    expect(schema.definitions.draft.properties.preset.enum).toEqual(presets.map(p => p.name));
    const light = Object.fromEntries(controls.map(c => [c.id, c.alpha ? "#ABCDEF49" : "#ABCDEF"]));
    const draft = { ...theme.draft, light, dark: { "brand-600": "#102030" } };
    expect(parseThemeDocument(formatThemeDocument({ ...theme, draft }))).toEqual({ version: 1, ...theme, draft });
  });

  it.each([
    [{ version: 2 }, "version"],
    [{ method: "unknown" }, "method"],
    [{ draft: { ...theme.draft, light: { "brand-600": "#11223344" } } }, "brand-600"],
    [{ draft: { ...theme.draft, dark: { unknown: "#112233" } } }, "unknown"],
    [{ draft: { ...theme.draft, seed: null } }, "seed"],
    [{ method: "simple", draft: { ...theme.draft, dark: { p0: "#FFAA33" } } }, "empty"],
  ])("rejects incompatible inputs without discarding data", (patch, error) => {
    expect(() => parseThemeDocument(JSON.stringify({ version: 1, ...theme, ...patch }))).toThrow(String(error));
  });
});
