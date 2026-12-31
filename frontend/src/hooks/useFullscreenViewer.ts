import React from 'react';

export function useFullscreenViewer(initialOpen = false) {
  const [isOpen, setIsOpen] = React.useState(initialOpen);

  const opener = React.useRef<HTMLElement | null>(null);
  const returnFocus = React.useCallback(() => opener.current, []);
  const openFrom = React.useCallback((element: HTMLElement) => {
    opener.current = element;
    setIsOpen(true);
  }, []);
  const open = React.useCallback((event?: React.MouseEvent<HTMLElement>) => {
    opener.current = event?.currentTarget ?? null;
    setIsOpen(true);
  }, []);

  const close = React.useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    isOpen,
    open,
    openFrom,
    returnFocus,
    close,
    setIsOpen,
  };
}