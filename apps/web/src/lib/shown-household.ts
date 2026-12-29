/** The request header with the household of the page that sent the request. */
export const HOUSEHOLD_HEADER = "x-household";

const onScreen = () =>
  document.querySelector<HTMLElement>("[data-household]")?.dataset.household ??
  null;

let household: string | null = null;

/**
 * The household this page was loaded with. It stays the same until the browser loads a new page,
 * also while an error covers the layout. Null on the server, and on pages outside of `AppLayout`.
 */
export const shownHousehold = () => {
  if (typeof document === "undefined") {
    return null;
  }

  household ??= onScreen();

  return household;
};

/** False when the browser has to load a new page to show this household. */
export const canShow = (id: string) =>
  typeof document === "undefined" || shownHousehold() === id;
