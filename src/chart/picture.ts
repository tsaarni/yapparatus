/**
 * A chart's drawing as a standalone SVG picture for an agent: text as glyph outlines, literal
 * colors only, and the legend drawn under it, so a rasterizer needs no fonts or styles.
 */
import {
  GlyphWriter,
  legend,
  legendLayout,
  type Picture,
  type PictureFonts,
  type PlacedGlyph,
} from "../figure/picture.ts";
import type { ChartDrawing } from "./drawing.ts";
import { amountFormat, type ChartLegend } from "./legend.ts";
import type { ChartPaint } from "./paint.ts";
import { type ChartFont, textRuns } from "./text-box.ts";

const svgNamespace = "http://www.w3.org/2000/svg";

/** The ramp in the legend: a bar of its colors between the lowest and the highest amount. */
const ramp = { width: 64, gap: 8, weight: 400, stops: 8 };

/** Attributes a `<text>` sets that only text has: its position, anchor, and font. */
const textOnly = /^(x|y|dx|dy|text-anchor|font-.*|dominant-baseline)$/;

/** Set attributes on an element. */
function set(element: Element, attributes: Record<string, string | number>) {
  for (const [name, value] of Object.entries(attributes))
    element.setAttribute(name, String(Math.round(Number(value) * 100) / 100 || value));
}

/**
 * A color a renderer without CSS can read: `currentColor` as the paint's text color, Plot's
 * background as the surface, and the light half of a `light-dark()` pair.
 */
