// Level layouts as data (3 very complex, multi-tiered fortress levels).
// x: horizontal position as a fraction of canvas width.
// y: height of the object's CENTER above the ground, in pixels.
// w, h: block size in pixels.  r: target radius in pixels.
// type: "wood" (default) | "glass" | "stone" | "tnt"
// balls: limited number of balls available for the level.
export const levels = [
  {
    // Level 1: Iron Gatehouse, 3-Story Central Keep, and Rear TNT Armory
    balls: 4,
    blocks: [
      // Front Shield Rampart & Watchbox
      { x: 0.515, y: 50, w: 24, h: 100, type: "stone" },
      { x: 0.575, y: 50, w: 22, h: 100, type: "stone" },
      { x: 0.545, y: 110, w: 106, h: 20, type: "stone" },
      { x: 0.528, y: 145, w: 16, h: 50, type: "glass" },
      { x: 0.562, y: 145, w: 16, h: 50, type: "glass" },
      { x: 0.545, y: 179, w: 72, h: 18, type: "wood" },

      // Central 3-Story Keep
      { x: 0.635, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.73, y: 55, w: 24, h: 110, type: "stone" },
      { x: 0.825, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.6825, y: 121, w: 118, h: 22, type: "stone" },
      { x: 0.7775, y: 121, w: 118, h: 22, type: "stone" },
      { x: 0.645, y: 172, w: 22, h: 80, type: "wood" },
      { x: 0.73, y: 172, w: 20, h: 80, type: "glass" },
      { x: 0.815, y: 172, w: 22, h: 80, type: "wood" },
      { x: 0.73, y: 222, w: 248, h: 20, type: "wood" },
      { x: 0.69, y: 262, w: 20, h: 60, type: "stone" },
      { x: 0.77, y: 262, w: 20, h: 60, type: "stone" },
      { x: 0.73, y: 252, w: 40, h: 40, type: "tnt" },
      { x: 0.73, y: 301, w: 132, h: 18, type: "stone" },

      // Rear Armory
      { x: 0.885, y: 45, w: 24, h: 90, type: "stone" },
      { x: 0.95, y: 45, w: 24, h: 90, type: "stone" },
      { x: 0.9175, y: 100, w: 112, h: 20, type: "wood" },
      { x: 0.9175, y: 130, w: 40, h: 40, type: "tnt" },
    ],
    targets: [
      { x: 0.6825, y: 20, r: 20 },
      { x: 0.7775, y: 20, r: 20 },
      { x: 0.685, y: 152, r: 20 },
      { x: 0.775, y: 152, r: 20 },
      { x: 0.9175, y: 20, r: 20 },
    ],
  },
  {
    // Level 2: Three-Spire Citadel (West Spire, Central Vault, East Fortress)
    balls: 5,
    blocks: [
      // West 3-Story Spire
      { x: 0.51, y: 50, w: 24, h: 100, type: "stone" },
      { x: 0.58, y: 50, w: 24, h: 100, type: "stone" },
      { x: 0.545, y: 111, w: 116, h: 22, type: "stone" },
      { x: 0.515, y: 162, w: 20, h: 80, type: "wood" },
      { x: 0.575, y: 162, w: 20, h: 80, type: "glass" },
      { x: 0.545, y: 212, w: 108, h: 20, type: "stone" },
      { x: 0.525, y: 252, w: 18, h: 60, type: "stone" },
      { x: 0.565, y: 252, w: 18, h: 60, type: "stone" },
      { x: 0.545, y: 291, w: 84, h: 18, type: "wood" },

      // Central 3-Story Vault
      { x: 0.64, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.71, y: 55, w: 22, h: 110, type: "glass" },
      { x: 0.78, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.71, y: 121, w: 208, h: 22, type: "stone" },
      { x: 0.655, y: 172, w: 22, h: 80, type: "stone" },
      { x: 0.765, y: 172, w: 22, h: 80, type: "stone" },
      { x: 0.71, y: 152, w: 40, h: 40, type: "tnt" },
      { x: 0.71, y: 222, w: 170, h: 20, type: "wood" },
      { x: 0.68, y: 262, w: 18, h: 60, type: "glass" },
      { x: 0.74, y: 262, w: 18, h: 60, type: "glass" },
      { x: 0.71, y: 301, w: 108, h: 18, type: "stone" },

      // East Fortress
      { x: 0.84, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.94, y: 55, w: 28, h: 110, type: "stone" },
      { x: 0.89, y: 121, w: 156, h: 22, type: "stone" },
      { x: 0.85, y: 172, w: 22, h: 80, type: "wood" },
      { x: 0.93, y: 172, w: 22, h: 80, type: "stone" },
      { x: 0.89, y: 222, w: 136, h: 20, type: "stone" },
      { x: 0.89, y: 252, w: 40, h: 40, type: "tnt" },
    ],
    targets: [
      { x: 0.545, y: 20, r: 20 },
      { x: 0.545, y: 142, r: 20 },
      { x: 0.675, y: 20, r: 20 },
      { x: 0.745, y: 20, r: 20 },
      { x: 0.89, y: 20, r: 20 },
      { x: 0.89, y: 152, r: 20 },
    ],
  },
  {
    // Level 3: The Grand Megalith Pyramid (Double Front Barricade + 4-Tier Ziggurat + Rear Pedestal)
    balls: 5,
    blocks: [
      // Double Front Barricade
      { x: 0.485, y: 40, w: 24, h: 80, type: "stone" },
      { x: 0.525, y: 60, w: 24, h: 120, type: "stone" },

      // Tier 1 (4 pillars, 3 bays)
      { x: 0.57, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.68, y: 55, w: 24, h: 110, type: "stone" },
      { x: 0.79, y: 55, w: 24, h: 110, type: "wood" },
      { x: 0.9, y: 55, w: 26, h: 110, type: "stone" },
      { x: 0.625, y: 121, w: 132, h: 22, type: "stone" },
      { x: 0.735, y: 121, w: 132, h: 22, type: "stone" },
      { x: 0.845, y: 121, w: 132, h: 22, type: "stone" },
      { x: 0.735, y: 20, w: 40, h: 40, type: "tnt" },

      // Tier 2 (3 pillars, 2 bays)
      { x: 0.625, y: 177, w: 24, h: 90, type: "stone" },
      { x: 0.735, y: 177, w: 22, h: 90, type: "glass" },
      { x: 0.845, y: 177, w: 24, h: 90, type: "stone" },
      { x: 0.68, y: 232, w: 132, h: 20, type: "wood" },
      { x: 0.79, y: 232, w: 132, h: 20, type: "stone" },

      // Tier 3 (2 pillars, 1 bay)
      { x: 0.685, y: 282, w: 22, h: 80, type: "stone" },
      { x: 0.785, y: 282, w: 22, h: 80, type: "stone" },
      { x: 0.735, y: 332, w: 156, h: 20, type: "stone" },

      // Tier 4 Apex Cap
      { x: 0.705, y: 367, w: 18, h: 50, type: "glass" },
      { x: 0.765, y: 367, w: 18, h: 50, type: "glass" },
      { x: 0.735, y: 401, w: 100, h: 18, type: "stone" },

      // Rear Pedestal
      { x: 0.95, y: 45, w: 30, h: 90, type: "stone" },
    ],
    targets: [
      { x: 0.625, y: 20, r: 20 },
      { x: 0.845, y: 20, r: 20 },
      { x: 0.68, y: 152, r: 20 },
      { x: 0.79, y: 152, r: 20 },
      { x: 0.735, y: 262, r: 20 },
      { x: 0.735, y: 361, r: 19 },
      { x: 0.95, y: 109, r: 19 },
    ],
  },
];
