import React, { useCallback, useState } from 'react';

import { cn } from '@/utils/cn';

import { Check, Copy } from 'lucide-react';

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

export function getString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function getNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function getBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function isTrue(value: unknown): boolean {
  return value === true;
}

export function EnrichmentBlockSection({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 border-t border-solid border-neutral-border pt-2">
      <div className="flex items-center gap-2">
        <span className="text-subtext-color">{icon}</span>
        <span className="text-caption-bold font-caption-bold text-default-font">{title}</span>
      </div>
      {children}
    </div>
  );
}

export function EnrichmentInfoRow({
  icon,
  label,
  value,
  secondary,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  secondary?: string;
}) {
  const [isRowHovered, setIsRowHovered] = useState(false);
  const [isPrimaryCopied, setIsPrimaryCopied] = useState(false);
  const [isSecondaryHovered, setIsSecondaryHovered] = useState(false);

  const handlePrimaryCopy = useCallback(() => {
    navigator.clipboard.writeText(value)
      .then(() => {
        setIsPrimaryCopied(true);
        setTimeout(() => setIsPrimaryCopied(false), 2000);
      })
      .catch((error) => {
        console.error('Failed to copy enrichment value:', error);
      });
  }, [value]);

  const handlePrimaryKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    handlePrimaryCopy();
  }, [handlePrimaryCopy]);

  const primaryIconClasses = cn(
    'h-3 w-3 shrink-0 transition-opacity text-default-font',
    {
      'opacity-0': !(isPrimaryCopied || (isRowHovered && !isSecondaryHovered)),
      'opacity-100': isPrimaryCopied || (isRowHovered && !isSecondaryHovered),
    }
  );

  const primaryIcon = isPrimaryCopied
    ? <Check className={primaryIconClasses} />
    : <Copy className={primaryIconClasses} />;

  return (
    <div
      className="flex min-w-0 cursor-pointer items-baseline gap-1.5 rounded-sm py-0.5 hover:bg-neutral-100"
      onMouseEnter={() => setIsRowHovered(true)}
      onMouseLeave={() => {
        setIsRowHovered(false);
        setIsSecondaryHovered(false);
      }}
      onClick={handlePrimaryCopy}
      onKeyDown={handlePrimaryKeyDown}
      title={`Click to copy: ${value}`}
      role="button"
      tabIndex={0}
    >
      <span className="shrink-0 self-center text-subtext-color">{icon}</span>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="text-caption text-subtext-color">
          {label}
        </span>
        <div className="flex min-w-0 items-center gap-1">
          <span className="break-all text-body font-body text-default-font">{value}</span>
          {primaryIcon}
        </div>
        {secondary && (
          <CopyableInfoText
            value={secondary}
            tone="secondary"
            onHoverChange={setIsSecondaryHovered}
          />
        )}
      </div>
    </div>
  );
}

export function CopyableInfoText({
  value,
  tone,
  onHoverChange,
}: {
  value: string;
  tone: 'primary' | 'secondary';
  onHoverChange?: (isHovered: boolean) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
    onHoverChange?.(true);
  }, [onHoverChange]);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    onHoverChange?.(false);
  }, [onHoverChange]);

  const handleCopyValue = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    navigator.clipboard.writeText(value)
      .then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      })
      .catch((error) => {
        console.error('Failed to copy enrichment value:', error);
      });
  }, [value]);

  const iconClasses = cn(
    'h-3 w-3 shrink-0 transition-opacity',
    tone === 'primary' ? 'text-default-font' : 'text-subtext-color',
    { 'opacity-0': !isHovered && !isCopied, 'opacity-100': isHovered || isCopied }
  );

  const textClasses = tone === 'primary'
    ? 'break-all text-body font-body text-default-font'
    : 'break-all text-caption font-caption text-subtext-color';

  const actionIcon = isCopied ? <Check className={iconClasses} /> : <Copy className={iconClasses} />;

  return (
    <button
      type="button"
      className="flex w-fit max-w-full items-start gap-1 rounded-sm text-left"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleCopyValue}
      title={`Click to copy: ${value}`}
    >
      <span className={textClasses}>{value}</span>
      {actionIcon}
    </button>
  );
}
