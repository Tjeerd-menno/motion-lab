/** Framework-neutral theme settings. CSS is the presentation contract. */
export const themeModes = ["system", "light", "dark"] as const;
export type ThemeMode = typeof themeModes[number];
export const palettes = ["ocean", "violet", "warm", "accessible"] as const;
export type Palette = typeof palettes[number];
export const paletteLabels: Record<Palette, string> = {
  ocean: "Ocean", violet: "Violet", warm: "Warm", accessible: "Colour-vision"
};
export const defaultTheme = { mode: "system", palette: "ocean" } as const;
