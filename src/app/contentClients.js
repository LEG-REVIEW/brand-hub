import { clients } from './clients';

// Clients that have content but no brand page in clients.js yet.
const extra = [
  { id: 'sizzlepan', name: 'Sizzle Pan', emoji: '🍳', color: '#B4542B' },
];

// Content-page settings for clients in clients.js. instagram = handle shown in
// the feed preview, zone = label next to the posting time.
const overrides = {
  uglyrice: { name: 'Ugly Rice', color: '#C92A1E', zone: '덴버' },
  inera: { color: '#2446A8' },
  kwkoreanbbq: { color: '#B4501B', zone: '시애틀' },
  illo: { color: '#8A6A12', instagram: 'illo_ubc' },
};

// First brand color that is visible on white.
const visible = (colors = []) =>
  colors.find((h) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const light = (r * 299 + g * 587 + b * 114) / 1000;
    return light > 30 && light < 190;
  }) || '#8A7F70';

export const contentClients = [
  ...extra.filter((e) => !clients.some((c) => c.id === e.id)),
  ...clients.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, color: visible(c.colors), instagram: (c.instagram || '').replace('@', ''), active: c.active, ...overrides[c.id] })),
];

// A client typed in by hand has no entry: its name is its id.
export const clientInfo = (id) => contentClients.find((c) => c.id === id) || { id, name: id, emoji: '🏷️', color: '#8A7F70' };
