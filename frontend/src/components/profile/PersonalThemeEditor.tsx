import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Select, TextField } from "@tidemark-security/ux";
import { useTheme, useThemePalette } from "@/contexts/ThemeContext";
import { getApiErrorMessage } from "@/services/apiRequestError";
import { controls, initialDraft, presets, resolvePalette, withTokenColour } from "@/theme/palette";
import { DEFAULT_PALETTE_PREFERENCE, type PalettePreference } from "@/theme/palettePreference";
import { PersonalThemesService } from "@/types/generated/services/PersonalThemesService";
import { ThemeJsonForm } from "./ThemeJsonForm";

const groups = ["Colour families", "Interface roles", "Priorities", "Effects"];
const caption = "text-caption font-caption text-subtext-color";
const disclosure = "cursor-pointer py-3 text-body-bold font-body-bold focus-visible:outline-focus-border";

function paletteKey({ method, draft }: PalettePreference) {
  // PostgreSQL JSONB can return token keys in a different order after a save.
  return JSON.stringify([method, draft.preset, draft.seed, draft.accent, draft.surface,
    Object.entries(draft.light).sort(), Object.entries(draft.dark).sort()]);
}

export function PersonalThemeEditor({ accountId }: { accountId: string }) {
  const { resolvedTheme: mode } = useTheme();
  const { palettePreference, setPalettePreference } = useThemePalette();
  const current = palettePreference ?? DEFAULT_PALETTE_PREFERENCE;
  const colours = resolvePalette(current.method, mode, current.draft);
  const [enteredName, setName] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const client = useQueryClient();
  const queryKey = ["personal-themes", accountId];
  const library = useQuery({ queryKey, queryFn: () => PersonalThemesService.listPersonalThemes() });
  const signature = paletteKey(current);
  const matches = library.data?.filter(theme => paletteKey(theme.document) === signature) ?? [];
  const match = matches.find(theme => theme.name === enteredName) ?? matches[0];
  const name = enteredName ?? match?.name ?? "";
  const saved = library.data?.find(theme => theme.name === name.trim());
  const preset = presets.find(p => paletteKey({ method: current.method, draft: initialDraft(p) }) === signature);
  let selection = preset ? "preset:" + preset.name : "custom";
  if (match && (match.name === name || !preset)) selection = "saved:" + match.name;
  const write = useMutation({
    mutationFn: async (action: "save" | "delete") => {
      const themeName = name.trim();
      if (action === "delete") await PersonalThemesService.deletePersonalTheme({ name: themeName });
      else await PersonalThemesService.savePersonalTheme({ requestBody: { name: themeName, document: { version: 1, ...current } } });
      return { action, themeName };
    },
    onSuccess: async ({ action, themeName }) => {
      setMessage(action === "save" ? `Saved “${themeName}” to your account.` : `Deleted “${themeName}” from your saved themes.`);
      setConfirmDelete(false);
      if (action === "delete") setName("");
      await client.invalidateQueries({ queryKey });
    },
    onError: failure => setError(getApiErrorMessage(failure, "Could not update your saved themes.")),
  });

  function clearFeedback() {
    setError("");
    setMessage("");
    setConfirmDelete(false);
  }

  function apply(preference: PalettePreference | null) {
    clearFeedback();
    try {
      setPalettePreference(preference);
    } catch (failure) {
      setError(getApiErrorMessage(failure, "Could not apply the theme in this browser."));
    }
  }

  function changeColour(id: string, value: string) {
    setName(name);
    apply(withTokenColour(current, mode, id, value));
  }

  return (
    <div className="flex w-full min-w-0 max-w-3xl flex-col gap-4">
      <Select label="Load theme" value={selection} disabled={write.isPending}
        onValueChange={value => {
          const preset = presets.find(p => value === "preset:" + p.name);
          if (preset) {
            setName("");
            apply(preset === presets[0] ? null : { method: "tokens", draft: initialDraft(preset) });
          } else {
            const theme = library.data?.find(t => value === "saved:" + t.name);
            if (theme) { setName(theme.name); apply(theme.document); }
          }
        }} className="w-full max-w-[320px]">
        {selection === "custom" && <Select.Item value="custom" disabled>Custom colours</Select.Item>}
        {presets.map(p => <Select.Item key={p.name} value={"preset:" + p.name}>{p.name}</Select.Item>)}
        {library.data?.map(t => <Select.Item key={t.name} value={"saved:" + t.name}>{t.name} (saved)</Select.Item>)}
      </Select>
      {library.isError && <div role="alert" className={caption}>Could not load your saved themes.{" "}
        <Button size="small" variant="neutral-secondary" onClick={() => void library.refetch()}>Retry</Button>
      </div>}
      <div>
        <h3 className="text-heading-3 font-heading-3 text-default-font">Theme colours</h3>
        <p className={caption}>Editing the {mode} palette. Changes appear across the app as you pick a colour.</p>
      </div>
      <div className="divide-y divide-neutral-border border-y border-neutral-border">
        {groups.map(group => (
          <details key={group} open={group === "Colour families"}>
            <summary className={disclosure}>{group}</summary>
            <div className="grid gap-2 pb-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
              {controls.filter(c => c.group === group).map(control => {
                const colour = colours[control.id];
                const label = control.label.replaceAll("-", " ");
                const opacity = colour.slice(7) || "FF";
                return (
                  <div key={control.id} className="min-w-0 border border-neutral-border px-2 py-1.5">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input type="color" aria-label={label} value={colour.slice(0, 7)}
                        className="h-8 w-9 shrink-0 cursor-pointer bg-transparent focus-visible:outline-focus-border"
                        onInput={event => changeColour(control.id, event.currentTarget.value + (control.alpha ? opacity : ""))} />
                      <span className="min-w-0">
                        <span className="block capitalize text-caption-bold font-caption-bold">{label}</span>
                        <span className="block text-monospace-body font-monospace-body text-subtext-color">{colour}</span>
                      </span>
                    </label>
                    {control.alpha && <label className={`mt-1 flex items-center gap-2 ${caption}`}>
                      Opacity
                      <input type="range" aria-label={`${label} opacity`} min="0" max="255" value={parseInt(opacity, 16)}
                        className="min-w-0 flex-1 accent-brand-primary"
                        onChange={event => changeColour(control.id, colour.slice(0, 7) + Number(event.target.value).toString(16).padStart(2, "0"))} />
                      {Math.round(parseInt(opacity, 16) * 100 / 255)}%
                    </label>}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        if (!name.trim() || !library.isSuccess || write.isPending) return;
        clearFeedback();
        write.mutate("save");
      }}>
        <TextField label="Theme name" className="min-w-0 w-full max-w-[320px]">
          <TextField.Input aria-label="Theme name" maxLength={80} value={name} disabled={write.isPending}
            onChange={event => { setName(event.target.value); clearFeedback(); }} />
        </TextField>
        <Button type="submit" variant="brand-primary" disabled={!name.trim() || !library.isSuccess || write.isPending}>
          {saved ? "Update saved theme" : "Save theme"}
        </Button>
        {saved && <Button type="button" variant="destructive-secondary" disabled={write.isPending} onClick={() => {
          if (confirmDelete) { clearFeedback(); write.mutate("delete"); }
          else setConfirmDelete(true);
        }}>{confirmDelete ? "Confirm delete" : "Delete saved theme"}</Button>}
      </form>
      {error && <p role="alert" className={caption}>{error}</p>}
      {message && <p role="status" className={caption}>{message}</p>}
      <details>
        <summary className={disclosure}>Theme JSON</summary>
        <ThemeJsonForm />
      </details>
    </div>
  );
}