function plainColor(value: string, paint: ChartPaint): string {
  if (value.toLowerCase() === "currentcolor") return paint.textBody;
  if (value === "var(--plot-background)") return paint.surface;
  const pair = /^light-dark\(\s*([^,]+?)\s*,/.exec(value);
  return pair?.[1] ?? value;
}

/** A chart picture's elements and its glyphs, defined once for the whole picture. */
interface Writer {
  fonts: PictureFonts;
  glyphs: GlyphWriter;
  document: Document;
}

/** A group of `<use>`s of glyphs, with optional attributes such as its fill. */
function glyphGroup(
  writer: Writer,
  placed: readonly PlacedGlyph[],
  attributes: Record<string, string> = {},
): Element {
  const group = writer.document.createElementNS(svgNamespace, "g");
  for (const [name, value] of Object.entries(attributes)) group.setAttribute(name, value);
  for (const { href, x, y } of writer.glyphs.place(placed)) {
    const use = writer.document.createElementNS(svgNamespace, "use");
    use.setAttribute("href", href);
    use.setAttribute("x", x);
    use.setAttribute("y", y);
    group.append(use);
  }
  return group;
}

/** Text as a group of glyphs, with the text's own paint and transform. */
function outlineText(text: Element, writer: Writer, font: ChartFont): Element {
  const attributes: Record<string, string> = {};
  for (const { name, value } of [...text.attributes])
    if (!textOnly.test(name)) attributes[name] = value;
  const placed = textRuns(text, font, writer.fonts.measure).flatMap((run) => {
    const middle = run.baseline - ((font.ascent - font.descent) / 2) * run.font.size;
    return writer.fonts.glyphs(run.text, run.font, run.left, middle);
  });
  return glyphGroup(writer, placed, attributes);
}

/** The legend's categories, each a swatch and its name, in rows as wide as the chart. */
function categoriesOf(
  entries: Extract<ChartLegend, { kind: "categories" }>["entries"],
  width: number,
  writer: Writer,
  font: ChartFont,
  paint: ChartPaint,
): { group: Element; height: number } {
  const { swatch } = legend;
  const { document, fonts } = writer;
  const spec = { family: font.family, ...legend.font };
  const names = entries.map((entry) => entry.value);
  const { places, height } = legendLayout(names, width, font.family, fonts.measure);
  const group = document.createElementNS(svgNamespace, "g");
  entries.forEach((entry, i) => {
    const place = places[i] as (typeof places)[number];
    const rect = document.createElementNS(svgNamespace, "rect");
    set(rect, {
      x: place.swatchX,
      y: place.middle - swatch.height / 2,
      width: swatch.width,
      height: swatch.height,
      rx: swatch.radius,
      fill: entry.color,
    });
    const placed = fonts.glyphs(entry.value, spec, place.wordsX, place.middle);
    group.append(rect, glyphGroup(writer, placed, { fill: paint.textMuted }));
  });
  return { group, height };
}

/** The legend's ramp: the lowest amount, a bar of the ramp's colors, and the highest amount. */
function rampOf(
  low: number,
  high: number,
  writer: Writer,
  font: ChartFont,
  paint: ChartPaint,
): { group: Element; height: number } {
  const { swatch } = legend;
  const { document, fonts } = writer;
  const group = document.createElementNS(svgNamespace, "g");
  const spec = { family: font.family, size: font.size, weight: ramp.weight, tabular: true };
  const middle = legend.marginTop + legend.height / 2;
  const [first, last] = [amountFormat.format(low), amountFormat.format(high)];
  const start = fonts.measure(first, spec) + ramp.gap;
  const gradient = document.createElementNS(svgNamespace, "linearGradient");
  gradient.setAttribute("id", "legend-ramp");
  for (let i = 0; i <= ramp.stops; i++) {
    const stop = document.createElementNS(svgNamespace, "stop");
    set(stop, { offset: i / ramp.stops, "stop-color": paint.ramp(i / ramp.stops) });
    gradient.append(stop);
  }
  const bar = document.createElementNS(svgNamespace, "rect");
  set(bar, {
    x: start,
    y: middle - swatch.height / 2,
    width: ramp.width,
    height: swatch.height,
    rx: swatch.radius,
    fill: "url(#legend-ramp)",
  });
  const placed = [
    ...fonts.glyphs(first, spec, 0, middle),
    ...fonts.glyphs(last, spec, start + ramp.width + ramp.gap, middle),
  ];
  group.append(gradient, bar, glyphGroup(writer, placed, { fill: paint.textMuted }));
  return { group, height: legend.marginTop + legend.height };
}

/** A chart that Plot drew, with its legend. */
export type DrawnChart = ChartDrawing & Required<Pick<ChartDrawing, "svg">>;

/**
 * Draw a chart as the web app shows it in the given paint: the drawing with its text as outlines
 * and the legend under it. The drawing is copied, so it can be drawn again.
 */
export function chartPictureOf(
  drawing: DrawnChart,
  fonts: PictureFonts,
  font: ChartFont,
  paint: ChartPaint,
): Picture {
  const document = drawing.svg.ownerDocument;
  const writer: Writer = { fonts, glyphs: new GlyphWriter(), document };
  const chart = drawing.svg.cloneNode(true) as SVGSVGElement;
  for (const text of [...chart.querySelectorAll("text")])
    text.replaceWith(outlineText(text, writer, font));
  for (const element of [chart, ...chart.querySelectorAll("*")]) {
    element.removeAttribute("style");
    element.removeAttribute("class");
    for (const name of ["fill", "stroke"]) {
      const value = element.getAttribute(name);
      if (value) element.setAttribute(name, plainColor(value, paint));
    }
  }
  const width = Number(chart.getAttribute("width"));
  const height = Number(chart.getAttribute("height"));
  const key =
    drawing.legend?.kind === "categories"
      ? categoriesOf(drawing.legend.entries, width, writer, font, paint)
      : drawing.legend?.kind === "ramp"
        ? rampOf(drawing.legend.low, drawing.legend.high, writer, font, paint)
        : undefined;
  const total = height + (key?.height ?? 0);
  const picture = document.createElementNS(svgNamespace, "svg");
  set(picture, { xmlns: svgNamespace, width, height: total, viewBox: `0 0 ${width} ${total}` });
  const background = document.createElementNS(svgNamespace, "rect");
  set(background, { width, height: total, fill: paint.surface });
  picture.append(background, chart);
  if (key) {
    key.group.setAttribute("transform", `translate(0,${height})`);
    picture.append(key.group);
  }
  const svg = picture.outerHTML.replace(/^<svg[^>]*>/, (open) => open + writer.glyphs.defs());
  return { svg, width, height: total };
}
