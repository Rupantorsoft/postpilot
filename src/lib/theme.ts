/** Theme preference. "system" follows the OS; it is stored as a missing cookie. */
export type ThemePref = "system" | "light" | "dark";
export const THEME_COOKIE = "pp_theme";

export function parseTheme(value: string | undefined): ThemePref {
  return value === "light" || value === "dark" ? value : "system";
}
