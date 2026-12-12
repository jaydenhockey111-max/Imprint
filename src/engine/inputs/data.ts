import { InputError } from './errors.ts';

const q = (x: number) => Math.round(255 * Math.min(1, Math.max(-1, x))) / 255 || 0;
const tooLarge = () => new InputError('too-large', 'Use up to 20 MiB, 200,000 rows and 64 columns.');
function checkCell(length: number) {
  if (length > 1_000_000) throw new InputError('too-large', 'Use cells up to one million characters.');
}
const invalid = () => new InputError('corrupt', 'Check the quoting, row widths and numeric values.');
const numberPattern = /^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function numeric(s: string) {
  return numberPattern.test(s) ? Number(s.replaceAll(',', '')) : NaN;
}

// One row at a time, including quoted line breaks. Count unquoted separators to
// distinguish semicolon/tab data with grouped numbers from ordinary CSV.
function delimiter(s: string) {
  let quoted = false,
    lines = 0;
  const counts = new Map([
    ['\t', 0],
    [';', 0],
    [',', 0],
  ]);
  for (let i = 0; i < s.length && lines < 8; i++) {
    if (s[i] === '"') quoted = !quoted;
    else if (!quoted && s[i] === '\n') lines++;
    else if (!quoted && counts.has(s[i])) counts.set(s[i], counts.get(s[i])! + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

function* records(s: string, sep: string) {
  let row: string[] = [],
    i = 0,
    pendingBlanks = 0,
    single = false;
  while (i <= s.length) {
    if (row.length >= 64) throw tooLarge();
    if (s[i] === '"') {
      const start = ++i;
      while (i < s.length) {
        if (s[i] !== '"') i++;
        else if (s[i + 1] === '"') i += 2;
        else break;
      }
      if (i === s.length) throw invalid();
      checkCell(i - start);
      row.push(s.slice(start, i++).replaceAll('""', '"').trim());
    } else {
      const start = i;
      while (i < s.length && s[i] !== sep && s[i] !== '\n' && s[i] !== '\r') {
        if (s[i++] === '"') throw invalid();
      }
      checkCell(i - start);
      row.push(s.slice(start, i).trim());
    }
    const end = s[i++];
    if (end === sep) continue;
    if (end === '\r' && s[i] === '\n') i++;
    if (end !== undefined && end !== '\r' && end !== '\n') throw invalid();
    if (row.length > 1 || row[0]) {
      while (pendingBlanks > 0) {
        yield [''];
        pendingBlanks--;
      }
      single = row.length === 1;
      yield row;
    } else if (single) pendingBlanks++;
    row = [];
  }
}

function median(xs: number[]) {
  xs.sort((a, b) => a - b);
  return (xs[xs.length >> 1] + xs[(xs.length - 1) >> 1]) / 2;
}

// Pearson r on complete pairs. No score for tiny overlaps or constant columns.
function corr(x: ArrayLike<number>, y: ArrayLike<number>, lag = 0) {
  let n = 0,
    a = 0,
    b = 0,
    xx = 0,
    xy = 0,
    yy = 0;
  for (let i = lag; i < x.length; i++) {
    const u = x[i - lag],
      v = y[i];
    if (!Number.isFinite(u + v)) continue;
    n++;
    const dx = u - a,
      dy = v - b;
    a += dx / n;
    b += dy / n;
    xx += dx * (u - a);
    yy += dy * (v - b);
    xy += dx * (v - b);
  }
  return n >= 4 && xx * yy > 0 ? xy / Math.sqrt(xx * yy) : null;
}

function ranks(xs: number[]) {
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const out: number[] = [];
  for (let i = 0; i < order.length;) {
    let end = i + 1;
    while (end < order.length && xs[order[i]] === xs[order[end]]) end++;
    for (let j = i; j < end; j++) out[order[j]] = (i + end - 1) / 2;
    i = end;
  }
  return out;
}

// Scale before subtraction to avoid overflow for otherwise valid extremes.
function normalize(x: Float64Array) {
  let low = Infinity,
    high = -Infinity;
  for (const v of x)
    if (Number.isFinite(v)) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
  const scale = Math.max(Math.abs(low), Math.abs(high)) || 1;
  const scaled = x.map((v) => v / scale);
  const norm = scaled.map((v) =>
    Number.isFinite(v) && low === high ? 0.5 : (v - low / scale) / (high / scale - low / scale)
  );
  return { scaled, norm, constant: low === high };
}

function resample(x: Float64Array, count: number) {
  const out: number[] = [];
  let left = -1,
    right = 0;
  for (let i = 0; i < count; i++) {
    const t = (i * (x.length - 1)) / (count - 1);
    while (right < x.length && (right < t || !Number.isFinite(x[right]))) {
      if (Number.isFinite(x[right])) left = right;
      right++;
    }
    out.push(
      left < 0
        ? x[right]
        : right === x.length
          ? x[left]
          : x[left] + ((x[right] - x[left]) * (t - left)) / (right - left)
    );
  }
  return out;
}

export function data(value: string, signal?: AbortSignal) {
  function check() {
    if (signal?.aborted) throw new InputError('cancelled', 'Data analysis cancelled.');
  }
  check();
  const cap = 20 * 1024 * 1024;
  if (value.length > cap || new TextEncoder().encode(value).length > cap) throw tooLarge();
  let s = value.replace(/^\uFEFF/, '');
  if (!s.trim()) throw new InputError('empty', 'Provide at least one number.');
  const json = s.trimStart().startsWith('[');
  if (json) {
    s = s.trim();
    if (!s.endsWith(']')) throw invalid();
    s = s.slice(1, -1).trim();
    if (!s) throw new InputError('empty', 'The array is empty.');
  }
  function* input() {
    if (!json) return yield* records(s, delimiter(s));
    let start = 0;
    while (start <= s.length) {
      const next = s.indexOf(',', start);
      checkCell((next < 0 ? s.length : next) - start);
      const token = s.slice(start, next < 0 ? s.length : next).trim();
      if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(token) || !Number.isFinite(Number(token)))
        throw invalid();
      yield [token];
      if (next < 0) return;
      start = next + 1;
    }
  }
  const valid = new Uint32Array(64),
    present = new Uint32Array(64);
  let width = 0,
    rows = 0,
    header = false,
    dated = true;
  const dates = new Float64Array(200000);
  for (const row of input()) {
    if (!width) {
      width = row.length;
      if (row.every((v) => !Number.isFinite(numeric(v))) && row.some((v) => /\p{L}/u.test(v))) {
        header = true;
        continue;
      }
    }
    if (row.length !== width) throw invalid();
    if (rows === dates.length) throw tooLarge();
    if ((rows & 4095) === 0) check();
    if (dated && /^\d{4}-\d\d-\d\d$/.test(row[0])) dates[rows] = Date.parse(row[0]);
    else dated = false;
    if (!Number.isFinite(dates[rows])) dated = false;
    for (let c = 0; c < width; c++)
      if (row[c] && !/^(?:na|n\/a|null|nan)$/i.test(row[c])) {
        present[c]++;
        if (Number.isFinite(numeric(row[c]))) valid[c]++;
      }
    rows++;
  }
  const indices = Array.from({ length: width }, (_, i) => i).filter(
    (i) => valid[i] && valid[i] >= 0.8 * present[i]
  );
  if (!indices.length) throw new InputError('empty', 'No numeric column found.');
  const warnings = indices.length > 16 ? ['Only the first 16 numeric columns were used.'] : [];
  const columns = Math.min(indices.length, 16);
  const raw = Array.from({ length: columns }, () => new Float64Array(rows));
  const destination = new Uint32Array(rows);
  if (dated) {
    const order = Array.from({ length: rows }, (_, i) => i).sort((a, b) => dates[a] - dates[b]);
    order.forEach((i, j) => (destination[i] = j));
  }
  let r = 0,
    missing = 0;
  for (const row of input()) {
    if (header) {
      header = false;
      continue;
    }
    if ((r & 4095) === 0) check();
    for (let c = 0; c < columns; c++) {
      const v = numeric(row[indices[c]]);
      if (!Number.isFinite(v)) missing++;
      raw[c][dated ? destination[r] : r] = Number.isFinite(v) ? v : NaN;
    }
    r++;
  }
  if (missing) warnings.push('Missing values interpolated in the artwork. Statistics use observations only.');
  const { constant, scaled, norm } = normalize(raw[0]);
  const curves = raw.map((col, i) => {
    check();
    if (i) raw[i] = normalize(col).norm;
    else raw[i] = norm;
    return resample(raw[i], 96).map(q);
  });
  const field = Array.from({ length: 1536 }, (_, i) => curves[Math.floor(((i % 16) * columns) / 16)][i >> 4]);
  let pairs = 0,
    correlations = 0;
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < i; j++) {
      check();
      const v = corr(raw[i], raw[j]);
      if (v !== null) {
        pairs++;
        correlations += Math.abs(v);
      }
    }
  const values = Array.from(scaled).filter(Number.isFinite);
  const mid = median(values),
    mad = median(values.map((v) => Math.abs(v - mid)));
  const distribution = Array(16).fill(0),
    outliers = new Set<number>();
  let mean = 0,
    m2 = 0,
    m3 = 0,
    m4 = 0;
  const observed: number[] = [];
  for (let i = 0; i < rows; i++)
    if (Number.isFinite(norm[i])) {
      const x = norm[i];
      distribution[Math.min(15, Math.floor(16 * x))]++;
      observed.push(i);
      mean += x / values.length;
      if (values.length >= 5 && Math.abs(scaled[i] - mid) > (3.5 * mad) / 0.67449) outliers.add(q(i / (rows - 1)));
    }
  for (const i of observed) {
    const z = norm[i] - mean;
    m2 += z * z;
    m3 += z ** 3;
    m4 += z ** 4;
  }
  // Bound Theil–Sen work to 128 evenly spaced observed rows. Tied ranks
  // receive their midrank. Full observations inform moments and outliers.
  const n = Math.min(128, observed.length);
  const times = Array.from(
    { length: n },
    (_, i) => observed[Math.round((i * (observed.length - 1)) / Math.max(1, n - 1))]
  );
  const sample = times.map((i) => norm[i]),
    slopes: number[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++) {
      slopes.push(((sample[i] - sample[j]) * (rows - 1)) / (times[i] - times[j]));
    }
  // Local peak, at least three cycles, no interpolation across gaps.
  let lag = 0,
    periodicity = 0;
  const step = Math.max(1, Math.ceil(rows / 2048));
  const trace = Array.from({ length: Math.ceil(rows / step) }, (_, i) => norm[i * step]);
  const ac = Array.from(
    { length: Math.min(258, Math.floor(trace.length / 3) + 2) },
    (_, i) => corr(trace, trace, i) ?? 0
  );
  let trough = ac[1];
  for (let i = 2; i < ac.length - 1; i++) {
    trough = Math.min(trough, ac[i - 1]);
    if (ac[i] > Math.max(0.3, periodicity + 1e-6, ac[i - 1] + 1e-6, trough + 0.15) && ac[i] >= ac[i + 1]) {
      periodicity = ac[i];
      lag = i * step;
    }
  }
  return {
    warnings,
    rows,
    columns,
    constant,
    series: curves[0],
    field,
    lag,
    periodicity: q(periodicity),
    distribution: distribution.map((x) => q(x / values.length)),
    outliers: [...outliers],
    trend: q(slopes.length ? median(slopes) : 0),
    trendStrength: q(Math.abs(corr(ranks(sample), ranks(times)) ?? 0)),
    variability: q(mad / Math.max(1e-12, Math.abs(mid))),
    smoothness: q(corr(norm, norm, 1) ?? 0),
    skew: !constant && m2 ? q((m3 * Math.sqrt(values.length)) / m2 ** 1.5 / 4) : 0,
    kurtosis: !constant && m2 ? q(((m4 * values.length) / (m2 * m2) - 3) / 12) : 0,
    correlation: q(correlations / Math.max(1, pairs)),
    correlationPairs: pairs,
    missingShare: q(missing / (rows * columns)),
  };
}
