// Level layouts as data (the 3 core levels, fortified for higher challenge).
// x: horizontal position as a fraction of canvas width.
// y: height of the object's CENTER above the ground, in pixels.
// w, h: block size in pixels.  r: target radius in pixels.
// type: "wood" (default) | "glass" | "stone" | "tnt"
// balls: limited number of balls available for the level.
export const levels = [
  {
    // Level 1: armored gatehouse with upper cage and rear TNT
    balls: 3,
    blocks: [
      { x: 0.66, y: 45, w: 28, h: 90, type: "stone" },
      { x: 0.72, y: 60, w: 24, h: 120, type: "glass" },
      { x: 0.84, y: 60, w: 30, h: 120, type: "stone" },
      { x: 0.78, y: 132, w: 200, h: 24, type: "stone" },
      { x: 0.73, y: 174, w: 22, h: 60, type: "wood" },
      { x: 0.83, y: 174, w: 22, h: 60, type: "wood" },
      { x: 0.78, y: 214, w: 148, h: 20, type: "glass" },
      { x: 0.895, y: 21, w: 42, h: 42, type: "tnt" },
    ],
    targets: [
      { x: 0.78, y: 22, r: 22 },
      { x: 0.78, y: 164, r: 20 },
    ],
  },
  {
    // Level 2: fortified tower and armored bunker
    balls: 4,
    blocks: [
      { x: 0.59, y: 50, w: 30, h: 100, type: "stone" },
      { x: 0.67, y: 55, w: 32, h: 110, type: "stone" },
      { x: 0.67, y: 155, w: 28, h: 90, type: "wood" },
      { x: 0.67, y: 220, w: 26, h: 40, type: "glass" },
      { x: 0.77, y: 60, w: 26, h: 120, type: "wood" },
      { x: 0.89, y: 60, w: 34, h: 120, type: "stone" },
      { x: 0.83, y: 132, w: 196, h: 24, type: "stone" },
      { x: 0.79, y: 179, w: 22, h: 70, type: "glass" },
      { x: 0.87, y: 179, w: 22, h: 70, type: "stone" },
      { x: 0.83, y: 225, w: 140, h: 22, type: "wood" },
      { x: 0.945, y: 21, w: 42, h: 42, type: "tnt" },
    ],
    targets: [
      { x: 0.67, y: 260, r: 20 },
      { x: 0.83, y: 22, r: 22 },
      { x: 0.83, y: 164, r: 20 },
    ],
  },
  {
    // Level 3: two-story stone and wood fortress
    balls: 4,
    blocks: [
      { x: 0.56, y: 40, w: 28, h: 80, type: "stone" },
      { x: 0.64, y: 55, w: 30, h: 110, type: "stone" },
      { x: 0.77, y: 55, w: 28, h: 110, type: "wood" },
      { x: 0.9, y: 55, w: 30, h: 110, type: "stone" },
      { x: 0.705, y: 121, w: 164, h: 22, type: "stone" },
      { x: 0.835, y: 121, w: 164, h: 22, type: "stone" },
      { x: 0.65, y: 177, w: 24, h: 90, type: "glass" },
      { x: 0.77, y: 177, w: 24, h: 90, type: "wood" },
      { x: 0.89, y: 177, w: 24, h: 90, type: "glass" },
      { x: 0.71, y: 233, w: 148, h: 22, type: "wood" },
      { x: 0.83, y: 233, w: 148, h: 22, type: "wood" },
      { x: 0.71, y: 265, w: 42, h: 42, type: "tnt" },
      { x: 0.945, y: 21, w: 42, h: 42, type: "tnt" },
    ],
    targets: [
      { x: 0.705, y: 22, r: 22 },
      { x: 0.835, y: 22, r: 22 },
      { x: 0.71, y: 152, r: 20 },
      { x: 0.83, y: 152, r: 20 },
    ],
  },
];
