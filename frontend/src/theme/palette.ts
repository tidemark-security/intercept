import type { ThemeDraft } from "@/types/generated/models/ThemeDraft";
import catalogue from "./palette.json";

export type Mode = "light" | "dark";
export type Method = "guided" | "tokens" | "simple";
export type Colours = Record<string, string>;
export type Draft = ThemeDraft;
interface Token {
  id: string;
  dark: string;
  light: string;
  stock?: Partial<Record<Mode, string>>;
  alias?: string;
  opacity?: number;
}
interface Group {
  id: string;
  label: string;
  tokens: Token[];
}

interface Preset {
  name: Draft["preset"];
  accent: string;
  surface: string;
  palette?: {
    ink: string;
    paper: string;
    neutral: Record<Mode, string>;
    accents: [string, string, string];
    error: string;
    warning: string;
    success: string;
    info: string;
  };
}

export const presets: Preset[] = [
  { name: "Intercept", accent: "#D0FF00", surface: "#191919" },
  {
    name: "Iris", accent: "#B5A0FF", surface: "#302945",
    palette: {
      ink: "#171120", paper: "#FFF9FF", neutral: { light: "#816F94", dark: "#A392B4" },
      accents: ["#9EA9FF", "#904264", "#503164"],
      error: "#AC355D", warning: "#D99251", success: "#70BAA2", info: "#C8BCD5",
    },
  },
  {
    name: "Tide", accent: "#68DAC6", surface: "#183E43",
    palette: {
      ink: "#071C22", paper: "#F5FFFB", neutral: { light: "#637F81", dark: "#93AEAF" },
      accents: ["#64BCE6", "#9B5046", "#164D68"],
      error: "#B84C45", warning: "#DAA344", success: "#78C399", info: "#BDD6D4",
    },
  },
  {
    name: "Film Noir", accent: "#D4D4D4", surface: "#262626",
    palette: {
      ink: "#080808", paper: "#FFFFFF", neutral: { light: "#767676", dark: "#A5A5A5" },
      accents: ["#A4A4A4", "#565656", "#303030"],
      error: "#535353", warning: "#929292", success: "#BCBCBC", info: "#DEDEDE",
    },
  },
];

export function initialDraft(preset = presets[0]): Draft {
  return { preset: preset.name, seed: preset.accent, accent: preset.accent, surface: preset.surface, light: {}, dark: {} };
}

export function isPaletteHex(value: unknown, allowAlpha = false): value is string {
  return typeof value === "string" && (allowAlpha ? /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i : /^#[0-9a-f]{6}$/i).test(value);
}

export function isStockPalette(method: Method, draft: Draft): boolean {
  const intercept = presets[0];
  return draft.preset === intercept.name
    && (method !== "guided" || draft.seed.toUpperCase() === intercept.accent)
    && (method !== "simple" || (draft.accent.toUpperCase() === intercept.accent && draft.surface.toUpperCase() === intercept.surface))
    && (method === "simple" || (Object.keys(draft.light).length === 0 && Object.keys(draft.dark).length === 0));
}

const black = [0, 0, 0];
const white = [255, 255, 255];

function toRgb(hex: string) {
  return [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16));
}

