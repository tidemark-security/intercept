import {
  controlById,
  initialDraft,
  isStockPalette,
  readableForeground,
  resolvePalette,
  type Colours,
  type Draft,
  type Method,
  type Mode,
} from "./palette";

export interface PalettePreference {
  method: Method;
  draft: Draft;
}

export const PALETTE_PREFERENCE_STORAGE_KEY = "intercept.palette-preference";
export const DEFAULT_PALETTE_PREFERENCE: PalettePreference = { method: "guided", draft: initialDraft() };
const paletteChangeEvent = "intercept:palette-preference";

function accountPaletteKey(accountId: string): string {
  return `${PALETTE_PREFERENCE_STORAGE_KEY}.${accountId}`;
}

export function readAccountPalette(accountId: string): string | null {
  try {
    return window.localStorage.getItem(accountPaletteKey(accountId));
  } catch {
    return null;
  }
}

export function writeAccountPalette(accountId: string, document: string | null): void {
  const key = accountPaletteKey(accountId);
  try {
    if (document === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, document);
  } catch {
    throw new Error("This browser could not save your theme.");
  }
  window.dispatchEvent(new Event(paletteChangeEvent));
}

export function subscribeToPaletteStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(paletteChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(paletteChangeEvent, onChange);
  };
}

const foregrounds = [
  "brand-primary", "brand-300", "brand-600", "accent-1-primary", "error-600",
  "p0", "p1", "p2", "p3", "p4", "p5",
];

export function paletteStyles(colours: Colours, method: Method): Record<`--${string}`, string> {
  const style: Record<`--${string}`, string> = {};
  for (const [id, hex] of Object.entries(colours)) {
    style[`--color-${id}`] = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16)).join(" ");
    if (controlById.get(id)?.alpha || hex.length === 9) {
      style[`--alpha-${id}`] = hex.length === 9 ? String(Number.parseInt(hex.slice(7), 16) / 255) : "1";
    }
  }
  for (const id of foregrounds) {
    style[`--on-${id}`] = id === "brand-primary" && method === "tokens" ? colours.black : readableForeground(colours, id);
  }
  return style;
}

export function applyPalettePreference(preference: PalettePreference, mode: Mode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const custom = !isStockPalette(preference.method, preference.draft);
  if (!custom && !root.hasAttribute("data-palette")) return;

  const colours = resolvePalette(preference.method, mode, preference.draft);
  for (const [name, value] of Object.entries(paletteStyles(colours, preference.method))) {
    if (custom) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
  root.toggleAttribute("data-palette", custom);
}
