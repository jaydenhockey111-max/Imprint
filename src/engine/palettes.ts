// Palettes shared by the three families. Grounds and inks were chosen for print:
// every ink holds at least 4.5:1 against its ground except the softest tertiary ink, which is decorative.
export interface Palette {
  id: string;
  name: string;
  ground: string;
  inks: [string, string, string]; // primary, secondary, tertiary
  accent: string;
  dark: boolean;
  // MATTER material for this palette
  material: { color: string; roughness: number; metalness: number; clearcoat: number; sheen: number; pool: string };
}

export const PALETTES: Palette[] = [
  { id: 'bone', name: 'Bone and ink', ground: '#ECE7DC', inks: ['#1C1C1A', '#4A4741', '#8C877C'], accent: '#9A7A43', dark: false,
    material: { color: '#E9E4D8', roughness: 0.42, metalness: 0, clearcoat: 0.5, sheen: 0.2, pool: '#A89F8C' } },
  { id: 'nocturne', name: 'Nocturne', ground: '#11161C', inks: ['#E6DECD', '#A3AFB5', '#5F717D'], accent: '#C9A36A', dark: true,
    material: { color: '#B9BEC2', roughness: 0.22, metalness: 1, clearcoat: 0, sheen: 0, pool: '#3A4148' } },
  { id: 'celadon', name: 'Celadon', ground: '#E1E6DC', inks: ['#1E3934', '#4C7166', '#90AA9E'], accent: '#B0613C', dark: false,
    material: { color: '#9DB8A8', roughness: 0.18, metalness: 0, clearcoat: 1, sheen: 0, pool: '#3E6A5C' } },
  { id: 'oxblood', name: 'Oxblood', ground: '#EDE3D6', inks: ['#4B1713', '#8B3325', '#C38668'], accent: '#22272C', dark: false,
    material: { color: '#7A1F1A', roughness: 0.16, metalness: 0, clearcoat: 1, sheen: 0, pool: '#2E0B09' } },
  { id: 'indigo', name: 'Indigo dye', ground: '#E7E4DA', inks: ['#16233D', '#36537A', '#7C91AB'], accent: '#B5822F', dark: false,
    material: { color: '#2B3F63', roughness: 0.3, metalness: 0, clearcoat: 0.8, sheen: 0, pool: '#0F1830' } },
  { id: 'ember', name: 'Ember', ground: '#191513', inks: ['#EFD8B3', '#D28842', '#8A3A21'], accent: '#F3EADB', dark: true,
    material: { color: '#B07A45', roughness: 0.3, metalness: 1, clearcoat: 0, sheen: 0, pool: '#3B2414' } },
  { id: 'dune', name: 'Dune', ground: '#E5D8C1', inks: ['#4B3824', '#86673F', '#B6986B'], accent: '#2A3935', dark: false,
    material: { color: '#CDB58E', roughness: 0.85, metalness: 0, clearcoat: 0, sheen: 0.4, pool: '#8A6E4A' } },
  { id: 'mineral', name: 'Mineral', ground: '#DCDDD8', inks: ['#121314', '#45484B', '#8B8E90'], accent: '#1F3FD1', dark: false,
    material: { color: '#D3D6D9', roughness: 0.26, metalness: 1, clearcoat: 0, sheen: 0, pool: '#5E6368' } },
];

export function getPalette(id: string, custom?: unknown): Palette {
  const base = PALETTES.find((p) => p.id === id) ?? PALETTES[0];
  if (typeof custom !== 'string' || !/^#[a-f0-9]{6}(,#[a-f0-9]{6}){3}$/i.test(custom)) return base;
  const [a,b,c,accent] = custom.split(',');
  return {...base, inks:[a,b,c], accent, material:{...base.material, color:b, pool:a}};
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
