/**
 * Timelines place entries at their times, join flows at the right moments, give steps their
 * lanes' entries, and report overlaps, bad flows, and labels too wide for their time.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { DiagramBuilder } from "../../../src/diagram/builder.ts";
import { stepFocus } from "../../../src/diagram/drawing.ts";
import { compileFigure } from "../../../src/diagram/figure.ts";
import type { Measure } from "../../../src/figure/font.ts";
import { fixedIcons } from "./fixed-icons.ts";

/** 7 units per character: deterministic stand-in for font measurement. */
const measure: Measure = (text) => text.length * 7;

/** Compile a draw program without steps. */
function drawn(draw: (d: DiagramBuilder) => void) {
  return compileFigure({ draw, steps: [], build: false }, { measure, icons: fixedIcons });
}

test("a flow leaves a span at its end and enters the next at its start, at the axis scale", () => {
  const out = drawn((d) => {
    const a = d.lane("A");
    const b = d.lane("B");
    const first = { on: a, from: 0, to: 3, label: "lock" };
    const next = { on: b, from: 3, to: 5, label: "lock" };
    d.timeline([a, b], [first, next, { from: first, to: next }], { scale: 100 });
  });
  assert.deepEqual(out.diagnostics, []);
  const span = (id: string) => out.nodes.find((n) => n.id === id);
  const first = span("a-lock");
  const next = span("b-lock");
  assert.ok(first && next);
  assert.equal(first.rect.width, 300);
  assert.equal(next.rect.x - first.rect.x, 300);
  const flow = out.edges.find((e) => e.id === "a-lock->b-lock");
  assert.ok(flow);
  const [start, end] = [flow.points[0], flow.points.at(-1)];
  assert.equal(start?.x, first.rect.x + 300);
  assert.equal(end?.x, next.rect.x);
  assert.equal(start?.y, first.rect.y + first.rect.height);
  assert.deepEqual([...stepFocus(["a", "b"], out).elements].sort(), [
    "a",
    "a-lock",
    "a-lock->b-lock",
    "b",
    "b-lock",
  ]);
});

test("ticks are whole numbers when every time is, and the last one carries the unit", () => {
  const out = drawn((d) => {
    const a = d.lane("A");
    d.timeline([a], [{ on: a, from: 0, to: 6 }], { unit: "ms", scale: 100 });
  });
  const axis = out.nodes.find((n) => n.shape === "axis");
  assert.deepEqual(
    axis?.lines.map((l) => l.text),
    ["0", "1", "2", "3", "4", "5", "6 ms"],
  );
});

test("an overlap on a lane, a flow on one lane, and a flow to an unknown entry are reported", () => {
  const out = drawn((d) => {
    const a = d.lane("A");
    const b = d.lane("B");
    const one = { on: a, from: 0, to: 3 };
    const two = { on: a, from: 2, to: 4 };
    const three = { on: a, from: 4, to: 5 };
    d.timeline(
      [a, b],
      [one, two, three, { from: one, to: three }, { from: one, to: { on: b, from: 0, to: 1 } }],
    );
  });
  const codes = out.diagnostics.map((x) => [x.code, x.subject]);
  assert.deepEqual(codes, [
    ["TIMELINE_OVERLAP", "entries[1]"],
    ["INVALID_ARGUMENT", "entries[3]"],
    ["INVALID_ARGUMENT", "entries[4].to"],
  ]);
  assert.equal(out.nodes.filter((n) => n.shape === "span").length, 2);
  assert.equal(out.edges.length, 0);
});

test("a label wider than its stretch of time is reported with the timeline's fixes", () => {
  const out = drawn((d) => {
    const a = d.lane("A");
    d.timeline([a], [{ on: a, from: 0, to: 1, label: "a label far too long" }], { scale: 40 });
  });
  const overflow = out.diagnostics.find((x) => x.code === "TEXT_OVERFLOW");
  assert.ok(overflow?.message.includes("raise the timeline's scale"));
});

test("a step too small for the axis is reported and the default step used, without hanging", () => {
  const out = drawn((d) => {
    const a = d.lane("A");
    d.timeline([a], [{ on: a, from: 0, to: 10 }], { step: 0.000001 });
  });
  assert.deepEqual(
    out.diagnostics.map((d) => d.code),
    ["INVALID_ARGUMENT"],
  );
  const axis = out.nodes.find((n) => n.shape === "axis");
  assert.deepEqual(
    axis?.lines.map((l) => l.text),
    ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  );
});
