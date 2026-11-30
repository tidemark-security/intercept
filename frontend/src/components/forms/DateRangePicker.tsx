import { useId, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Calendar, ChevronDown } from "lucide-react";
import { Accordion, Button, TextField, ToolbarButton } from "@tidemark-security/ux";
import type { DateRangePickerProps, DateRangeValue } from "@tidemark-security/ux";

import { usePortalContainer } from "@/contexts/PortalContainerContext";
import { useTimezonePreference } from "@/contexts/TimezoneContext";
import {
  getDateRangeLabel,
  getUserTimezone,
  parseDateFilterBound,
  rollingDateRange,
} from "@/utils/dateFilters";

export type { DateRangePickerProps, DateRangeValue } from "@tidemark-security/ux";

const DEFAULT_PRESETS = ["-15m", "-1h", "-24h", "-7d", "-30d", "-90d"];
const accordionHeader = "flex w-full items-center justify-between gap-2 px-3 py-3 text-body-bold font-body-bold text-default-font";
const presetButton = "w-full px-3 py-2 text-left text-body font-body text-default-font hover:bg-neutral-200 focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus-border";

export function DateRangePicker({
  value,
  onChange,
  presets = DEFAULT_PRESETS,
  showAllTime = true,
  size = "small",
  className,
  variant = "neutral-secondary",
  presentation = "button",
  toolbarLabel = "Time",
}: DateRangePickerProps) {
  const { timezonePreference } = useTimezonePreference();
  const portalContainer = usePortalContainer();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [startInput, setStartInput] = useState("");
  const [endInput, setEndInput] = useState("");
  const [error, setError] = useState("");

  const customRange = value && (!value.preset || value.preset === "custom") ? value : null;
  const label = value
    ? getDateRangeLabel(value, timezonePreference)
    : showAllTime ? "All time" : "Select dates";

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setStartInput(customRange?.start ?? "");
      setEndInput(customRange?.end ?? "");
      setError("");
    }
    setOpen(nextOpen);
  }

  function selectRange(range: DateRangeValue | null) {
    onChange(range);
    setOpen(false);
  }

  function applyCustomRange() {
    if (!startInput.trim() || !endInput.trim()) {
      setError("Enter both a start and an end date.");
      return;
    }
    const start = parseDateFilterBound(startInput);
    const end = parseDateFilterBound(endInput);
    if (!start || !end) {
      setError(`Enter a valid ${!start ? "start" : "end"} date, such as 2026-01-01 09:00, -7d, or now.`);
      return;
    }
    if (start.relative !== end.relative) {
      setError("Start and end dates must both be fixed or both be rolling.");
      return;
    }
    if (start.order > end.order) {
      setError("End date must be on or after the start date.");
      return;
    }
    selectRange({ start: start.value, end: end.value, preset: "custom" });
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        {presentation === "toolbar" ? (
          <ToolbarButton
            className={className}
            icon={<Calendar />}
            label={toolbarLabel}
            value={label}
            chevron
            active={!!value}
            title={value ? label : undefined}
          />
        ) : (
          <Button className={className} variant={variant} size={size} icon={<Calendar />} iconRight={<ChevronDown />}>
            {label}
          </Button>
        )}
      </Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content
          aria-label="Time range"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className="z-[var(--z-popover)] max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-md border border-neutral-border bg-neutral-50 shadow-neutral-200-shadow-medium"
        >
          <Accordion
            trigger={<span className={accordionHeader}>Presets<Accordion.Chevron /></span>}
            defaultOpen
          >
            <div className="flex w-full flex-col border-t border-neutral-border">
              {presets.map((preset) => {
                const range = rollingDateRange(preset);
                return range && (
                  <button className={presetButton} key={preset} type="button" onClick={() => selectRange(range)}>
                    {getDateRangeLabel(range, timezonePreference)}
                  </button>
                );
              })}
              {showAllTime && (
                <button className={presetButton} type="button" onClick={() => selectRange(null)}>
                  All time
                </button>
              )}
            </div>
          </Accordion>
          <div className="border-t border-neutral-border">
            <Accordion
              trigger={<span className={accordionHeader}>Custom Range<Accordion.Chevron /></span>}
              defaultOpen={!!customRange}
            >
              <div className="flex w-full flex-col gap-3 border-t border-neutral-border px-3 py-3">
                <p className="text-caption font-caption text-subtext-color">
                  Fixed dates without a timezone use your local timezone ({getUserTimezone()}). For a rolling range, use offsets such as -7d and -3d, or now.
                </p>
                <TextField label="Start date" error={!!error}>
                  <TextField.Input
                    type="text"
                    value={startInput}
                    onChange={(event) => {
                      setStartInput(event.target.value);
                      setError("");
                    }}
                    placeholder="YYYY-MM-DD HH:mm or -7d"
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                  />
                </TextField>
                <TextField label="End date" error={!!error}>
                  <TextField.Input
                    type="text"
                    value={endInput}
                    onChange={(event) => {
                      setEndInput(event.target.value);
                      setError("");
                    }}
                    placeholder="YYYY-MM-DD HH:mm or now"
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                  />
                </TextField>
                {error && (
                  <p id={errorId} role="alert" className="text-caption font-caption text-error-700">{error}</p>
                )}
                <Button className="w-full" size="small" onClick={applyCustomRange}>Apply</Button>
              </div>
            </Accordion>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
