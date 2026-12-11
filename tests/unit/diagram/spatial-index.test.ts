/** The grid the checks use to find nearby elements. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { SpatialIndex } from "../../../src/diagram/compile/spatial-index.ts";

/** A rectangle at x, y with a width and height. */
const rect = (x: number, y: number, width = 10, height = 10) => ({ x, y, width, height });

test("finds items near a rectangle in input order, including touching and oversized ones", () => {
  const index = new SpatialIndex([
    [rect(500, 0)],
    [rect(0, 0)],
    [rect(10, 0)],
    [rect(-1e9, 0, 2e9)],
    [rect(30, 0, -20)],
    [],
  ]);
  assert.deepEqual(index.near(rect(0, 0)), [1, 2, 3, 4]);
  assert.deepEqual(index.near(rect(5000, 5000)), [3]);
  assert.deepEqual(index.near(rect(0, 0, 1e9, 1e9)), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(index.pairs(), [
    [0, 3],
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 3],
    [2, 4],
    [3, 4],
    [3, 5],
  ]);
});
