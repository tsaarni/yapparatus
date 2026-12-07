/**
 * Pictures of figures: GET /-/api/figures/{page}/{figure} answers with a PNG or SVG of a diagram or
 * chart, a diagram in the light or dark theme and optionally with element ids.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import type { ViteDevServer } from "vite";
import { chartPictureOf, type DrawnChart } from "../../chart/picture.ts";
import { fontMeasure, textOutline } from "../../compiler/font-measure.ts";
import { compilePage } from "../../compiler/page.ts";
import { chartPaint, paints } from "../../compiler/paints.ts";
import {
  encodePicture,
  type PictureFile,
  type PictureFormat,
  pictureFormats,
  pictureWidth,
} from "../../compiler/picture-file.ts";
import { drawingFont } from "../../compiler/stages/charts.ts";
import { pageFigures } from "../../compiler/stages/diagrams.ts";
import { type PictureTheme, pictureThemes } from "../../compiler/theme-values.ts";
import type { CompiledDiagram } from "../../diagram/drawing.ts";
import { pictureOf } from "../../diagram/picture.ts";
import { createLogger } from "../../protocol/log.ts";
import { pictureErrors } from "../prompt.ts";
import { HttpError, type Router } from "../router.ts";

const log = createLogger("figures");

/** The fonts a picture's text is measured and outlined with. */
const pictureFonts = () => ({ measure: fontMeasure().measure, outline: textOutline });

/** A diagram's picture in a theme and format, optionally with its element ids. */
export function diagramPicture(
  drawing: CompiledDiagram,
  options: { ids: boolean; theme: PictureTheme; format: PictureFormat; width: number | undefined },
): PictureFile {
  const picture = pictureOf(drawing, { ids: options.ids }, pictureFonts(), paints[options.theme]);
  return encodePicture(picture, options.format, options.width);
}

/** A chart's picture in the light theme, from the drawing the page compiler checked. */
export function chartPicture(
  drawing: DrawnChart,
  format: PictureFormat,
  width?: number,
): PictureFile {
  const picture = chartPictureOf(drawing, pictureFonts(), drawingFont(), chartPaint);
  return encodePicture(picture, format, width);
}

/** Serves `/-/api/figures`, compiling a page first when its drawings are out of date. */
export class FiguresResource {
  private readonly root: string;
  private readonly content: string;
  private readonly server: ViteDevServer;

  constructor(options: { root: string; content: string; server: ViteDevServer }) {
    this.root = options.root;
    this.content = options.content;
    this.server = options.server;
  }

  mount(router: Router) {
    router.on("GET", "/figures/:rest*", async ({ params, query }) => {
      const segments = params.rest?.split("/") ?? [];
      const id = segments.pop() ?? "";
      const page = segments.join("/");
      const address = `/${page}#${id}`;
      if (!page || !id || segments.some((s) => !s || s === "." || s === ".."))
        throw new HttpError(400, pictureErrors.badPath());
      const ids = query.get("ids");
      if (ids !== null && ids !== "true" && ids !== "false")
        throw new HttpError(400, pictureErrors.badIds());
      const theme = (query.get("theme") ?? "light") as PictureTheme;
      if (!pictureThemes.includes(theme)) throw new HttpError(400, pictureErrors.badTheme());
      const format = (query.get("format") ?? "png") as PictureFormat;
      if (!pictureFormats.includes(format)) throw new HttpError(400, pictureErrors.badFormat());
      const widthText = query.get("width");
      const width = widthText === null ? undefined : Number(widthText);
      if (
        width !== undefined &&
        !(Number.isInteger(width) && width >= pictureWidth.min && width <= pictureWidth.max)
      )
        throw new HttpError(400, pictureErrors.badWidth(pictureWidth.min, pictureWidth.max));
      const figures = await this.figuresOf(page);
      if (!figures) throw new HttpError(404, pictureErrors.noPage(page));
      const diagram = figures.diagrams.get(id);
      const chart = figures.charts.has(id);
      if (!diagram && !chart)
        throw new HttpError(
          404,
          pictureErrors.noFigure(address, [...figures.diagrams.keys(), ...figures.charts.keys()]),
        );
      if (!diagram && ids !== null) throw new HttpError(400, pictureErrors.chartIds(address));
      if (!diagram && theme !== "light")
        throw new HttpError(400, pictureErrors.chartTheme(address));
      const drawing = figures.charts.get(id);
      if (diagram ? !diagram.ok : !drawing?.svg)
        throw new HttpError(422, pictureErrors.notDrawn(address));
      const started = performance.now();
      const file = diagram
        ? diagramPicture(diagram, { ids: ids === "true", theme, format, width })
        : chartPicture(drawing as DrawnChart, format, width);
      log.debug(`${address}: ${Math.round(performance.now() - started)} ms`);
      return { status: 200, content: { type: file.type, data: file.data } };
    });
  }

  /**
   * The figures of a page as its text is on disk now. A page edited since it was last compiled,
   * or never compiled, is compiled first.
   */
  private async figuresOf(page: string) {
    const source = `${this.content}/${page}.mdx`;
    const file = path.join(this.root, source);
    if (!existsSync(file)) return undefined;
    try {
      await compilePage(this.server, this.root, `/${source}`);
    } catch (error) {
      const message = error instanceof Error ? (error.message.split("\n")[0] ?? "") : "";
      throw new HttpError(422, pictureErrors.notCompiled(`/${page}`, message));
    }
    return pageFigures.get(file);
  }
}
