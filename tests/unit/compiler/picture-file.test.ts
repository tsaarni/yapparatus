/**
 * Picture files: SVG as written, PNG at two pixels per unit, the format from a file name, and a
 * paint for each theme.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { paints } from "../../../src/compiler/paints.ts";
import { encodePicture, pictureFormatOf } from "../../../src/compiler/picture-file.ts";

const picture = {
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40.4 20" width="40.4" height="20"><rect width="40.4" height="20" fill="#123456"/></svg>',
  width: 40.4,
  height: 20,
};

test("an SVG file is the picture's text, with its size in whole pixels", () => {
  const file = encodePicture(picture, "svg");
  assert.equal(new TextDecoder().decode(file.data), picture.svg);
  assert.deepEqual([file.type, file.width, file.height], ["image/svg+xml", 40, 20]);
});

test("a PNG file has twice the picture's size, as resvg drew it", () => {
  const file = encodePicture(picture, "png");
  const png = Buffer.from(file.data);
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(file.type, "image/png");
  assert.deepEqual([file.width, file.height], [png.readUInt32BE(16), png.readUInt32BE(20)]);
  assert.equal(file.height, 40);
});

test("a width sizes the file, and the height follows", () => {
  const svg = encodePicture(picture, "svg", 101);
  const text = new TextDecoder().decode(svg.data);
  assert.deepEqual([svg.width, svg.height], [101, 50]);
  assert.match(text, /^<svg [^>]*width="101" height="50">/);
  assert.match(text, /<rect width="40.4" height="20"/);
  const png = encodePicture(picture, "png", 101);
  assert.deepEqual([png.width, png.height], [101, 50]);
});

test("a file name's extension names the format in any case", () => {
  assert.equal(pictureFormatOf("docs/flow.SVG"), "svg");
  assert.equal(pictureFormatOf("/tmp/flow.png"), "png");
  assert.equal(pictureFormatOf("flow.jpg"), undefined);
  assert.equal(pictureFormatOf("svg"), undefined);
});

test("the dark paint has the dark theme's surfaces", () => {
  assert.notEqual(paints.dark.colors.surface, paints.light.colors.surface);
  assert.deepEqual(Object.keys(paints.dark.colors), Object.keys(paints.light.colors));
  assert.deepEqual(paints.dark.stroke, paints.light.stroke);
});
