// Procedural stroke-by-stroke drawings for AI bots on an 800x540 canvas

function circlePts(cx, cy, r, steps = 28) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function rectPts(x, y, w, h) {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
    { x, y },
  ];
}

const PRESET_DRAWINGS = {
  sun: [
    { color: '#facc15', size: 12, pts: circlePts(400, 250, 85) },
    { type: 'fill', x: 400, y: 250, color: '#fde047' },
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return {
        color: '#f97316',
        size: 10,
        pts: [
          { x: 400 + Math.cos(a) * 105, y: 250 + Math.sin(a) * 105 },
          { x: 400 + Math.cos(a) * 160, y: 250 + Math.sin(a) * 160 },
        ],
      };
    }),
  ],
  house: [
    { color: '#1e293b', size: 10, pts: rectPts(270, 230, 260, 210) },
    { type: 'fill', x: 400, y: 340, color: '#fef3c7' },
    { color: '#dc2626', size: 10, pts: [{ x: 240, y: 230 }, { x: 400, y: 110 }, { x: 560, y: 230 }, { x: 240, y: 230 }] },
    { type: 'fill', x: 400, y: 180, color: '#ef4444' },
    { color: '#78350f', size: 9, pts: rectPts(370, 330, 60, 110) },
    { type: 'fill', x: 400, y: 390, color: '#92400e' },
    { color: '#0284c7', size: 8, pts: rectPts(295, 270, 50, 50) },
    { color: '#0284c7', size: 8, pts: rectPts(455, 270, 50, 50) },
  ],
  cheese: [
    { color: '#ca8a04', size: 10, pts: [{ x: 220, y: 320 }, { x: 560, y: 240 }, { x: 560, y: 380 }, { x: 220, y: 380 }, { x: 220, y: 320 }] },
    { color: '#ca8a04', size: 10, pts: [{ x: 220, y: 320 }, { x: 420, y: 180 }, { x: 560, y: 240 }] },
    { type: 'fill', x: 400, y: 320, color: '#facc15' },
    { type: 'fill', x: 400, y: 240, color: '#fde047' },
    { color: '#a16207', size: 8, pts: circlePts(320, 340, 18) },
    { color: '#a16207', size: 8, pts: circlePts(440, 315, 24) },
    { color: '#a16207', size: 8, pts: circlePts(500, 355, 14) },
  ],
  cat: [
    { color: '#1e293b', size: 10, pts: circlePts(400, 270, 105) },
    { color: '#1e293b', size: 10, pts: [{ x: 315, y: 195 }, { x: 295, y: 105 }, { x: 365, y: 168 }] },
    { color: '#1e293b', size: 10, pts: [{ x: 485, y: 195 }, { x: 505, y: 105 }, { x: 435, y: 168 }] },
    { type: 'fill', x: 400, y: 270, color: '#fb923c' },
    { color: '#1e293b', size: 10, pts: circlePts(360, 250, 10) },
    { color: '#1e293b', size: 10, pts: circlePts(440, 250, 10) },
    { color: '#ec4899', size: 10, pts: [{ x: 390, y: 282 }, { x: 410, y: 282 }, { x: 400, y: 295 }, { x: 390, y: 282 }] },
    { color: '#1e293b', size: 7, pts: [{ x: 260, y: 275 }, { x: 340, y: 285 }] },
    { color: '#1e293b', size: 7, pts: [{ x: 260, y: 300 }, { x: 340, y: 298 }] },
    { color: '#1e293b', size: 7, pts: [{ x: 540, y: 275 }, { x: 460, y: 285 }] },
    { color: '#1e293b', size: 7, pts: [{ x: 540, y: 300 }, { x: 460, y: 298 }] },
  ],
  rocket: [
    { color: '#1e293b', size: 10, pts: [{ x: 400, y: 80 }, { x: 465, y: 190 }, { x: 465, y: 360 }, { x: 335, y: 360 }, { x: 335, y: 190 }, { x: 400, y: 80 }] },
    { type: 'fill', x: 400, y: 250, color: '#e2e8f0' },
    { color: '#ef4444', size: 10, pts: [{ x: 335, y: 290 }, { x: 275, y: 380 }, { x: 335, y: 360 }] },
    { color: '#ef4444', size: 10, pts: [{ x: 465, y: 290 }, { x: 525, y: 380 }, { x: 465, y: 360 }] },
    { color: '#38bdf8', size: 10, pts: circlePts(400, 220, 32) },
    { type: 'fill', x: 400, y: 220, color: '#7dd3fc' },
    { color: '#f97316', size: 12, pts: [{ x: 355, y: 365 }, { x: 380, y: 450 }, { x: 400, y: 410 }, { x: 425, y: 460 }, { x: 445, y: 365 }] },
  ],
  tree: [
    { color: '#78350f', size: 12, pts: rectPts(370, 290, 60, 170) },
    { type: 'fill', x: 400, y: 360, color: '#92400e' },
    { color: '#15803d', size: 12, pts: circlePts(400, 210, 105) },
    { type: 'fill', x: 400, y: 210, color: '#22c55e' },
    { color: '#ef4444', size: 14, pts: circlePts(365, 190, 10) },
    { color: '#ef4444', size: 14, pts: circlePts(440, 230, 10) },
    { color: '#ef4444', size: 14, pts: circlePts(395, 150, 10) },
  ],
  heart: [
    {
      color: '#e11d48',
      size: 12,
      pts: [
        { x: 400, y: 420 },
        { x: 240, y: 280 },
        { x: 230, y: 170 },
        { x: 310, y: 120 },
        { x: 400, y: 185 },
        { x: 490, y: 120 },
        { x: 570, y: 170 },
        { x: 560, y: 280 },
        { x: 400, y: 420 },
      ],
    },
    { type: 'fill', x: 400, y: 270, color: '#f43f5e' },
  ],
  boat: [
    { color: '#1e293b', size: 10, pts: [{ x: 210, y: 330 }, { x: 590, y: 330 }, { x: 530, y: 410 }, { x: 270, y: 410 }, { x: 210, y: 330 }] },
    { type: 'fill', x: 400, y: 370, color: '#92400e' },
    { color: '#1e293b', size: 10, pts: [{ x: 400, y: 330 }, { x: 400, y: 120 }] },
    { color: '#ef4444', size: 10, pts: [{ x: 400, y: 125 }, { x: 530, y: 285 }, { x: 400, y: 285 }] },
    { type: 'fill', x: 450, y: 250, color: '#fca5a5' },
    { color: '#0284c7', size: 9, pts: [{ x: 100, y: 425 }, { x: 250, y: 405 }, { x: 400, y: 430 }, { x: 550, y: 405 }, { x: 700, y: 425 }] },
  ],
};

