import { createColorScheme, createLocalStorage } from "@ui-sdk/core";

/** Storage key of the chosen scheme. index.html reads it too, to apply the choice before the first paint. */
export const colorSchemeStorageKey = "dotfiles-color-scheme";

/** The user's color scheme: "system", "light" or "dark", on `data-color-scheme` of `<html>`. */
export const colorScheme = createColorScheme({
  storage: createLocalStorage(colorSchemeStorageKey),
  global: true,
});
