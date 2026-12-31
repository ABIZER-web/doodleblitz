export const GAME_MODES = {
  classic: {
    id: 'classic',
    name: 'Classic',
    badge: 'Balanced',
    description: 'Standard draw & guess with progressive letter hints.',
    defaultDrawTime: 80,
    defaultHints: 2,
    scoreMultiplier: 1,
    color: '#2563eb',
  },
  blitz: {
    id: 'blitz',
    name: 'Blitz Speed',
    badge: 'Fast 35s',
    description: 'Rapid-fire 35-second rounds with 1.5x bonus points!',
    defaultDrawTime: 35,
    defaultHints: 1,
    scoreMultiplier: 1.5,
    color: '#ea580c',
  },
  no_hints: {
    id: 'no_hints',
    name: 'Blind / No Hints',
    badge: 'Hardcore',
    description: 'Zero letter hints revealed. Pure drawing & guessing skill!',
    defaultDrawTime: 70,
    defaultHints: 0,
    scoreMultiplier: 1.75,
    color: '#9333ea',
  },
  chill: {
    id: 'chill',
    name: 'Chill Studio',
    badge: '120s + 3 Hints',
    description: 'Relaxed 120-second timer with up to 3 helpful letter hints.',
    defaultDrawTime: 120,
    defaultHints: 3,
    scoreMultiplier: 0.85,
    color: '#059669',
  },
};

export const AVATAR_COLORS = [
  '#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#f472b6',
  '#fb7185', '#fb923c', '#facc15', '#4ade80', '#a3e635',
  '#94a3b8', '#f87171',
];

export const AVATAR_EYES = [
  { id: 'happy', label: 'Happy' },
  { id: 'wink', label: 'Wink' },
  { id: 'cool', label: 'Shades' },
  { id: 'wide', label: 'Surprised' },
  { id: 'sleepy', label: 'Chill' },
  { id: 'star', label: 'Starry' },
  { id: 'angry', label: 'Fierce' },
  { id: 'dizzy', label: 'Dizzy' },
];

export const AVATAR_MOUTHS = [
  { id: 'smile', label: 'Smile' },
  { id: 'grin', label: 'Big Grin' },
  { id: 'tongue', label: 'Playful' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'oh', label: 'Surprised' },
  { id: 'cat', label: 'Cat' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'flat', label: 'Poker' },
];

export const AVATAR_HATS = [
  { id: 'none', label: 'None' },
  { id: 'crown', label: 'Crown' },
  { id: 'cap', label: 'Cap' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'halo', label: 'Halo' },
  { id: 'horns', label: 'Horns' },
  { id: 'antenna', label: 'Antenna' },
  { id: 'bow', label: 'Bow' },
];

export const PALETTE_COLORS = [
  '#ffffff', '#d4d4d8', '#ef4444', '#f97316', '#facc15', '#4ade80', '#22d3ee', '#3b82f6', '#a855f7', '#ec4899', '#a16207', '#78350f', '#000000',
  '#e4e4e7', '#71717a', '#991b1b', '#c2410c', '#ca8a04', '#15803d', '#0e7490', '#1d4ed8', '#6b21a8', '#be185d', '#713f12', '#451a03', '#27272a',
];

export const BOT_PROFILES = [
  { id: 'bot-1', name: 'PixelFox', color: '#fb923c', eyes: 'wink', mouth: 'grin', hat: 'cap' },
  { id: 'bot-2', name: 'SketchCat', color: '#c084fc', eyes: 'star', mouth: 'cat', hat: 'bow' },
  { id: 'bot-3', name: 'InkWizard', color: '#38bdf8', eyes: 'cool', mouth: 'mustache', hat: 'halo' },
  { id: 'bot-4', name: 'NeonPanda', color: '#4ade80', eyes: 'happy', mouth: 'tongue', hat: 'beanie' },
];
