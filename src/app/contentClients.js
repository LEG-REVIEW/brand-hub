import { clients } from './clients';

// Clients that have content but no brand page in clients.js yet, plus extra
// settings the content page needs. instagram = handle shown in the feed
// preview, zone = label next to the posting time.
const extra = [
  { id: 'uglyrice', name: 'Ugly Rice', emoji: '🍚', color: '#C92A1E', instagram: 'theuglyrice', zone: '덴버' },
  { id: 'inera', name: 'INERA', emoji: '💧', color: '#2446A8', instagram: 'inera_beauty' },
  { id: 'kwkoreanbbq', name: 'KW Korean BBQ House', emoji: '🍖', color: '#8A4B2A' },
  { id: 'sizzlepan', name: 'Sizzle Pan', emoji: '🍳', color: '#B4542B' },
];

// Content-page settings for clients that are already in clients.js.
const overrides = {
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
