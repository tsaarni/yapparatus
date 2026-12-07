/**
 * This package's theme values, read from its theme file when this module loads: the paints of
 * pictures, and the light paint, width, and type that charts are drawn with.
 */
import { fileURLToPath } from "node:url";
import type { ChartPaint } from "../chart/paint.ts";
import { oklabRamp } from "../chart/ramp.ts";
import { loadThemes, picturePaints } from "./theme-values.ts";

/** The same path from src/compiler/ and from the compiled lib/compiler/. */
const themeFile = fileURLToPath(new URL("../../src/web/style/theme.stylex.ts", import.meta.url));

/** The theme file's roles and constants. */
export const themes = await loadThemes(themeFile);

/** Each theme's diagram paint, as literal values. */
export const paints = picturePaints(themes);

/** A constant in pixels, such as `"12px"`, as a number. */
const pixels = (value: string | undefined) => Number.parseFloat(value ?? "");

/**
 * The width a chart draws at in the widest reading layout: the text column and the breakout,
 * less the figure frame's padding and border, as the Chart component's style computes it.
 */
export const chartWidth =
  pixels(themes.sizes.textWidth) + pixels(themes.sizes.breakout) - 2 * pixels(themes.space.xl) - 2;

/** The type of a chart's text: the theme's sans family at the interface's smallest size. */
export const chartType = {
  family: themes.theme.sans as string,
  size: pixels(themes.fontSize.xs),
  weight: Number(themes.fontWeight.regular),
};

const light = paints.light.colors;

/** A chart's paint in the light theme, as literal colors, with a ramp mixed in OKLab. */
export const chartPaint: ChartPaint = {
  categories: (["category1", "category2", "category3", "category4"] as const).map(
    (token) => light[token],
  ),
  accent: light.accent,
  accentSurface: light.accentSurface,
  text: light.text,
  textBody: light.textBody,
  textMuted: light.textMuted,
  rule: light.borderStrong,
  grid: light.border,
  surface: light.surface,
  ramp: oklabRamp(light.accentSurface, light.accent),
};
