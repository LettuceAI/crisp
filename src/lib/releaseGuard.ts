/**
 * Keep the finger that opened a menu from pressing what appears under it.
 *
 * A long-press opens its menu while the finger is still down, and the browser sends the
 * click of that touch to whatever is under the finger when it lifts: a row of the menu.
 * Call this as the menu opens; it lasts until the finger lifts.
 */
export function guardRelease(): void {
  const stop = () => {
    window.removeEventListener("touchend", onTouchEnd, true);
    window.removeEventListener("touchcancel", stop, true);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("contextmenu", onContextMenu, true);
  };
  const onTouchEnd = (event: Event) => {
    if (event.cancelable) event.preventDefault();
    stop();
  };
  const onContextMenu = (event: Event) => event.preventDefault();
  window.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
  window.addEventListener("touchcancel", stop, true);
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("contextmenu", onContextMenu, true);
}