function mix(first: number[], second: number[], weight: number) {
  return first.map((value, i) => Math.round(value + (second[i] - value) * weight));
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(first: number[], second: number[]) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function readable(original: number[], surfaces: number[][], pole: number[], minimum = 4.5) {
  for (let step = 0; step <= 100; step++) {
    const colour = mix(original, pole, step / 100);
    if (surfaces.every(surface => contrast(colour, surface) >= minimum)) return colour;
  }
  return pole;
}

function paletteFor(scheme: Draft, mode: Mode, profile?: Preset["palette"]) {
  const dark = mode === "dark";
  const surface = toRgb(scheme.surface);
  const seed = toRgb(scheme.accent);
  const ink = profile ? toRgb(profile.ink) : black;
  const paper = profile ? toRgb(profile.paper) : white;
  const base = dark ? ink : paper;
  const canvas = dark ? mix(profile ? base : [12, 12, 14], surface, 0.22) : mix(profile ? base : [247, 246, 249], surface, 0.06);
  const panel = dark ? mix(profile ? base : [23, 22, 27], surface, 0.33) : mix(paper, surface, 0.03);
  const pole = dark ? white : black;
  const surfacePole = dark ? black : white;
  const railTint = dark ? mix(profile ? ink : [24, 23, 27], surface, 0.57) : mix(profile ? paper : [244, 242, 248], surface, 0.18);
  const rail = readable(railTint, [pole], surfacePole, 6);
  const selection = readable(mix(rail, seed, dark ? 0.13 : 0.12), [pole], surfacePole, 5);
  const surfaces = [panel, canvas, rail, selection];
  const accent = readable(seed, surfaces, pole);
  const textSeed = profile ? (dark ? paper : ink) : (dark ? [242, 241, 246] : [26, 25, 31]);
  const text = readable(textSeed, surfaces, pole);
  const muted = readable(mix(text, panel, 0.32), surfaces, pole);
  return {
    canvas, panel, rail, text, muted, accent,
    "line": mix(panel, pole, dark ? 0.19 : 0.22),
    "focus": readable(seed, surfaces, pole, 3),
  };
}


const familyAnchors = Object.freeze(Object.fromEntries(
  ["brand", "neutral", "error", "warning", "success", "accent-1", "accent-2", "accent-3"]
    .map(family => [family, family + "-600"])
));

// Oklab conversion matrices: https://bottosson.github.io/posts/oklab/
function shadeToLab(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => {
    const n = parseInt(hex.slice(index, index + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  };
}

function shadeToLinearRgb(L: number, a: number, b: number) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
}

function shadeToHex(L: number, a: number, b: number) {
  const inGamut = (channels: number[]) => channels.every(n => n >= -1e-7 && n <= 1.0000001);
  let channels = shadeToLinearRgb(L, a, b);
  if (!inGamut(channels)) {
    // Bring chroma inside sRGB while preserving lightness and hue.
    let low = 0;
    let high = 1;
    for (let pass = 0; pass < 13; pass++) {
      const mid = (low + high) / 2;
      if (inGamut(shadeToLinearRgb(L, mid * a, mid * b))) low = mid;
      else high = mid;
    }
    channels = shadeToLinearRgb(L, low * a, low * b);
  }
  return "#" + channels.map(n => {
    const channel = Math.min(1, Math.max(0, n));
    const encoded = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255).toString(16).padStart(2, "0");
  }).join("").toUpperCase();
}

function familyShade(group: Group, token: Token, mode: Mode, anchorHex: string) {
  const anchor = group.tokens.find(entry => entry.id === familyAnchors[group.id])!;
  const seed = anchorHex.toUpperCase();
  const originalHex = token[mode];
  if (seed === anchor[mode]) return originalHex;
  if (token.opacity !== undefined) return seed + originalHex.slice(7);
  if (token.id === anchor.id) return seed;

  const base = shadeToLab(anchor[mode]);
  const stop = shadeToLab(originalHex);
  const next = shadeToLab(seed);
  // Preserve the calibrated spacing on each side of this family's primary.
  const pole = stop.L > base.L ? 1 : 0;
  const position = (stop.L - base.L) / (pole - base.L);
  const L = next.L + position * (pole - next.L);
  let a = next.a * (1 - position);
  let b = next.b * (1 - position);
  const baseChroma = Math.hypot(base.a, base.b);
  if (baseChroma > 1e-6) {
    // Carry the original hue drift and relative chroma of this stop to the new family.
    const angle = Math.atan2(next.b, next.a) - Math.atan2(base.b, base.a) + Math.atan2(stop.b, stop.a);
    const chroma = Math.hypot(next.a, next.b) * Math.hypot(stop.a, stop.b) / baseChroma;
    a = chroma * Math.cos(angle);
    b = chroma * Math.sin(angle);
  }
  return shadeToHex(L, a, b);
}

const hybridFactoryColours: Readonly<Colours> = Object.freeze({
  "brand-600": "#D0FF00",
  "accent-1-600": "#00FFD9",
  "accent-2-600": "#FF0055",
  "accent-3-600": "#2A1E5C"
});

// Rotate Intercept's three companion colours together while retaining their
// relative lightness. Fade the rotation in for weakly chromatic seeds, whose
// hue can otherwise change substantially after a one-channel picker adjustment.
function hybridPrimaries(seed: string, originals: Readonly<Colours>) {
  if (!isPaletteHex(seed)) {
    throw new TypeError("The palette seed must be a six-digit hex colour.");
  }
  const colours: Colours = { ...originals, "brand-600": seed.toUpperCase() };
  const next = shadeToLab(seed);
  const chroma = Math.hypot(next.a, next.b);
  if (chroma <= 0.015 || colours["brand-600"] === originals["brand-600"]) return colours;

  const base = shadeToLab(originals["brand-600"]);
  const angle = Math.atan2(next.b, next.a) - Math.atan2(base.b, base.a);
  const t = Math.min(1, (chroma - 0.015) / 0.045);
  const strength = t * t * (3 - 2 * t);
  const cos = 1 + strength * (Math.cos(angle) - 1);
  const sin = strength * Math.sin(angle);
  for (const role of ["accent-1-600", "accent-2-600", "accent-3-600"]) {
    const { L, a, b } = shadeToLab(originals[role]);
    colours[role] = shadeToHex(L, a * cos - b * sin, a * sin + b * cos);
  }
  return colours;
}

const groups: Group[] = catalogue.groups;
const tokenById = new Map(groups.flatMap(group => group.tokens.map(token => [token.id, token] as const)));
const families = groups.filter(group => group.id in familyAnchors);
const tokenFamily = new Map(families.flatMap(group => group.tokens.map(token => [token.id, group] as const)));
const primaryFamily = new Map(families.map(group => [group.id + "-primary", group]));

export const controls = groups.flatMap(group => {
  const anchor = familyAnchors[group.id];
  return group.tokens.filter(token => anchor ? token.id === anchor || token.id === "neutral-50" : !primaryFamily.has(token.id))
    .map(token => ({
      id: token.id,
      label: token.id === "neutral-50" ? "Panel background" : anchor ? group.label : token.id.toLowerCase(),
      group: token.id === "neutral-50" ? "Interface roles" : anchor ? "Colour families" : group.label,
      shades: token.id === anchor ? group.tokens.map(shade => shade.id) : [],
      alpha: token.dark.length === 9 || token.light.length === 9,
      alias: token.alias,
    }));
});
export const controlById = new Map(controls.map(control => [control.id, control]));

function hex(rgb: number[]) {
  return "#" + rgb.map(channel => channel.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const profileRoles: Record<string, string> = {
  "default-background": "neutral-100", "default-font": "neutral-900", "subtext-color": "neutral-700",
  "neutral-border": "neutral-300", "brand-secondary": "neutral-50",
  "scrollbar-thumb": "neutral-600", p0: "black",
};

export function resolvePalette(method: Method, mode: Mode, draft: Draft): Colours {
  const preset = presets.find(item => item.name === draft.preset) ?? presets[0];
  const profile = preset.palette;
  const primaries = profile ? {
    "brand-600": preset.accent, "accent-1-600": profile.accents[0],
    "accent-2-600": profile.accents[1], "accent-3-600": profile.accents[2],
  } : hybridFactoryColours;
  const generated: Colours = profile ? {
    ...primaries, "neutral-600": profile.neutral[mode], "warning-600": profile.warning,
    "error-600": profile.error, "success-600": profile.success,
    black: profile.ink, white: profile.paper, p5: profile.info, "page-background": preset.surface,
  } : {};
  if (method === "guided") Object.assign(generated, hybridPrimaries(draft.seed, primaries));
  const overrides = method === "simple" ? {} : { ...draft[mode] };
  // A named preset starts with the same palette in each editor. The two-colour
  // adjustments take over only when the user edits its accent or surface tint.
  if (method === "simple" && (draft.accent.toUpperCase() !== preset.accent || draft.surface.toUpperCase() !== preset.surface)) {
    const palette = paletteFor(draft, mode, profile);
    generated["brand-600"] = hex(palette.accent);
    Object.assign(overrides, {
      "default-background": hex(palette.canvas), "neutral-50": hex(palette.panel),
      "page-background": hex(palette.rail), "default-font": hex(palette.text),
      "subtext-color": hex(palette.muted), "neutral-border": hex(palette.line),
      "focus-border": hex(palette.focus),
    });
  }
  const resolved: Colours = {};
  function resolve(id: string): string {
    if (id in resolved) return resolved[id];
    const token = tokenById.get(id)!;
    const group = tokenFamily.get(id);
    const named = primaryFamily.get(id);
    if (named) return resolved[id] = resolve(familyAnchors[named.id]);
    if (id in overrides) return resolved[id] = overrides[id];
    if (group) {
      const anchor = familyAnchors[group.id];
      const colour = overrides[anchor] ?? generated[anchor];
      if (profile && group.id === "neutral") {
        // Stretch the catalogue's neutral steps between this theme's ink and paper,
        // keeping 600 exact in either direction of the light/dark scale.
        if (id === anchor) return resolved[id] = colour;
        const midpoint = toRgb(tokenById.get(anchor)![mode])[0];
        const stop = toRgb(token[mode])[0];
        const end = stop > midpoint ? "white" : "black";
        const originalEnd = toRgb(tokenById.get(end)![mode])[0];
        return resolved[id] = hex(mix(toRgb(colour), toRgb(resolve(end)), (stop - midpoint) / (originalEnd - midpoint)));
      }
      return resolved[id] = colour ? familyShade(group, token, mode, colour) : token[mode];
    }
    if (id in generated) return resolved[id] = generated[id];
    const role = profile && profileRoles[id];
    if (role) return resolved[id] = resolve(role);
    if (profile && id === "focus-border") return resolved[id] = resolve(mode === "light" ? "accent-1-900" : "brand-primary");
    if (!token.alias) return resolved[id] = token[mode];
    const target = resolve(token.alias);
    return resolved[id] = token[mode].length === 9 ? target.slice(0, 7) + token[mode].slice(7) : target;
  }
  for (const id of tokenById.keys()) resolve(id);
  if (!profile) {
    // Keep Intercept's production shades wherever the Studio palette left them untouched.
    for (const [id, token] of tokenById) {
      const stock = token.stock?.[mode];
      if (!stock || resolved[id] !== token[mode] || Object.hasOwn(overrides, id)) continue;
      const family = tokenFamily.get(id) ?? primaryFamily.get(id);
      if (family) {
        const anchor = familyAnchors[family.id];
        const generatedAnchor = generated[anchor];
        if (Object.hasOwn(overrides, anchor) || (generatedAnchor && generatedAnchor !== tokenById.get(anchor)?.[mode])) continue;
      }
      resolved[id] = stock;
    }
  }
  // Follow the final colours, including Intercept's stock substitutions.
  for (const [id, token] of tokenById) {
    if (!id.endsWith("-blush") || Object.hasOwn(overrides, id)) continue;
    const base = id.slice(0, -6);
    if (profile || id.endsWith("-primary-blush") || resolved[base] !== tokenById.get(base)?.[mode]) {
      resolved[id] = resolved[base] + token[mode].slice(7);
    }
  }
  if (!Object.hasOwn(overrides, "default-shadow")) resolved["default-shadow"] = resolved["neutral-200"];
  if (!Object.hasOwn(overrides, "timeline-icon")) {
    resolved["timeline-icon"] = resolved[mode === "light" ? "default-font" : "brand-primary"];
  }
  return resolved;
}

export function withTokenColour(current: { method: Method; draft: Draft }, mode: Mode, id: string, colour: string) {
  let { method } = current;
  const draft = { ...current.draft };
  if (method === "simple") {
    // Materialise the two-colour inputs in both modes before adding the first
    // override. Keep derived shades and aliases linked to their colour families.
    const preset = presets.find(p => p.name === draft.preset)!;
    draft.seed = preset.accent;
    method = "guided";
    const roles = ["brand-600", "neutral-50", "default-background", "page-background",
      "default-font", "subtext-color", "neutral-border", "focus-border"];
    for (const appearance of ["light", "dark"] as const) {
      const simple = resolvePalette("simple", appearance, current.draft);
      const base = resolvePalette(method, appearance, draft);
      draft[appearance] = Object.fromEntries(roles.filter(key => simple[key] !== base[key]).map(key => [key, simple[key]]));
    }
  }
  draft[mode] = { ...draft[mode], [id]: colour.toUpperCase() };
  return { method, draft };
}

export function readableForeground(colours: Colours, background: string) {
  const surface = toRgb(colours[background]);
  const inkRatio = contrast(toRgb(colours.black), surface);
  const paperRatio = contrast(toRgb(colours.white), surface);
  if (Math.max(inkRatio, paperRatio) >= 4.5) return inkRatio >= paperRatio ? colours.black : colours.white;
  return contrast(black, surface) >= contrast(white, surface) ? "#000000" : "#FFFFFF";
}

export function contrastChecks(colours: Colours) {
  const pair = (label: string, front: string, back: string, minimum = 4.5) => {
    const fg = colours[front] ?? front;
    const bg = colours[back];
    return { label, front, back, fg, bg, minimum, ratio: contrast(toRgb(fg), toRgb(bg)) };
  };
  return [
    pair("Body text", "default-font", "default-background"),
    pair("Action label", readableForeground(colours, "brand-primary"), "brand-primary"),
    pair("Focus ring", "focus-border", "default-background", 3),
    ...["p2", "p3", "p4"].map(id => pair(id.toUpperCase() + " label", readableForeground(colours, id), id)),
    pair("Queue metadata", "subtext-color", "default-background"),
    pair("Workspace breadcrumb", "subtext-color", "neutral-50"),
  ];
}
