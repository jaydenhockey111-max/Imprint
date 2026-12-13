// Phone-class devices get the smaller memory budgets. navigator.deviceMemory is Chromium-only
// and coarse (≤ 8). Without it, a coarse primary pointer stands in for a phone or tablet.
// This changes only which large inputs are refused, never the artwork made from an input.
export function constrainedDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof memory === 'number') return memory <= 4;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
