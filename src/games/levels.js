// Level layouts as data.
// x: horizontal position as a fraction of canvas width.
// y: height of the object's CENTER above the ground, in pixels.
// w, h: block size in pixels.  r: target radius in pixels.
export const levels = [
  {
    // Level 1: one gate with a roof, two targets
    blocks: [
      { x: 0.7, y: 60, w: 30, h: 120 },
      { x: 0.8, y: 60, w: 30, h: 120 },
      { x: 0.75, y: 132, w: 200, h: 24 },
    ],
    targets: [
      { x: 0.75, y: 24, r: 24 },
      { x: 0.75, y: 166, r: 22 },
    ],
  },
  {
    // Level 2: stacked tower and a tall pillar
    blocks: [
      { x: 0.65, y: 50, w: 30, h: 100 },
      { x: 0.65, y: 150, w: 30, h: 100 },
      { x: 0.8, y: 80, w: 30, h: 160 },
    ],
    targets: [
      { x: 0.65, y: 222, r: 22 },
      { x: 0.8, y: 182, r: 22 },
      { x: 0.72, y: 22, r: 22 },
    ],
  },
  {
    // Level 3: two-room house
    blocks: [
      { x: 0.66, y: 55, w: 30, h: 110 },
      { x: 0.78, y: 55, w: 30, h: 110 },
      { x: 0.9, y: 55, w: 30, h: 110 },
      { x: 0.72, y: 121, w: 190, h: 22 },
      { x: 0.84, y: 121, w: 190, h: 22 },
    ],
    targets: [
      { x: 0.72, y: 24, r: 24 },
      { x: 0.84, y: 24, r: 24 },
      { x: 0.72, y: 154, r: 22 },
      { x: 0.84, y: 154, r: 22 },
    ],
  },
];