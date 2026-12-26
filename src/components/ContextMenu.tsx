import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../lib/cn";
import { motion as m } from "../lib/motion";
import { useDismissLayer } from "../lib/layers";
import { guardRelease } from "../lib/releaseGuard";
import type { Point } from "../lib/useLongPress";

export type { Point };

export interface ContextMenuProps {
  /** The menu body — reuse MenuItem / MenuSeparator / MenuLabel. */
  menu: ReactNode;
  /** ms to hold before it opens on touch. Default 450. */
  longPressDelay?: number;
  /** Fires when the menu opens and closes — use it to mark the target as held. */
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Right-click on desktop, long-press on touch — one component for both, which is what
 * the app writes by hand at every message and library item. Opens at the pointer and
 * flips to stay on screen.
 */
export function ContextMenu({ menu, longPressDelay = 450, onOpenChange, disabled, className, children }: ContextMenuProps) {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fingerDown = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const release = useCallback(() => {
    fingerDown.current = false;
    clear();
  }, [clear]);

  useEffect(() => {
    if (!point) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    /* Capture, so a click inside the menu still closes it after the item handles it. */
    const onPointerDown = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    const onScroll = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) close();
    };
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point]);

  useEffect(() => clear, [clear]);
  useDismissLayer(point !== null, () => close());

  const open = (x: number, y: number) => {
    if (fingerDown.current) guardRelease();
    setPoint({ x, y });
    onOpenChange?.(true);
  };

  const close = () => {
    setPoint(null);
    onOpenChange?.(false);
  };

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!point || !panel) return;
    panel.style.left = `${Math.max(8, Math.min(point.x, window.innerWidth - panel.offsetWidth - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(point.y, window.innerHeight - panel.offsetHeight - 8))}px`;
  }, [point]);

  if (disabled) return <>{children}</>;

  return (
    <>
      <div
        className={cn("contents", className)}
        onContextMenu={(event) => {
          event.preventDefault();
          clear();
          open(event.clientX, event.clientY);
        }}
        onPointerDown={(event) => {
          fingerDown.current = event.pointerType === "touch";
          if (!fingerDown.current) return;
          origin.current = { x: event.clientX, y: event.clientY };
          clear();
          timer.current = window.setTimeout(() => open(event.clientX, event.clientY), longPressDelay);
        }}
        onPointerMove={(event) => {
          if (!origin.current) return;
          const moved = Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y);
          if (moved > 10) clear();
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {children}
      </div>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {point && (
            <motion.div
              ref={panelRef}
              role="menu"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={m.instant}
              style={{ top: point.y, left: point.x }}
              onClick={close}
              className="scrollbar-thin fixed z-[80] max-h-[calc(100dvh-1rem)] min-w-56 overflow-y-auto origin-top-left rounded-xl border border-line bg-surface-2 p-1 shadow-raised"
            >
              {menu}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

export interface PointMenuProps {
  /** Where to open, in viewport pixels; null closes it. */
  point: Point | null;
  onClose: () => void;
  children: ReactNode;
}

/** The context menu's panel on its own, for a list that shares one menu between many rows. */
export function PointMenu({ point, onClose, children }: PointMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useDismissLayer(point !== null, onClose);

  useEffect(() => {
    if (!point) return;
    const returnTo = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    const outside = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        closeRef.current();
        if (returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true });
        return;
      }
      const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!step || items.length === 0) return;
      event.preventDefault();
      const index = items.indexOf(document.activeElement as HTMLElement);
      items[index < 0 ? (step > 0 ? 0 : items.length - 1) : (index + step + items.length) % items.length]?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", outside, true);
    };
  }, [point]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!point || !panel) return;
    panel.style.left = `${Math.max(8, Math.min(point.x, window.innerWidth - panel.offsetWidth - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(point.y, window.innerHeight - panel.offsetHeight - 8))}px`;
  }, [point]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {point && (
        <motion.div
          key={`${point.x}:${point.y}`}
          ref={panelRef}
          role="menu"
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={m.instant}
          style={{ top: point.y, left: point.x }}
          onContextMenu={(event) => event.preventDefault()}
          className="scrollbar-thin fixed z-[80] max-h-[calc(100dvh-1rem)] min-w-56 max-w-80 overflow-y-auto origin-top-left rounded-xl border border-line bg-surface-2 p-1 shadow-raised outline-none"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
