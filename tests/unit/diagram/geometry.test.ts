/** Plain geometry: the move that parts two rectangles, and segments against rectangles. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { clearingMove, segmentHitsRect } from "../../../src/diagram/geometry.ts";

test("the clearing move is the smaller way out on each axis, with the gap", () => {
  const fixed = { x: 0, y: 0, width: 100, height: 40 };
  assert.deepEqual(clearingMove(fixed, { x: 90, y: 30, width: 50, height: 40 }, 16), {
    x: { by: 26, dir: "right" },
    y: { by: 26, dir: "down" },
  });
  assert.deepEqual(clearingMove(fixed, { x: -40, y: -30, width: 50, height: 40 }, 16), {
    x: { by: 26, dir: "left" },
    y: { by: 26, dir: "up" },
  });
  assert.deepEqual(clearingMove(fixed, { x: 100, y: 0, width: 10, height: 10 }, 6).x, {
    by: 6,
    dir: "right",
  });
});

test("a segment along the shrunk boundary of a rectangle does not hit it", () => {
  const rect = { x: 0, y: 0, width: 100, height: 40 };
  assert.equal(segmentHitsRect({ x: 1, y: -50 }, { x: 1, y: 90 }, rect), false);
  assert.equal(segmentHitsRect({ x: 2, y: -50 }, { x: 2, y: 90 }, rect), true);
  assert.equal(segmentHitsRect({ x: -50, y: 39 }, { x: 150, y: 39 }, rect), false);
});