/**
 * Generates deterministic, animated stroke steps for ANY word so AI bots
 * always draw something lively on the canvas.
 */
export function getBotDrawingSteps(word) {
  const key = word.toLowerCase().trim();
  if (PRESET_DRAWINGS[key]) return PRESET_DRAWINGS[key];

  // Deterministic seed from word characters
  let seed = 0;
  for (let i = 0; i < key.length; i++) {
    seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  }
  const colors = ['#1e293b', '#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c'];
  const mainColor = colors[seed % colors.length];
  const accentColor = colors[(seed + 2) % colors.length];
  const steps = [];

  // Base silhouette
  const cx = 400;
  const cy = 260;
  const rx = 110 + (seed % 50);
  const ry = 80 + ((seed >> 3) % 45);
  steps.push({ color: mainColor, size: 10, pts: circlePts(cx, cy, Math.min(rx, ry)) });

  // Inner details based on word length
  const numStrokes = 4 + (key.length % 4);
  for (let s = 0; s < numStrokes; s++) {
    const a1 = ((seed + s * 73) % 360) * (Math.PI / 180);
    const a2 = ((seed + s * 137) % 360) * (Math.PI / 180);
    steps.push({
      color: s % 2 === 0 ? accentColor : mainColor,
      size: 8 + (s % 3) * 3,
      pts: [
        { x: cx + Math.cos(a1) * 70, y: cy + Math.sin(a1) * 70 },
        { x: cx + Math.cos((a1 + a2) / 2) * 140, y: cy + Math.sin((a1 + a2) / 2) * 110 },
        { x: cx + Math.cos(a2) * 90, y: cy + Math.sin(a2) * 90 },
      ],
    });
  }
  return steps;
}
