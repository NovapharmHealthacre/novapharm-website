"use client";

import { useEffect, useRef, useState } from "react";

/** Non-modal navigation stays reversible without trapping links or moving
 * focus away from a destination chosen by the keyboard or pointer. */
export function useNavigationMenu(pathname: string, breakpoint: number) {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia(`(min-width: ${breakpoint}px)`);
    const dismiss = () => setOpen(false);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      dismiss();
      menuButton.current?.focus({ preventScroll: true });
    };
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !menuButton.current?.closest("header")?.contains(event.target)) dismiss();
    };
    desktop.addEventListener("change", dismiss);
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      desktop.removeEventListener("change", dismiss);
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open, breakpoint]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: close on browser back/forward and client navigation.
  useEffect(() => setOpen(false), [pathname]);
  return { open, setOpen, menuButton };
}
