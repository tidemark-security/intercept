import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button, DropdownMenu } from '@tidemark-security/ux';
import { Maximize2 } from 'lucide-react';

type Preview = { id: string; label: string; open: (opener: HTMLElement) => void };
const RegisterPreview = createContext<((preview: Preview) => () => void) | null>(null);
const Previews = createContext<readonly Preview[]>([]);

export function TimelinePreviewProvider({ children }: { children: ReactNode }) {
  const [previews, setPreviews] = useState<Preview[]>([]);
  const register = useCallback((preview: Preview) => {
    setPreviews(previous => [...previous, preview]);
    return () => setPreviews(previous => previous.filter(entry => entry.id !== preview.id));
  }, []);
  return <RegisterPreview.Provider value={register}>
    <Previews.Provider value={previews}>{children}</Previews.Provider>
  </RegisterPreview.Provider>;
}

// A preview owns its viewer and registers only while it can actually be opened.
export function TimelineViewerAction({ label, onOpen, children }: {
  label: string; onOpen: Preview['open']; children?: ReactNode;
}) {
  const register = useContext(RegisterPreview);
  const id = useId();
  const open = useRef(onOpen);
  useLayoutEffect(() => { open.current = onOpen; }, [onOpen]);
  useEffect(() => register?.({ id, label, open: opener => open.current(opener) }), [register, id, label]);
  return register ? null : children;
}

export function useTimelinePreviews() {
  return useContext(Previews);
}

export function TimelineFullscreenButton({ previews }: { previews: readonly Preview[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selection = useRef<Preview | null>(null);
  if (!previews.length) return null;
  const props = { ref: trigger, size: 'small', variant: 'neutral-tertiary', icon: <Maximize2 />, className: 'shrink-0' } as const;
  if (previews.length === 1) {
    return <Button {...props} aria-haspopup="dialog" onClick={event => previews[0].open(event.currentTarget)}>Fullscreen</Button>;
  }
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild><Button {...props}>Fullscreen</Button></DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" sideOffset={4} onCloseAutoFocus={event => {
      const preview = selection.current;
      selection.current = null;
      if (preview && trigger.current) {
        event.preventDefault();
        preview.open(trigger.current);
      }
    }}>
      {previews.map(preview => {
        const sameLabel = previews.filter(entry => entry.label === preview.label);
        const label = sameLabel.length > 1
          ? `${preview.label} (${sameLabel.indexOf(preview) + 1})`
          : preview.label;
        return <DropdownMenu.DropdownItem key={preview.id} label={label}
          onSelect={() => { selection.current = preview; }} />;
      })}
    </DropdownMenu.Content>
  </DropdownMenu.Root>;
}
