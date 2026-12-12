import { lab, measure, poster } from './review.ts';
import { defaultRoles, inactiveParts, type Role } from '../engine/inputs/mix.ts';
import type { Signal } from '../engine/inputs/mapping.ts';
import { MEDIUMS, provenanceLabel, toConfig, type Medium, type Project } from '../engine/studio/project.ts';
import { getPalette } from '../engine/palettes.ts';
import type { Mode } from '../engine/inputs/detect.ts';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const select = (id: string) => byId<HTMLSelectElement>(id);
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
const status = byId('status'),
  cancel = byId('cancel'),
  work = byId('work'),
  comparison = byId('comparison');
const settings = byId<HTMLFieldSetElement>('settings');
const mode = select('mode'),
  sample = select('sample'),
  palette = select('palette'),
  seed = select('seed');
const file = byId<HTMLInputElement>('file'),
  content = byId<HTMLTextAreaElement>('content');
const current = () => lab.corpus.find((x) => x.id === sample.value)!;
const actions = byId<HTMLButtonElement>('add');
const roleHints = {
  line: 'Line · timing and accents',
  texture: 'Texture · strand and surface detail',
  colour: 'Colour · paper and inks',
  structure: 'Structure · gesture, layout and form',
};
let parts: { title: string; signal: Signal }[] = [];
let roles: Role[] = [];
let mood: Project | undefined;
let busy = false;
let pinned = false;
function available() {
  const active = parts.length > 0 || !!mood;
  byId('adjust').hidden = !active && !pinned;
  for (const control of [seed, palette, byId<HTMLButtonElement>('pin')]) control.disabled = !active;
  actions.disabled = !parts.length || parts.length >= 4 || (mode.value === 'sample' && current().kind === 'mood');
  byId('examples').hidden = mode.value !== 'sample';
  byId('paste').hidden = !['text', 'data'].includes(mode.value);
  byId('upload').hidden = !['auto', 'file'].includes(mode.value);
  byId('source').hidden = mode.value !== 'sample' || current().kind === 'mood';
}

// Serialize heavy work and disable downloads while a replacement is pending.
async function run(job: () => Promise<string>) {
  if (busy) return;
  const previous = document.activeElement;
  busy = settings.disabled = true;
  for (const node of [work, comparison]) node.inert = true;
  try {
    status.textContent = await job();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Try a smaller input.';
  } finally {
    cancel.hidden = true;
    cancel.onclick = null;
    busy = settings.disabled = false;
    for (const node of [work, comparison]) node.inert = false;
    work.setAttribute('aria-busy', 'false');
    available();
    if (previous instanceof HTMLElement && document.activeElement === document.body)
      previous.focus({ preventScroll: true });
  }
}
const progress =
  (action: string) =>
  (p = 0) => {
    status.textContent = action + ' · ' + Math.round(100 * p) + '%';
  };

function save(p: Project, medium: Medium) {
  return run(async () => {
    const update = progress('Preparing PNG');
    update();
    const url = URL.createObjectURL(await lab.png(p, medium, 1600, 2000, update));
    const a = element('a');
    a.href = url;
    a.download = 'Imprint-' + medium + '.png';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return 'PNG ready. Check your downloads.';
  });
}

