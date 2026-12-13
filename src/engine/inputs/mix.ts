import type { InputSource, Role } from '../config.ts';
import { getPalette } from '../palettes.ts';
import { hashHex } from '../prng.ts';
import { newProject, quantizeFeatures, type Project } from '../studio/project.ts';
import { InputError } from './errors.ts';
import type { Signal } from './mapping.ts';
export type { Role };

const preferences: Record<Signal['kind'], Role[]> = {
  text: ['line', 'structure', 'texture', 'colour'],
  audio: ['line', 'structure', 'texture', 'colour'],
  file: ['texture', 'structure', 'line', 'colour'],
  data: ['line', 'structure', 'texture', 'colour'],
  image: ['colour', 'texture', 'structure', 'line'],
};
export function defaultRoles(signals: Signal[]): Role[] {
  const assigned: Role[] = [];
  const priority = (s: Signal) => ({ audio: 0, text: 0, image: 1, file: 2, data: 3 })[s.kind];
  for (const i of signals.map((_, i) => i).sort((a, b) => priority(signals[a]) - priority(signals[b]))) {
    assigned[i] = preferences[signals[i].kind].find((role) => !assigned.includes(role))!;
  }
  return assigned;
}

// mix@1: partition competing time sequences into ordered movements. A palette
// has four ink slots, and the structure has four distinct groups of controls.
export function projectFor(signals: Signal[], roles = defaultRoles(signals)): Project {
  if (
    !signals.length ||
    signals.length > 4 ||
    signals.length !== roles.length ||
    roles.some((r) => !preferences.text.includes(r))
  )
    throw new InputError('unsupported', 'Choose one to four inputs and a role for each.');
  const combined = signals.length > 1;
  const group = (role: Role, fallback: Signal) => {
    const matches = signals.filter((_, i) => roles[i] === role);
    return matches.length ? matches : [fallback];
  };
  const base = signals[0];
  const lines = group('line', base);
  const colours = group('colour', base);
  const textures = group('texture', signals.find((s) => s.kind === 'image') ?? base);
  const forms = group('structure', lines[0]).map((s) => s.structure);
  const at = (i: number, n: number) => Math.floor((i * n) / 96);
  const drive = { ...lines[0].drive };
  if (lines.length > 1) {
    drive.envelope = drive.envelope.map((_, i) => lines[at(i, lines.length)].drive.envelope[i]);
    drive.onsets = lines
      .flatMap((s, i) => s.drive.onsets.filter((t) => at(Math.min(95, t * 96), lines.length) === i))
      .slice(0, 96);
    drive.onsetRate = drive.onsets.length / Math.max(0.01, drive.duration);
  }
  const texture = textures[0];
  const field = drive.spectro.map((_, i) => textures[at(i, textures.length)].drive.spectro[i]);
  drive.spectro = field;
  drive.bands =
    textures.length === 1
      ? texture.drive.bands
      : drive.bands.map((_, b) => Math.max(...field.map((row) => row[b])));
  drive.flux = texture.drive.flux;
  drive.flatness = texture.drive.flatness;
  const { palette } = colours[0].structure;
  let inks = colours[0].structure.inks;
  if (colours.length > 1)
    inks = [0, 1, 2, 3]
      .map((i) => {
        const c = colours[i % colours.length].structure,
          pal = getPalette(c.palette, c.inks);
        return [...pal.inks, pal.accent][i];
      })
      .join(',');
  const { gesture, layout, form, direction } = forms[0];
  const { bend, movement } = forms[1 % forms.length];
  const { air, weight } = forms[2 % forms.length];
  const { sheen } = forms[3 % forms.length];
  const style = texture.structure.style;
  const source: InputSource = {
    kind: 'input',
    map: 'map@2',
    ...(combined ? { mix: 'mix@1' } : {}),
    parts: signals.map((s, i) => ({
      type: s.kind,
      adapter: s.kind + '@1',
      ...(combined ? { role: roles[i] } : {}),
    })),
  };
  const seed = combined ? hashHex(signals.map((s) => s.seed).join('|')).slice(0, 24) : base.seed;
  return {
    ...newProject(seed),
    mode: 'input',
    gesture,
    bend,
    movement,
    weight,
    air,
    sheen,
    style,
    palette,
    texture: texture.structure.texture,
    branding: false,
    inputs: { features: quantizeFeatures(drive), source, layout, form, direction, ...(inks ? { inks } : {}) },
  };
}

// An override or a source with identical statistics may make a role redundant.
// Compare the actual controls with that part omitted, ignoring seed and ID.
export function inactiveParts(signals: Signal[], roles: Role[], paletteOverride = false): number[] {
  if (signals.length < 2) return [];
  function property(project: Project, role: Role) {
    const { features, layout, form, inks, direction } = project.inputs!;
    switch (role) {
      case 'colour':
        return paletteOverride ? [] : [project.palette, inks];
      case 'texture':
        return [
          features.spectro,
          features.bands,
          features.flux,
          features.flatness,
          project.style,
          project.texture,
        ];
      case 'line':
        return [features.envelope, features.onsets, features.tempo, features.tempoConfidence];
      case 'structure':
        return [
          project.gesture,
          layout,
          form,
          direction,
          project.bend,
          project.movement,
          project.air,
          project.weight,
          project.sheen,
        ];
    }
  }
  const all = projectFor(signals, roles);
  return roles.flatMap((role, i) => {
    const without = projectFor(
      signals.filter((_, j) => i !== j),
      roles.filter((_, j) => i !== j)
    );
    return JSON.stringify(property(all, role)) === JSON.stringify(property(without, role)) ? [i] : [];
  });
}
