import { presets, type Colours, type Draft, type Method } from "./palette";
import schema from "./theme-v1.schema.json";

export interface ThemeDocument {
  version: 1;
  method: Method;
  draft: Draft;
}

type Fields = Record<string, unknown>;
const rgb = new RegExp(schema.definitions.colour.pattern);
const rgba = new RegExp(schema.definitions.colourWithAlpha.pattern);

function fields(value: unknown, path: string, properties: object, required: string[] = []): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${path} must be a JSON object.`);
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) throw new Error(`${path} is missing "${key}".`);
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(properties, key)) throw new Error(`Unknown field "${path}.${key}".`);
  }
  return value as Fields;
}

function colour(value: unknown, path: string, alpha = false): string {
  if (typeof value !== "string" || !(alpha ? rgba : rgb).test(value)) {
    throw new Error(`${path} must be ${alpha ? "#RRGGBB or #RRGGBBAA" : "#RRGGBB"}.`);
  }
  return value.toUpperCase();
}

function overrides(value: unknown, mode: "light" | "dark", method: Method): Colours {
  const allowed: Record<string, { $ref: string }> = schema.definitions.overrides.properties;
  const entries = Object.entries(fields(value, "draft." + mode, allowed));
  if (method === "simple" && entries.length) {
    throw new Error(`The two-colour method requires an empty draft.${mode}. Use "tokens" or "guided" for overrides.`);
  }
  return Object.fromEntries(entries.map(([key, val]) => [
    key, colour(val, `draft.${mode}.${key}`, allowed[key].$ref === "#/definitions/colourWithAlpha"),
  ]));
}

export function parseThemeDocument(text: string): ThemeDocument {
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new Error("Invalid JSON. Check the quotes, braces and commas."); }
  const root = fields(value, "Theme", schema.properties, schema.required);
  if (root.version !== schema.properties.version.const) throw new Error("Unsupported theme version. Use version 1.");
  if (typeof root.method !== "string" || !schema.properties.method.enum.includes(root.method)) {
    throw new Error('method must be "guided", "tokens" or "simple".');
  }
  const method = root.method as Method;
  const shape = schema.definitions.draft;
  const draft = fields(root.draft, "draft", shape.properties, shape.required);
  const preset = presets.find(item => item.name === draft.preset);
  if (!preset) {
    throw new Error("draft.preset must be one of " + shape.properties.preset.enum.join(", ") + ".");
  }
  return { version: 1, method, draft: {
    preset: preset.name, seed: colour(draft.seed, "draft.seed"), accent: colour(draft.accent, "draft.accent"),
    surface: colour(draft.surface, "draft.surface"),
    light: overrides(draft.light, "light", method), dark: overrides(draft.dark, "dark", method),
  } };
}

export function formatThemeDocument({ method, draft }: Pick<ThemeDocument, "method" | "draft">): string {
  return JSON.stringify({ version: 1, method, draft }, null, 2);
}
