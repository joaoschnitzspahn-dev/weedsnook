/** Catálogo de mesas, tacos e avatares */

export const STARTING_CHIPS = 10000;

export const TABLES = {
  amsterdam: {
    id: 'amsterdam', name: 'Amsterdam', country: 'Holanda',
    shop: 'The Bulldog Lounge',
    desc: 'Coffee shop clássico nos canais',
    felt: { dark: '#1a4d2e', mid: '#2d6a4f', light: '#52b788' },
    wood: { dark: '#3d2314', mid: '#6b4226', light: '#a0724a' },
    rail: '#1a3d2e', accent: '#ff6600', neon: '#ff9f1c',
    price: 0, style: 'classic',
  },
  denver: {
    id: 'denver', name: 'Denver', country: 'Colorado, EUA',
    shop: 'Rocky Mountain High Café',
    desc: 'Mesa moderna nas montanhas',
    felt: { dark: '#1e3a5f', mid: '#2d5a87', light: '#4a90c2' },
    wood: { dark: '#2a1f1a', mid: '#4a3728', light: '#7a6555' },
    rail: '#1a2a3d', accent: '#64b5f6', neon: '#90caf9',
    price: 3000, style: 'modern',
  },
  kingston: {
    id: 'kingston', name: 'Kingston', country: 'Jamaica',
    shop: 'Bob Marley Coffee House',
    desc: 'Vibes reggae no feltro dourado',
    felt: { dark: '#2d4a1e', mid: '#4a7c32', light: '#c9a227' },
    wood: { dark: '#1a0f0a', mid: '#3d2817', light: '#8b6914' },
    rail: '#2d3d1a', accent: '#ffd700', neon: '#ffcc00',
    price: 3500, style: 'reggae',
  },
  barcelona: {
    id: 'barcelona', name: 'Barcelona', country: 'Espanha',
    shop: 'Casa Cannabis BCN',
    desc: 'Feltro terracota mediterrâneo',
    felt: { dark: '#5c2e1a', mid: '#8b4513', light: '#cd853f' },
    wood: { dark: '#2d1810', mid: '#5c3a28', light: '#a67c52' },
    rail: '#3d2010', accent: '#ff6b35', neon: '#ff8c42',
    price: 4000, style: 'mediterranean',
  },
  vancouver: {
    id: 'vancouver', name: 'Vancouver', country: 'Canadá',
    shop: 'Rain City Coffeeshop',
    desc: 'Verde floresta do Pacífico',
    felt: { dark: '#0d3b2e', mid: '#1b5e4a', light: '#2d8a6e' },
    wood: { dark: '#1a2a2a', mid: '#2d4a4a', light: '#5a7a7a' },
    rail: '#0d2b22', accent: '#26a69a', neon: '#4db6ac',
    price: 4500, style: 'pacific',
  },
  montevideo: {
    id: 'montevideo', name: 'Montevidéu', country: 'Uruguai',
    shop: 'Plaza 420 Café',
    desc: 'Lounge suave da plaza',
    felt: { dark: '#2d4a3e', mid: '#5a8a72', light: '#8fbc8f' },
    wood: { dark: '#3d3028', mid: '#6b5a4a', light: '#9a8a7a' },
    rail: '#2d3d35', accent: '#81c784', neon: '#a5d6a7',
    price: 5000, style: 'soft',
  },
  oakland: {
    id: 'oakland', name: 'Oakland', country: 'Califórnia, EUA',
    shop: 'Prop 215 Pool Club',
    desc: 'Mesa premium da Bay Area',
    felt: { dark: '#1a1a2e', mid: '#2d2d5a', light: '#6a5acd' },
    wood: { dark: '#0d0d14', mid: '#1a1a28', light: '#3d3d5c' },
    rail: '#12121f', accent: '#b388ff', neon: '#ea80fc',
    price: 8000, style: 'premium',
  },
};

export const CUES = {
  standard: {
    id: 'standard', name: 'Taco Básico', price: 0,
    desc: 'Taco de madeira do coffee shop',
    powerMult: 1.0, guideMult: 1.0, color: '#8b6914',
    power: null,
  },
  coffee_boost: {
    id: 'coffee_boost', name: 'Coffee Rocket', price: 2500,
    desc: '+10% força na tacada',
    powerMult: 1.10, guideMult: 1.0, color: '#6f4e37',
    power: 'boost',
  },
  amsterdam_ice: {
    id: 'amsterdam_ice', name: 'Canal Freeze', price: 3500,
    desc: 'Guias de mira 30% mais longas',
    powerMult: 1.0, guideMult: 1.30, color: '#4a90c2',
    power: 'guide',
  },
  kingston_fire: {
    id: 'kingston_fire', name: 'Reggae Blaze', price: 4000,
    desc: '+15% força + faíscas douradas',
    powerMult: 1.15, guideMult: 1.0, color: '#ffd700',
    power: 'fire',
  },
  barcelona_spin: {
    id: 'barcelona_spin', name: 'Gaudí Spin', price: 5000,
    desc: '+8% força e +15% guias',
    powerMult: 1.08, guideMult: 1.15, color: '#ff6b35',
    power: 'spin',
  },
  oakland_legend: {
    id: 'oakland_legend', name: 'Bay Legend', price: 10000,
    desc: '+20% força e guias premium',
    powerMult: 1.20, guideMult: 1.25, color: '#b388ff',
    power: 'legend',
  },
};

export const AVATAR_OPTIONS = {
  skins: ['#f5d0a9', '#c68642', '#8d5524', '#5c3a1e', '#ffdbac'],
  hairs: ['none', 'short', 'long', 'dread', 'afro', 'cap'],
  hairColors: ['#1a1a1a', '#2d1f0e', '#8b4513', '#ffd700', '#39ff14', '#ff6ec7'],
  hats: ['none', 'beanie', 'snapback', 'beret', 'rasta'],
  shirts: ['#39ff14', '#ff6ec7', '#ff9f1c', '#4a90c2', '#b388ff', '#111111', '#ffffff'],
};

export function getTable(id) {
  return TABLES[id] || TABLES.amsterdam;
}

export function getCue(id) {
  return CUES[id] || CUES.standard;
}

export function formatChips(n) {
  return n.toLocaleString('pt-BR');
}
