// Pure lottery logic: parsing, bet checking, statistics and positional grouping.
export type LotteryKey = "lotofacil" | "lotomania";
export type Game = { concurso: number; nums: number[] };

export const LOTTERIES = {
  lotofacil: {
    key: "lotofacil",
    label: "Lotofácil",
    sheet: "Lotofacil",
    /** Sheet holding the wagers the user placed, one per row. */
    betSheet: "Jogo_Lotofacil",
    betMin: 15,
    betMax: 20,
    agSheet: "Lotofácil_AG",
    maxSheet: "Lotofacil_Max",
    picks: 15,
    betSize: 15,
    /** Lowest score that counts as a hit contest for generated games. */
    minHits: 13,
    max: 25,
    side: 5,
  },
  lotomania: {
    key: "lotomania",
    label: "Lotomania",
    sheet: "Lotomania",
    betSheet: "Jogo_Lotomania",
    betMin: 50,
    betMax: 50,
    agSheet: "Lotomania_AG",
    maxSheet: "Lotomania_Max",
    picks: 20,
    betSize: 50,
    minHits: 20,
    max: 100,
    side: 10,
  },
} as const;
export type Lottery = (typeof LOTTERIES)[LotteryKey];

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const sameSheetName = (a: string, b: string) => norm(a) === norm(b);

/** Lotomania's "00" is stored as 100 so every number maps to a grid cell 1..max. */
export function toNumber(v: unknown, lot: Lottery): number | null {
  if (v == null || (typeof v !== "string" && typeof v !== "number") || String(v).trim() === "")
    return null;
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  if (!Number.isInteger(n)) return null;
  if (lot.max === 100 && (n < 0 || n > 99)) return null;
  const m = lot.max === 100 && n === 0 ? 100 : n;
  return m >= 1 && m <= lot.max ? m : null;
}

/** Rows whose first `picks` cells are all valid distinct numbers become games; headers are skipped. */
export function parseRows(rows: unknown[][], lot: Lottery): Game[] {
  const games: Game[] = [];
  for (const row of rows) {
    const nums: number[] = [];
    for (let i = 0; i < lot.picks; i++) {
      const n = toNumber(row[i], lot);
      if (n === null) break;
      nums.push(n);
    }
    if (nums.length === lot.picks && new Set(nums).size === lot.picks) {
      games.push({ concurso: games.length + 1, nums: [...nums].sort((a, b) => a - b) });
    }
  }
  return games;
}

