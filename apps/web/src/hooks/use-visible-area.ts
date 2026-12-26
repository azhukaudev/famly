import { useEffect } from "react";

/**
 * Keeps `--visible-top` and `--visible-height` on the page: the part that the on-screen keyboard
 * leaves free. Safari on iPhone lays the keyboard over the page and tells CSS nothing about it.
 */
export function useVisibleArea() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) {
      return undefined;
    }
    const { style } = document.documentElement;
    let pageTop: number | undefined;
    const clear = () => {
      style.removeProperty("--visible-top");
      style.removeProperty("--visible-height");
    };
    const update = () => {
      // Zooming in also shows less of the page, but then nothing should move.
      if (viewport.scale > 1.01) {
        clear();
        return;
      }
      style.setProperty("--visible-top", `${viewport.offsetTop}px`);
      if (style.getPropertyValue("--visible-height") === `${viewport.height}px`) {
        return;
      }
      style.setProperty("--visible-height", `${viewport.height}px`);
      const field = document.activeElement;
      const inDialog = field?.matches("input, textarea") && field.closest('[role="dialog"]');
      if (inDialog) {
        // The dialog just shrank for the keyboard, and may have cut off its own field.
        field.scrollIntoView({ block: "nearest" });
      }
      // The keyboard covers part of the window. A smaller window doesn't.
      if (window.innerHeight - viewport.height > 100) {
        if (inDialog) {
          pageTop ??= window.scrollY;
        }
      } else if (pageTop !== undefined) {
        // Safari also scrolled the page behind the dialog to show the field.
        window.scrollTo(0, pageTop);
        pageTop = undefined;
      }
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      clear();
    };
  }, []);
}
