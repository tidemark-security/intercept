import { useId, useState, type FormEvent } from "react";
import { Button, TextArea } from "@tidemark-security/ux";

import { useThemePalette } from "@/contexts/ThemeContext";
import { formatThemeDocument, parseThemeDocument } from "@/theme/themeDocument";

export function ThemeJsonForm() {
  const errorId = useId();
  const { palettePreference, setPalettePreference } = useThemePalette();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const saved = palettePreference ? formatThemeDocument(palettePreference) : "";
  const text = draft ?? saved;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setPalettePreference(parseThemeDocument(text));
      setDraft(null);
      setError("");
      setStatus("Theme applied for your account in this browser.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not apply this theme.");
      setStatus("");
    }
  }

  function reset() {
    try {
      setPalettePreference(null);
      setDraft(null);
      setError("");
      setStatus("Restored the Intercept theme.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not reset your theme.");
      setStatus("");
    }
  }

  return (
    <form onSubmit={apply} className="flex w-full min-w-0 max-w-3xl flex-col gap-3">
      <TextArea label="Theme JSON" error={Boolean(error)} className="w-full">
        <TextArea.Input
          value={text}
          onChange={event => {
            setDraft(event.target.value);
            setError("");
            setStatus("");
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          spellCheck={false}
          rows={8}
          className="resize-y font-monospace-body text-monospace-body"
        />
      </TextArea>
      {error && (
        <p id={errorId} role="alert" className="break-words text-caption font-caption text-default-font">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="brand-primary" size="small" disabled={!text.trim() || text === saved}>
          Apply
        </Button>
        <Button type="button" variant="neutral-secondary" size="small" disabled={!palettePreference} onClick={reset}>
          Reset theme
        </Button>
        <span role="status" className="text-caption font-caption text-subtext-color">{status}</span>
      </div>
    </form>
  );
}
