import React from "react";

import { DropdownMenu } from "@/components/overlays/DropdownMenu";
import { ToolbarButton } from "@/components/toolbar";
import { Select } from "@/components/forms/Select";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/utils/cn";
import { PRIORITY_LABELS } from "@/utils/statusLabels";
import type { Priority } from "@/types/generated/models/Priority";

import { BellRing, Check, ChevronDown, ChevronUp, ChevronsDown, ChevronsUp, Flag, Info } from "lucide-react";
// Priority options with uppercase values matching backend enum
const PRIORITY_OPTIONS: {
  value: Priority;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "INFO", icon: Info },
  { value: "LOW", icon: ChevronsDown },
  { value: "MEDIUM", icon: ChevronDown },
  { value: "HIGH", icon: ChevronUp },
  { value: "CRITICAL", icon: ChevronsUp },
  { value: "EXTREME", icon: BellRing },
];

interface PrioritySelectorOptions {
  label?: string;
  className?: string;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export type PrioritySelectorProps = PrioritySelectorOptions & (
  | { presentation?: "form"; value: Priority; onChange: (value: Priority) => void }
  | { presentation: "toolbar"; value: Priority[]; onChange: (value: Priority[]) => void }
);

export function PrioritySelector(props: PrioritySelectorProps) {
  const { label = "Priority", className, disabled = false, open, onOpenChange } = props;
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === "dark";

  if (props.presentation === "toolbar") {
    const { value, onChange } = props;
    const selectedLabel = value.length > 1
      ? value.length + " selected"
      : PRIORITY_LABELS[value[0]] ?? "Any";

    return (
      <DropdownMenu.Root open={open} onOpenChange={onOpenChange}>
        <DropdownMenu.Trigger asChild>
          <ToolbarButton
            className={className}
            icon={<Flag />}
            label={label}
            value={selectedLabel}
            active={value.length > 0}
            chevron
            disabled={disabled}
          />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content side="bottom" align="start" sideOffset={6}>
          {PRIORITY_OPTIONS.map((option) => {
            const selected = value.includes(option.value);
            return (
              <DropdownMenu.DropdownItem
                key={option.value}
                role="menuitemcheckbox"
                aria-checked={selected}
                icon={<option.icon />}
                label={(
                  <span className="flex items-center justify-between gap-2">
                    {PRIORITY_LABELS[option.value]}
                    {selected && <Check aria-hidden="true" />}
                  </span>
                )}
                onSelect={(event) => {
                  event.preventDefault();
                  onChange(selected ? value.filter((priority) => priority !== option.value) : [...value, option.value]);
                }}
              />
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    );
  }

  const { value, onChange } = props;
  return (
    <Select
      className={className}
      label={label}
      variant="outline"
      value={value}
      onValueChange={(val) => onChange(val as Priority)}
      open={open}
      onOpenChange={onOpenChange}
      disabled={disabled}
    >
      {PRIORITY_OPTIONS.map((option) => (
        <Select.Item key={option.value} value={option.value}>
          <div className="flex items-center gap-2">
            <option.icon className={cn(isDarkTheme ? "text-default-font" : "text-neutral-1000")} />
            <span>{PRIORITY_LABELS[option.value]}</span>
          </div>
        </Select.Item>
      ))}
    </Select>
  );
}
