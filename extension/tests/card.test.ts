import { createRequire } from "node:module";
import { expect, it } from "vitest";

const { clamp } = createRequire(import.meta.url)("../card.js");

it("keeps the card inside the window wherever it is dropped", () => {
  const size = { w: 344, h: 400 };
  const view = { w: 1000, h: 800 };
  expect(clamp({ right: 16, bottom: 16 }, size, view)).toEqual({ right: 16, bottom: 16 });
  expect(clamp({ right: -500, bottom: 9999 }, size, view)).toEqual({ right: 8, bottom: 392 });
  expect(clamp({ right: 50, bottom: 50 }, size, { w: 300, h: 300 })).toEqual({ right: 8, bottom: 8 });
});