function controls() {
  const list = byId('parts');
  list.replaceChildren();
  if (parts.length < 2) return;
  for (const [i, part] of parts.entries()) {
    const label = element('label', part.title);
    const role = element('select');
    for (const [key, hint] of Object.entries(roleHints)) role.add(new Option(hint, key));
    role.value = roles[i];
    role.onchange = () => {
      roles[i] = role.value as Role;
      run(draw);
    };
    label.append(role);
    const remove = element('button', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove ' + part.title);
    remove.onclick = () => {
      parts.splice(i, 1);
      roles.splice(i, 1);
      controls();
      run(draw);
    };
    const slot = element('div');
    slot.append(label, remove);
    list.append(slot);
  }
}

async function draw() {
  const start = performance.now();
  const p = poster(
    mood ??
      lab.projectFor(
        parts.map((x) => x.signal),
        parts.length > 1 ? roles : undefined
      )
  );
  if (seed.value) p.seed = seed.value;
  if (palette.value) {
    p.palette = palette.value;
    if (p.inputs) p.inputs = { ...p.inputs, inks: undefined };
  }
  const title = mood ? provenanceLabel(p) : parts.map((x) => x.title).join(' + ');
  const heading = element('h2', title);
  const grid = element('div');
  grid.className = 'art';
  const frames = MEDIUMS.map(() => {
    const frame = element('figure');
    frame.append(element('div'));
    grid.append(frame);
    return frame;
  });
  work.replaceChildren(heading, grid);
  const cfg = toConfig(p);
  const detail = element('div');
  detail.className = 'reading';
  const info = element('div');
  const paletteName = p.inputs?.inks ? 'Image colours' : getPalette(p.palette).name;
  info.append(element('strong', paletteName + ' · Seed ' + p.seed), element('p', provenanceLabel(p)));
  detail.append(info);
  const values = element('div');
  const shape = [p.gesture, p.style, p.inputs?.layout, p.inputs?.form].filter(Boolean).join(' · ');
  values.append(
    element('strong', shape),
    element(
      'p',
      cfg.features.onsets.length +
        (cfg.features.onsets.length === 1 ? ' accent · ' : ' accents · ') +
        Math.round(100 * p.texture) +
        '% texture · ' +
        Math.round(100 * p.movement) +
        '% movement'
    )
  );
  detail.append(values);
  work.append(detail);
  for (const [i, { signal: s, title }] of parts.entries()) {
    const row = element('div');
    row.className = 'reading';
    row.append(element('strong', parts.length === 1 ? 'Source measurements' : title + ' · ' + roles[i]));
    const readings = element('div');
    for (const message of [...s.warnings, ...s.explain]) readings.append(element('p', message));
    row.append(readings);
    work.append(row);
  }
  if (parts.length > 1)
    work.append(
      element(
        'p',
        'Measurements describe each source alone. The mix uses the selected roles, with defaults for unassigned roles.'
      )
    );
  for (const i of inactiveParts(
    parts.map((x) => x.signal),
    roles,
    !!palette.value
  )) {
    work.append(
      element(
        'p',
        parts[i].title + ' adds no distinct ' + roles[i] + ' controls here. Try another role or reset the palette.'
      )
    );
  }
  const failures: string[] = [];
  for (const [index, medium] of MEDIUMS.entries()) {
    const frame = frames[index];
    status.textContent = 'Rendering ' + medium.name + '…';
    try {
      const { canvas, id } = await lab.render(p, medium.id, 640, 800);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', title + ' · ' + medium.name);
      const caption = element('figcaption');
      const name = element('strong', medium.name);
      name.append(element('small', id));
      const download = element('button', 'Save PNG');
      download.setAttribute('aria-label', 'Save ' + medium.name + ' PNG');
      download.onclick = () => save(p, medium.id);
      caption.append(name, download);
      frame.replaceChildren(canvas, caption);
    } catch (error) {
      failures.push(medium.name);
      frame.replaceChildren(
        element('p', medium.name + ' unavailable. ' + (error instanceof Error ? error.message : 'Please retry.'))
      );
    }
  }
  return failures.length
    ? failures.join(' and ') + ' unavailable. See the message beside the artwork.'
    : 'Rendered three previews in ' + Math.round(performance.now() - start) + ' ms.';
}

async function transform(append = false) {
  const abort = new AbortController();
  cancel.hidden = false;
  cancel.onclick = () => abort.abort();
  const next = current();
  const update = progress('Measuring');
  update();
  if (mode.value === 'sample' && next.kind === 'mood') {
    mood = await lab.project([next.id]);
    parts = [];
  } else {
    let signal: Signal;
    const example = mode.value === 'sample';
    if (example) signal = await measure(next, abort.signal, update);
    else {
      const raw = ['text', 'data'].includes(mode.value) ? content.value : file.files?.[0];
      if (raw === undefined) throw new Error('Choose a local file first.');
      signal = await lab.analyze(mode.value as Mode, raw, abort.signal, update);
      file.value = content.value = '';
    }
    const type = signal.kind === 'file' ? 'Digital fingerprint' : signal.kind;
    const title = example ? next.title : 'Local ' + type;
    parts = [...(append ? parts : []), { title, signal }];
    mood = undefined;
  }
  cancel.hidden = true;
  roles = parts.length > 1 ? defaultRoles(parts.map((x) => x.signal)) : [];
  if (!append) palette.value = seed.value = '';
  controls();
  available();
  return draw();
}

byId<HTMLFormElement>('controls').onsubmit = (event) => {
  event.preventDefault();
  run(() => transform(event.submitter === actions));
};
palette.onchange = seed.onchange = () => run(draw);
byId('pin').onclick = () => {
  // Snapshot pixels instead of generating three identical scenes again.
  const snapshot = work.cloneNode(true) as HTMLElement;
  const originals = work.querySelectorAll('canvas');
  snapshot
    .querySelectorAll('canvas')
    .forEach((copy, index) => copy.getContext('2d')!.drawImage(originals[index], 0, 0));
  const downloads = work.querySelectorAll('button');
  snapshot.querySelectorAll('button').forEach((copy, index) => {
    copy.onclick = downloads[index].onclick;
    copy.setAttribute('aria-label', 'Pinned · ' + downloads[index].getAttribute('aria-label'));
  });
  comparison.replaceChildren(element('h2', 'Pinned comparison'), ...Array.from(snapshot.children));
  pinned = true;
  status.textContent = 'Pinned below. Choose a new source, palette or seed to compare.';
};
byId('clear').onclick = () => {
  file.value = content.value = seed.value = palette.value = '';
  parts = [];
  roles = [];
  mood = undefined;
  pinned = false;
  work.replaceChildren();
  comparison.replaceChildren();
  controls();
  available();
  status.textContent = 'Cleared. Choose a new input.';
};

// Source inspection only ever reads fixtures, never user files. Rasterize our own examples only.
const source = byId<HTMLDetailsElement>('source');
let inspection = 0;
async function inspect() {
  const node = source.querySelector('div')!;
  const token = ++inspection;
  node.replaceChildren();
  if (!source.open || source.hidden) return;
  const entry = current();
  try {
    const raw = await lab.fixture(entry);
    if (token !== inspection) return;
    if (typeof raw === 'string') node.append(element('pre', raw));
    else if (entry.kind === 'image') {
      const img = element('img');
      img.alt = entry.title;
      img.src = URL.createObjectURL(raw);
      img.onload = img.onerror = () => URL.revokeObjectURL(img.src);
      node.append(img);
    } else if (entry.kind === 'audio') {
      const a = element('audio');
      a.controls = true;
      a.src = '/audio/piano.wav';
      node.append(a);
    } else {
      const bytes = new Uint8Array(await raw.slice(0, 128).arrayBuffer());
      if (token === inspection)
        node.append(
          element(
            'pre',
            raw.size +
              ' bytes · prefix in hex\n' +
              Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ')
          )
        );
    }
  } catch {
    if (token === inspection) node.textContent = 'Could not open example.';
  }
}
source.ontoggle = inspect;
mode.onchange = sample.onchange = () => {
  file.value = content.value = '';
  available();
  inspect();
};
run(transform);
