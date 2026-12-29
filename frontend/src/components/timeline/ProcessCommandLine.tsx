// Commands are evidence. Keep them selectable without a one-click clipboard action.
export function ProcessCommandLine({ command }: { command: string }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <h4 className="text-caption-bold font-caption-bold text-subtext-color">Command line</h4>
      <pre className="cursor-text select-text whitespace-pre-wrap border border-neutral-border bg-default-background p-2 text-monospace-body font-monospace-body [overflow-wrap:anywhere]">{command}</pre>
    </div>
  );
}