export function parseBet(text: string, lot: Lottery): number[] {
  const out = new Set<number>();
  for (const t of text.split(/[^0-9]+/)) {
    if (!t) continue;
    const n = toNumber(t, lot);
    if (n !== null) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

export type Bet = { row: number; nums: number[] };

/**
 * Wagers from a Jogo_ sheet: one per row, `betMin`..`betMax` distinct numbers from column A.
 * `row` is the 1-based sheet row; rows that are not a valid wager (headers included) are skipped.
 */
export function parseBetRows(rows: unknown[][], lot: Lottery): Bet[] {
  const bets: Bet[] = [];
  rows.forEach((row, index) => {
    if (!row) return;
    const cells = [...row];
    while (cells.length && (cells[cells.length - 1] == null || cells[cells.length - 1] === ""))
      cells.pop();
    if (cells.length < lot.betMin || cells.length > lot.betMax) return;
    const nums = cells.map((v) => toNumber(v, lot));
    if (nums.some((n) => n === null) || new Set(nums).size !== nums.length) return;
    bets.push({ row: index + 1, nums: (nums as number[]).sort((a, b) => a - b) });
  });
  return bets;
}

/** Validates the drawn result typed by the user: exactly `picks` distinct numbers. */
export function drawError(text: string, lot: Lottery): string | null {
  if (!text.trim()) return null;
  const tokens = text
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean);
  const values = tokens.map((t) => (/^\d{1,3}$/.test(t) ? toNumber(t, lot) : null));
  if (values.some((n) => n === null))
    return `Use dezenas de ${lot.max === 25 ? "01 a 25" : "00 a 99"}.`;
  if (new Set(values).size !== values.length) return "Há dezenas repetidas no resultado.";
  if (values.length !== lot.picks)
    return `O resultado da ${lot.label} tem ${lot.picks} dezenas; você digitou ${values.length}.`;
  return null;
}

/** Prize tiers: Lotofácil pays 11 to 15 points; Lotomania pays 15 to 20 and 0 points. */
export const isPrize = (hits: number, lot: Lottery) =>
  lot.max === 25 ? hits >= 11 : hits >= 15 || hits === 0;

/** Scores every placed wager against one drawn result, best score first. */
export function checkBets(bets: Bet[], draw: number[], lot: Lottery) {
  const drawn = new Set(draw);
  const results = bets
    .map((bet) => {
      const hits = bet.nums.filter((n) => drawn.has(n)).length;
      return { ...bet, hits, prize: isPrize(hits, lot) };
    })
    .sort((a, b) => b.hits - a.hits || a.row - b.row);
  const dist = new Map<number, number>();
  for (const r of results) dist.set(r.hits, (dist.get(r.hits) ?? 0) + 1);
  return {
    results,
    dist: [...dist.entries()].sort((a, b) => b[0] - a[0]),
    prizes: results.filter((r) => r.prize).length,
  };
}

export function checkBet(games: Game[], bet: number[]) {
  const set = new Set(bet);
  const results = games.map((g) => ({
    concurso: g.concurso,
    hits: g.nums.filter((n) => set.has(n)).length,
  }));
  const dist = new Map<number, number>();
  for (const r of results) dist.set(r.hits, (dist.get(r.hits) ?? 0) + 1);
  return { results, dist: [...dist.entries()].sort((a, b) => b[0] - a[0]) };
}

export function frequency(games: Game[], lot: Lottery): number[] {
  const f = new Array<number>(lot.max + 1).fill(0);
  for (const g of games) for (const n of g.nums) f[n] = (f[n] ?? 0) + 1;
  return f;
}

/** Draws since each number last appeared (0 = in the latest draw; games.length = never). */
export function delays(games: Game[], lot: Lottery): number[] {
  const d = new Array<number>(lot.max + 1).fill(games.length);
  for (let n = 1; n <= lot.max; n++) {
    for (let i = games.length - 1; i >= 0; i--) {
      if (games[i]?.nums.includes(n)) {
        d[n] = games.length - 1 - i;
        break;
      }
    }
  }
  return d;
}

export function evenOdd(games: Game[]) {
  const m = new Map<number, number>();
  for (const g of games) {
    const even = g.nums.filter((n) => n % 2 === 0).length;
    m.set(even, (m.get(even) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

export function sumBands(games: Game[], bands = 8) {
  if (!games.length) return [];
  const sums = games.map((g) => g.nums.reduce((a, b) => a + (b === 100 ? 0 : b), 0));
  const lo = Math.min(...sums),
    hi = Math.max(...sums);
  const w = Math.max(1, Math.ceil((hi - lo + 1) / bands));
  const out = Array.from({ length: bands }, (_, i) => ({
    from: lo + i * w,
    to: lo + (i + 1) * w - 1,
    count: 0,
  }));
  for (const s of sums) {
    const b = out[Math.min(bands - 1, Math.floor((s - lo) / w))];
    if (b) b.count++;
  }
  return out.filter((b) => b.from <= hi);
}

/** Position profile: how many numbers fall in each grid row, then each grid column. */
export function profile(nums: number[], lot: Lottery): number[] {
  const v = new Array<number>(lot.side * 2).fill(0);
  for (const n of nums) {
    const i = n - 1;
    const r = Math.floor(i / lot.side),
      c = i % lot.side;
    v[r] = (v[r] ?? 0) + 1;
    v[lot.side + c] = (v[lot.side + c] ?? 0) + 1;
  }
  return v;
}

const dist = (a: number[], b: number[]) => a.reduce((s, x, i) => s + (x - (b[i] ?? 0)) ** 2, 0);

export type Group = { id: number; games: Game[]; centroid: number[] };

/** Deterministic k-means on position profiles (farthest-point seeding). Every game lands in exactly one group. */
export function groupByPosition(games: Game[], lot: Lottery, k: number): Group[] {
  if (!games.length) return [];
  const vecs = games.map((g) => profile(g.nums, lot));
  const K = Math.max(1, Math.min(Number.isFinite(k) ? Math.floor(k) : 1, games.length));
  const first = vecs[0] ?? [];
  const cents: number[][] = [[...first]];
  while (cents.length < K) {
    let best = 0,
      bestD = -1;
    vecs.forEach((v, i) => {
      const d = Math.min(...cents.map((c) => dist(v, c)));
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    });
    if (bestD === 0) break;
    cents.push([...(vecs[best] ?? first)]);
  }
  let assign = new Array<number>(vecs.length).fill(0);
  for (let it = 0; it < 30; it++) {
    const next = vecs.map((v) => {
      let b = 0,
        bd = Infinity;
      cents.forEach((c, j) => {
        const d = dist(v, c);
        if (d < bd) {
          bd = d;
          b = j;
        }
      });
      return b;
    });
    const changed = next.some((a, i) => a !== assign[i]);
    assign = next;
    for (let j = 0; j < cents.length; j++) {
      const members = vecs.filter((_, i) => assign[i] === j);
      if (members.length)
        cents[j] = (cents[j] ?? []).map(
          (_, d) => members.reduce((s, m) => s + (m[d] ?? 0), 0) / members.length,
        );
    }
    if (!changed && it > 0) break;
  }
  const groups = cents
    .map((c, j) => ({
      id: 0,
      centroid: c.map((x) => Math.round(x * 10) / 10),
      games: games.filter((_, i) => assign[i] === j),
    }))
    .filter((g) => g.games.length)
    .sort((a, b) => b.games.length - a.games.length);
  groups.forEach((g, i) => (g.id = i + 1));
  return groups;
}

export function groupsToRows(groups: Group[], lot: Lottery): (string | number)[][] {
  const head = [
    "Grupo",
    "Jogos no grupo",
    "Concurso",
    ...Array.from({ length: lot.picks }, (_, i) => `N${i + 1}`),
    "Perfil linhas",
    "Perfil colunas",
  ];
  const rows: (string | number)[][] = [head];
  for (const g of groups)
    for (const game of g.games) {
      const p = profile(game.nums, lot);
      rows.push([
        g.id,
        g.games.length,
        game.concurso,
        ...game.nums.map((n) => (lot.max === 100 && n === 100 ? 0 : n)),
        p.slice(0, lot.side).join("-"),
        p.slice(lot.side).join("-"),
      ]);
    }
  return rows;
}

export const show = (n: number, lot: Lottery) =>
  lot.max === 100 ? String(n === 100 ? 0 : n).padStart(2, "0") : String(n).padStart(2, "0");

export type MaximumGame = {
  nums: number[];
  maximumHits: number;
  maximumCount: number;
  counts: number[];
  contests: number[];
};

export type MaximumProgress = {
  generation: number;
  generations: number;
  bestCount: number;
  phase?: "search" | "refine";
};

export type MaximumOptions = {
  quantity?: number;
  /** Contest groups kept per starting contest; wider finds more, slower. */
  beamWidth?: number;
  seed?: number;
  onProgress?: (progress: MaximumProgress) => void;
};

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 500;
export const DEFAULT_QUANTITY = 20;

/** Whole number of games the user may ask for; anything unreadable falls back to the default. */
export function clampQuantity(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_QUANTITY;
  return Math.max(MIN_QUANTITY, Math.min(MAX_QUANTITY, n));
}

/** Fewest contests a generated game should reach at the counted score. */
export const MIN_CONTESTS = 6;

/** "20 pontos" when only the top score counts, "13+ pontos" when lower scores count too. */
export const scoreLabel = (lot: Lottery) =>
  lot.minHits === lot.picks ? `${lot.picks} pontos` : `${lot.minHits}+ pontos`;

/** "31 jogos com 6 concursos" or "158 jogos com 6 concursos e 142 com 5", best band first. */
export function summarizeMaximums(items: MaximumGame[]): string {
  const bands = new Map<number, number>();
  for (const item of items) bands.set(item.maximumCount, (bands.get(item.maximumCount) ?? 0) + 1);
  if (bands.size > 3) {
    const values = [...bands.keys()];
    return `${items.length} jogos com ${Math.min(...values)} a ${Math.max(...values)} concursos`;
  }
  const parts = [...bands.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([count, total], index) =>
      index === 0
        ? `${total} ${total === 1 ? "jogo" : "jogos"} com ${count} ${count === 1 ? "concurso" : "concursos"}`
        : `${total} com ${count}`,
    );
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
}

/** Maximum score first; lower score bands break ties, then numbers keep the order deterministic. */
export function rankMaximumGames(items: MaximumGame[]): MaximumGame[] {
  return [...items].sort((a, b) => {
    if (a.maximumCount !== b.maximumCount) return b.maximumCount - a.maximumCount;
    for (let hits = Math.max(a.counts.length, b.counts.length) - 1; hits >= 0; hits--) {
      const difference = (b.counts[hits] ?? 0) - (a.counts[hits] ?? 0);
      if (difference) return difference;
    }
    for (let i = 0; i < Math.min(a.nums.length, b.nums.length); i++) {
      const difference = (a.nums[i] ?? 0) - (b.nums[i] ?? 0);
      if (difference) return difference;
    }
    return 0;
  });
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function popcount(value: number): number {
  let v = value >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function maskFor(nums: number[], words: number): Uint32Array {
  const mask = new Uint32Array(words);
  for (const n of nums) {
    const bit = n - 1;
    const word = Math.floor(bit / 32);
    mask[word] = (mask[word] ?? 0) | (1 << (bit % 32));
  }
  return mask;
}

/** Bit-parallel evaluation avoids building temporary Sets for every candidate and contest. */
function fastMaximumGame(
  nums: number[],
  drawMasks: Uint32Array[],
  games: Game[],
  lot: Lottery,
): MaximumGame {
  const words = Math.ceil(lot.max / 32);
  const mask = maskFor(nums, words);
  const counts = new Array<number>(lot.picks + 1).fill(0);
  const contests: number[] = [];
  for (let i = 0; i < drawMasks.length; i++) {
    const draw = drawMasks[i];
    let hits = 0;
    for (let word = 0; word < words; word++)
      hits += popcount((mask[word] ?? 0) & (draw?.[word] ?? 0));
    counts[hits] = (counts[hits] ?? 0) + 1;
    if (hits >= lot.minHits) contests.push(games[i]?.concurso ?? i + 1);
  }
  return {
    nums: [...nums],
    maximumHits: lot.minHits,
    maximumCount: contests.length,
    counts,
    contests,
  };
}

function hasNumber(mask: Uint32Array | undefined, n: number): boolean {
  const bit = n - 1;
  return Boolean(((mask?.[Math.floor(bit / 32)] ?? 0) & (1 << (bit % 32))) !== 0);
}

const yieldToInterface = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type DrawGroup = { ids: number[]; size: number };

/** Calls `visit` for the draw itself and every bet reachable by swapping one or two numbers. */
function eachNear(mask: number, max: number, visit: (bet: number) => void) {
  const ins: number[] = [];
  const outs: number[] = [];
  for (let i = 0; i < max; i++) (mask & (1 << i) ? ins : outs).push(1 << i);
  visit(mask);
  for (const a of ins) for (const x of outs) visit(mask ^ a ^ x);
  for (let i = 0; i < ins.length; i++)
    for (let j = i + 1; j < ins.length; j++) {
      const base = mask ^ (ins[i] ?? 0) ^ (ins[j] ?? 0);
      for (let k = 0; k < outs.length; k++)
        for (let l = k + 1; l < outs.length; l++) visit(base | (outs[k] ?? 0) | (outs[l] ?? 0));
    }
}

/**
 * Lotofácil: a 15-number bet scores 13+ in a contest exactly when it is within two swaps
 * of the draw, so counting every draw's neighbours gives the exact number of 13+ contests
 * of every possible bet. Bets are then picked so no contest is hit by two games: the
 * largest counts first, and smaller ones (never below MIN_CONTESTS while the base allows)
 * when the chosen quantity would not fit otherwise.
 */
async function generateNearGames(
  games: Game[],
  lot: Lottery,
  quantity: number,
  onProgress?: (progress: MaximumProgress) => void,
): Promise<MaximumGame[]> {
  const masks = games.map((game) => game.nums.reduce((mask, n) => mask | (1 << (n - 1)), 0));
  const counts = new Uint8Array(2 ** lot.max);
  let best = 0;
  for (let i = 0; i < masks.length; i++) {
    eachNear(masks[i] ?? 0, lot.max, (bet) => {
      const next = (counts[bet] ?? 0) + 1;
      if (next > 255) return;
      counts[bet] = next;
      if (next > best) best = next;
    });
    if (i % 200 === 199 || i === masks.length - 1) {
      onProgress?.({ generation: i + 1, generations: masks.length, bestCount: best });
      await yieldToInterface();
    }
  }

  const buckets: number[][] = Array.from({ length: best + 1 }, () => []);
  const collect = (from: number, to: number) => {
    for (let bet = 0; bet < counts.length; bet++) {
      const count = counts[bet] ?? 0;
      if (count >= from && count <= to) buckets[count]?.push(bet);
    }
  };
  collect(Math.min(MIN_CONTESTS, best + 1), best);

  const drawMasks = masks.map((mask) => Uint32Array.of(mask));
  const numbersOf = (bet: number) =>
    Array.from({ length: lot.max }, (_, i) => i + 1).filter((n) => bet & (1 << (n - 1)));
  /** Greedy pick, largest count first within [floor, cap]; a used contest blocks its neighbours. */
  const attempt = (cap: number, floor: number) => {
    const free = counts.slice();
    const picked: MaximumGame[] = [];
    for (let count = Math.min(cap, best); count >= floor && picked.length < quantity; count--) {
      for (const bet of buckets[count] ?? []) {
        if (!free[bet]) continue;
        picked.push(fastMaximumGame(numbersOf(bet), drawMasks, games, lot));
        for (const draw of masks) {
          if (popcount(draw & bet) >= lot.minHits)
            eachNear(draw, lot.max, (near) => (free[near] = 0));
        }
        if (picked.length === quantity) break;
      }
    }
    return picked;
  };

  let result: MaximumGame[] = [];
  const caps = [best, 14, 10, 8, 7, MIN_CONTESTS].filter(
    (cap, index, all) => cap >= MIN_CONTESTS && cap <= best && all.indexOf(cap) === index,
  );
  for (const cap of caps) {
    const picked = attempt(cap, MIN_CONTESTS);
    if (picked.length > result.length) result = picked;
    if (result.length === quantity) break;
    await yieldToInterface();
  }
  if (result.length < quantity) {
    // Small bases: no room for the quantity at MIN_CONTESTS, so smaller counts complete it.
    collect(1, Math.min(MIN_CONTESTS - 1, best));
    const picked = attempt(MIN_CONTESTS, 1);
    if (picked.length > result.length) result = picked;
  }
  onProgress?.({
    generation: 1,
    generations: 1,
    bestCount: Math.max(0, ...result.map((item) => item.maximumCount)),
    phase: "refine",
  });
  return rankMaximumGames(result);
}

/**
 * Beam search over groups of contests whose combined numbers still fit in one bet.
 * A bet scores the maximum in a contest only when it holds every drawn number, so the
 * best bet is the largest group of contests whose union has at most `betSize` numbers.
 */
async function findDrawGroups(
  drawMasks: Uint32Array[],
  lot: Lottery,
  beamWidth: number,
  onProgress?: (done: number, total: number, best: number) => void,
): Promise<DrawGroup[]> {
  const total = drawMasks.length;
  const words = Math.ceil(lot.max / 32);
  const flat = new Uint32Array(total * words);
  drawMasks.forEach((mask, i) => flat.set(mask, i * words));
  const bits = new Uint8Array(65536);
  for (let i = 1; i < 65536; i++) bits[i] = (bits[i >> 1] ?? 0) + (i & 1);
  const pool = new Map<string, DrawGroup>();
  let best = 1;
  let stateMasks = new Uint32Array(beamWidth * words);
  let nextMasks = new Uint32Array(beamWidth * words);
  const candSize = new Int32Array(beamWidth);
  const candState = new Int32Array(beamWidth);
  const candDraw = new Int32Array(beamWidth);

  for (let seed = 0; seed < total; seed++) {
    let stateIds: number[][] = [[seed]];
    for (let w = 0; w < words; w++) stateMasks[w] = flat[seed * words + w] ?? 0;
    for (;;) {
      let count = 0;
      let limit: number = lot.betSize;
      const seen = new Set<string>();
      for (let s = 0; s < stateIds.length; s++) {
        const ids = stateIds[s] ?? [];
        const base = s * words;
        for (let i = 0; i < total; i++) {
          const offset = i * words;
          let size = 0;
          for (let w = 0; w < words; w++) {
            const value = (stateMasks[base + w] ?? 0) | (flat[offset + w] ?? 0);
            size += (bits[value & 0xffff] ?? 0) + (bits[value >>> 16] ?? 0);
          }
          if (size > limit || ids.includes(i)) continue;
          const key = [...ids, i].sort((a, b) => a - b).join(",");
          if (seen.has(key)) continue;
          // Insert into the size-ordered shortlist; equal sizes keep the first one found.
          let position = count;
          while (position > 0 && (candSize[position - 1] ?? 0) > size) position--;
          if (position >= beamWidth) continue;
          const last = Math.min(count, beamWidth - 1);
          for (let k = last; k > position; k--) {
            candSize[k] = candSize[k - 1] ?? 0;
            candState[k] = candState[k - 1] ?? 0;
            candDraw[k] = candDraw[k - 1] ?? 0;
          }
          candSize[position] = size;
          candState[position] = s;
          candDraw[position] = i;
          seen.add(key);
          if (count < beamWidth) count++;
          if (count === beamWidth) limit = Math.min(limit, candSize[beamWidth - 1] ?? limit);
        }
      }
      if (!count) break;
      const nextIds: number[][] = [];
      for (let c = 0; c < count; c++) {
        const s = candState[c] ?? 0;
        const i = candDraw[c] ?? 0;
        for (let w = 0; w < words; w++)
          nextMasks[c * words + w] = (stateMasks[s * words + w] ?? 0) | (flat[i * words + w] ?? 0);
        const ids = [...(stateIds[s] ?? []), i].sort((a, b) => a - b);
        nextIds.push(ids);
        const key = ids.join(",");
        if (!pool.has(key)) pool.set(key, { ids, size: candSize[c] ?? 0 });
        best = Math.max(best, ids.length);
      }
      [stateMasks, nextMasks] = [nextMasks, stateMasks];
      stateIds = nextIds;
    }
    if (seed % 16 === 15 || seed === total - 1) {
      onProgress?.(seed + 1, total, best);
      await yieldToInterface();
    }
  }
  for (let i = 0; i < total; i++) pool.set(String(i), { ids: [i], size: lot.picks });
  // Largest groups first; among equals, the tightest union leaves the most room in the bet.
  return [...pool.values()].sort(
    (a, b) => b.ids.length - a.ids.length || a.size - b.size || compareIds(a.ids, b.ids),
  );
}

function compareIds(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return difference;
  }
  return a.length - b.length;
}

const containsDraw = (bet: Uint32Array, draw: Uint32Array | undefined) => {
  if (!draw) return false;
  for (let w = 0; w < draw.length; w++) if (((draw[w] ?? 0) & ~(bet[w] ?? 0)) !== 0) return false;
  return true;
};

/**
 * Lotofácil: a 15-number bet scores 15 only when equal to a past draw, so the global
 * maximum is found exactly. Lotomania: a deterministic beam search groups contests that
 * fit together in 50 numbers, then picks groups that share no contest, so every game
 * scores 20 points in contests no other game already covers. It is retrospective
 * optimization, not a future prediction.
 */
export async function generateMaximumGames(
  games: Game[],
  lot: Lottery,
  options: MaximumOptions = {},
): Promise<MaximumGame[]> {
  const quantity = Math.max(0, Math.floor(options.quantity ?? DEFAULT_QUANTITY));
  if (!games.length || !quantity) return [];

  if (lot.key === "lotofacil") return generateNearGames(games, lot, quantity, options.onProgress);

  const words = Math.ceil(lot.max / 32);
  const beamWidth = Math.max(1, Math.floor(options.beamWidth ?? 4));
  const drawMasks = games.map((game) => maskFor(game.nums, words));
  // Repeated draws are searched once; the game is credited with every contest it matches.
  const firstIndex = new Map<string, number>();
  const distinct: number[] = [];
  games.forEach((game, index) => {
    const key = game.nums.join(",");
    if (!firstIndex.has(key)) {
      firstIndex.set(key, index);
      distinct.push(index);
    }
  });
  const groups = await findDrawGroups(
    distinct.map((index) => drawMasks[index] ?? new Uint32Array(words)),
    lot,
    beamWidth,
    (done, total, best) =>
      options.onProgress?.({ generation: done, generations: total, bestCount: best }),
  );

  const weights = frequency(games, lot);
  const byFrequency = Array.from({ length: lot.max }, (_, i) => i + 1).sort(
    (a, b) => (weights[b] ?? 0) - (weights[a] ?? 0) || a - b,
  );
  const used = new Set<number>();
  const usedMasks: Uint32Array[] = [];
  const result: MaximumGame[] = [];
  const keys = new Set<string>();
  const accept = (nums: number[]) => {
    const item = fastMaximumGame(
      [...nums].sort((a, b) => a - b),
      drawMasks,
      games,
      lot,
    );
    const key = item.nums.join(",");
    if (keys.has(key)) return false;
    keys.add(key);
    result.push(item);
    games.forEach((game, index) => {
      if (!used.has(index) && containsDraw(maskFor(item.nums, words), drawMasks[index])) {
        used.add(index);
        usedMasks.push(drawMasks[index] ?? new Uint32Array(words));
      }
    });
    return true;
  };
  /** Completes a bet without ever closing a contest that an earlier game already covers. */
  const fill = (start: number[], order: number[]) => {
    const nums = [...start];
    const mask = maskFor(nums, words);
    for (const n of order) {
      if (nums.length === lot.betSize) break;
      if (hasNumber(mask, n)) continue;
      const bit = n - 1;
      const word = Math.floor(bit / 32);
      mask[word] = (mask[word] ?? 0) | (1 << (bit % 32));
      if (usedMasks.some((draw) => containsDraw(mask, draw))) {
        mask[word] = (mask[word] ?? 0) & ~(1 << (bit % 32));
        continue;
      }
      nums.push(n);
    }
    return nums.length === lot.betSize ? nums : null;
  };

  for (const group of groups) {
    if (result.length === quantity) break;
    const indexes = group.ids.map((id) => distinct[id] ?? 0);
    if (indexes.some((index) => used.has(index))) continue;
    const nums = [...new Set(indexes.flatMap((index) => games[index]?.nums ?? []))];
    if (usedMasks.some((draw) => containsDraw(maskFor(nums, words), draw))) continue;
    const filled = fill(nums, byFrequency);
    if (filled) accept(filled);
  }

  // Small bases can run out of free contests: the rest are distinct games that repeat none.
  const random = seededRandom(options.seed ?? 20261215);
  for (let attempt = 0; result.length < quantity && attempt < quantity * 200; attempt++) {
    const order = Array.from({ length: lot.max }, (_, i) => i + 1);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
    }
    const filled = fill([], order);
    if (filled) accept(filled);
  }

  options.onProgress?.({
    generation: 1,
    generations: 1,
    bestCount: Math.max(0, ...result.map((item) => item.maximumCount)),
    phase: "refine",
  });
  return rankMaximumGames(result);
}

export function maximumGamesToRows(
  items: MaximumGame[],
  lot: Lottery,
  totalGames: number,
): (string | number)[][] {
  const exact = lot.minHits === lot.picks;
  // Scores from the top down to the counted minimum, e.g. 15, 14, 13 for Lotofácil.
  const bands = exact
    ? []
    : Array.from({ length: lot.picks - lot.minHits + 1 }, (_, i) => lot.picks - i);
  const rows: (string | number)[][] = [
    [
      "Ranking",
      exact ? "Pontuação máxima" : "Pontuação mínima",
      exact ? "Concursos com máximo" : `Concursos com ${lot.minHits}+ pontos`,
      "% da base",
      "Concursos",
      ...bands.map((hits) => `${hits} pontos`),
      ...Array.from({ length: lot.betSize }, (_, i) => `N${i + 1}`),
    ],
  ];
  items.forEach((item, index) => {
    rows.push([
      index + 1,
      item.maximumHits,
      item.maximumCount,
      totalGames ? `${((item.maximumCount / totalGames) * 100).toFixed(2)}%` : "0,00%",
      item.contests.join(", "),
      ...bands.map((hits) => item.counts[hits] ?? 0),
      ...item.nums.map((n) => (lot.max === 100 && n === 100 ? 0 : n)),
    ]);
  });
  return rows;
}
