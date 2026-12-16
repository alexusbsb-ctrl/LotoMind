import { describe, expect, it } from "vitest";
import {
  LOTTERIES,
  checkBet,
  groupByPosition,
  parseRows,
  profile,
  delays,
  toNumber,
  sumBands,
  frequency,
  evenOdd,
  groupsToRows,
  drawError,
  parseBetRows,
  checkBets,
  generateMaximumGames,
  maximumGamesToRows,
  rankMaximumGames,
  clampQuantity,
  summarizeMaximums,
  type MaximumGame,
} from "../lib/loto";

const lf = LOTTERIES.lotofacil,
  lm = LOTTERIES.lotomania;
const row = (a: number) => Array.from({ length: 15 }, (_, i) => i + a);

describe("loto", () => {
  it("reads Lotofácil columns A-O and skips headers", () => {
    const g = parseRows([["N1", "N2"], row(1), row(11)], lf);
    expect(g.length).toBe(2);
    expect(g[1]?.nums.at(-1)).toBe(25);
  });
  it("reads Lotomania 00 as a valid number", () => {
    const g = parseRows([[0, ...Array.from({ length: 19 }, (_, i) => i + 1)]], lm);
    expect(g[0]?.nums).toContain(100);
  });
  it("counts hits per contest", () => {
    const g = parseRows([row(1)], lf);
    expect(checkBet(g, [1, 2, 3, 24])?.results[0]?.hits).toBe(3);
  });
  it("profiles rows and columns of the 5x5 grid", () => {
    expect(profile([1, 2, 3, 4, 5], lf)).toEqual([5, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
  });
  it("delay is 0 for numbers in the latest draw", () => {
    const d = delays(parseRows([row(1), row(11)], lf), lf);
    expect(d[25]).toBe(0);
    expect(d[1]).toBe(1);
  });
  it("puts every game in exactly one group", () => {
    const g = parseRows([row(1), row(2), row(11), row(10)], lf);
    const groups = groupByPosition(g, lf, 2);
    expect(groups.reduce((s, x) => s + x.games.length, 0)).toBe(4);
  });
  it("rejects blank cells instead of treating them as Lotomania 00", () => {
    expect(toNumber("", lm)).toBeNull();
    expect(toNumber(undefined, lm)).toBeNull();
    expect(toNumber(100, lm)).toBeNull();
    expect(toNumber("00", lm)).toBe(100);
  });
  it("counts frequency and parity from concrete draws", () => {
    const games = parseRows([row(1), row(11)], lf);
    expect(frequency(games, lf)[11]).toBe(2);
    expect(evenOdd(games)).toEqual([[7, 2]]);
  });
  it("sums Lotomania 00 as zero", () => {
    const games = parseRows([[0, ...Array.from({ length: 19 }, (_, i) => i + 1)]], lm);
    expect(sumBands(games)[0]?.from).toBe(190);
  });
  it("exports every original game with its group and preserves 00", () => {
    const games = parseRows([[0, ...Array.from({ length: 19 }, (_, i) => i + 1)]], lm);
    const rows = groupsToRows(groupByPosition(games, lm, 12), lm);
    expect(rows.length).toBe(2);
    expect(rows[1]?.slice(3, 23)).toEqual([...Array.from({ length: 19 }, (_, i) => i + 1), 0]);
    expect(LOTTERIES.lotofacil.agSheet).toBe("Lotofácil_AG");
    expect(LOTTERIES.lotomania.agSheet).toBe("Lotomania_AG");
  });
  it("reads Jogo_Lotofacil wagers of 15 to 20 numbers and skips invalid rows", () => {
    const seq = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    const header = Array.from({ length: 20 }, (_, i) => `D${i + 1}`);
    const bets = parseBetRows(
      [header, seq(15), seq(14), seq(20), seq(21), [...seq(14), 14], [], [...seq(16), null, ""]],
      lf,
    );
    expect(bets.map((b) => [b.row, b.nums.length])).toEqual([
      [2, 15],
      [4, 20],
      [8, 16],
    ]);
  });
  it("reads Jogo_Lotomania wagers of exactly 50 numbers, keeping 00", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => i);
    const bets = parseBetRows([fifty, fifty.slice(0, 49), [...fifty, 50]], lm);
    expect(bets).toHaveLength(1);
    expect(bets[0]?.nums).toHaveLength(50);
    expect(bets[0]?.nums).toContain(100);
  });
  it("scores each wager against the typed result, best first", () => {
    const bets = parseBetRows([row(1), row(5), row(11)], lf);
    const check = checkBets(bets, row(1), lf);
    expect(check.results.map((r) => [r.row, r.hits])).toEqual([
      [1, 15],
      [2, 11],
      [3, 5],
    ]);
    expect(check.dist).toEqual([
      [15, 1],
      [11, 1],
      [5, 1],
    ]);
  });
  it("Lotofácil prizes: 11 to 15 points", () => {
    const check = checkBets(parseBetRows([row(1), row(5), row(6)], lf), row(1), lf);
    expect(check.results.map((r) => [r.hits, r.prize])).toEqual([
      [15, true],
      [11, true],
      [10, false],
    ]);
    expect(check.prizes).toBe(2);
  });
  it("Lotomania prizes: 15 to 20 points and 0 points", () => {
    const span = (from: number) => Array.from({ length: 50 }, (_, i) => i + from);
    const draw = Array.from({ length: 20 }, (_, i) => i + 1);
    const check = checkBets(parseBetRows([span(1), span(6), span(7), span(21)], lm), draw, lm);
    expect(check.results.map((r) => [r.row, r.hits, r.prize])).toEqual([
      [1, 20, true],
      [2, 15, true],
      [3, 14, false],
      [4, 0, true],
    ]);
  });
  it("validates the typed result: exact size, range and no repeats", () => {
    expect(drawError(row(1).join(" "), lf)).toBeNull();
    expect(drawError(row(1).slice(0, 14).join(" "), lf)).toBe(
      "O resultado da Lotofácil tem 15 dezenas; você digitou 14.",
    );
    expect(drawError("01 01", lf)).toBe("Há dezenas repetidas no resultado.");
    expect(drawError("01 26", lf)).toBe("Use dezenas de 01 a 25.");
    expect(drawError(Array.from({ length: 20 }, (_, i) => i).join(", "), lm)).toBeNull();
    expect(drawError("00 01 02", lm)).toBe(
      "O resultado da Lotomania tem 20 dezenas; você digitou 3.",
    );
  });
  // Six contests within two swaps of one 15-number game, starting at `from`.
  const cluster = (from: number, spare: number[]) => {
    const base = row(from);
    const swap = (out: number[], into: number[]) =>
      [...base.filter((n) => !out.includes(n)), ...into].sort((a, b) => a - b);
    const [a, b, c, d, e] = spare as [number, number, number, number, number];
    return [
      base,
      swap([base[14]!], [a]),
      swap([base[13]!], [b]),
      swap([base[13]!, base[14]!], [a, b]),
      swap([base[12]!], [c]),
      swap([base[11]!, base[12]!], [d, e]),
    ];
  };
  const lfBase = () =>
    parseRows([...cluster(1, [16, 17, 18, 19, 20]), ...cluster(11, [1, 2, 3, 4, 5])], lf);
  it("Lotofácil: each 15-number game scores 13+ in at least 6 contests, none repeated", async () => {
    const games = lfBase();
    const result = await generateMaximumGames(games, lf, { quantity: 2 });
    expect(result).toHaveLength(2);
    expect(new Set(result.map((game) => game.nums.join(","))).size).toBe(2);
    for (const game of result) {
      expect(game.nums).toHaveLength(15);
      expect(game.maximumHits).toBe(13);
      expect(game.maximumCount).toBeGreaterThanOrEqual(6);
      expect(game.contests).toHaveLength(game.maximumCount);
      const hits = new Map(checkBet(games, game.nums).results.map((r) => [r.concurso, r.hits]));
      for (const contest of game.contests) expect(hits.get(contest)).toBeGreaterThanOrEqual(13);
    }
    const contests = result.flatMap((game) => game.contests);
    expect(new Set(contests).size).toBe(contests.length);
  });
  it("Lotofácil: respects the chosen quantity and never repeats a contest on a small base", async () => {
    const games = lfBase();
    expect(await generateMaximumGames(games, lf, { quantity: 1 })).toHaveLength(1);
    const many = await generateMaximumGames(games, lf, { quantity: 31 });
    expect(many.length).toBeLessThanOrEqual(games.length);
    expect(new Set(many.map((game) => game.nums.join(","))).size).toBe(many.length);
    const contests = many.flatMap((game) => game.contests);
    expect(new Set(contests).size).toBe(contests.length);
  });
  it("Lotofácil export lists the 13+ contests and how many scored 15, 14 and 13", () => {
    const counts = Array.from({ length: 16 }, () => 0);
    counts[15] = 1;
    counts[14] = 2;
    counts[13] = 3;
    const item: MaximumGame = {
      nums: row(1),
      maximumHits: 13,
      maximumCount: 6,
      counts,
      contests: [1, 2, 3, 4, 5, 6],
    };
    const rows = maximumGamesToRows([item], lf, 100);
    expect(rows[0]?.slice(0, 8)).toEqual([
      "Ranking",
      "Pontuação mínima",
      "Concursos com 13+ pontos",
      "% da base",
      "Concursos",
      "15 pontos",
      "14 pontos",
      "13 pontos",
    ]);
    expect(rows[1]?.slice(0, 8)).toEqual([1, 13, 6, "6.00%", "1, 2, 3, 4, 5, 6", 1, 2, 3]);
    expect(rows[1]?.slice(8)).toEqual(row(1));
  });
  it("ranks a 100-contest maximum ahead of an 80-contest maximum", () => {
    const base = { maximumHits: 20, counts: [], contests: [] };
    const items: MaximumGame[] = [
      { ...base, nums: [1], maximumCount: 80 },
      { ...base, nums: [2], maximumCount: 100 },
    ];
    expect(rankMaximumGames(items).map((game) => game.maximumCount)).toEqual([100, 80]);
  });
  it("returns 20 distinct 50-number Lotomania games and finds three maximum scores", async () => {
    const draw = [0, ...Array.from({ length: 19 }, (_, i) => i + 1)];
    const games = parseRows([draw, draw, draw], lm);
    const result = await generateMaximumGames(games, lm);
    expect(result).toHaveLength(20);
    expect(new Set(result.map((game) => game.nums.join(","))).size).toBe(20);
    expect(result.every((game) => game.nums.length === 50)).toBe(true);
    expect(result[0]?.maximumCount).toBe(3);
    expect(result[0]?.nums).toContain(100);
  });
  it("groups Lotomania contests that fit in one game and never repeats a contest", async () => {
    const run = (from: number) => Array.from({ length: 20 }, (_, i) => i + from);
    // Contests 1-3 fit together in 40 numbers, contests 4-5 in 30; all five need 70.
    const games = parseRows([run(1), run(11), run(21), run(51), run(61)], lm);
    const result = await generateMaximumGames(games, lm);
    expect(result).toHaveLength(20);
    expect(result[0]?.contests).toEqual([1, 2, 3]);
    expect(result[1]?.contests).toEqual([4, 5]);
    const contests = result.flatMap((game) => game.contests);
    expect(new Set(contests).size).toBe(contests.length);
    expect(result.every((game) => game.nums.length === 50)).toBe(true);
    expect(new Set(result.map((game) => game.nums.join(","))).size).toBe(20);
  });
  it("generates exactly the chosen quantity, with no repeated game or contest", async () => {
    const run = (from: number) => Array.from({ length: 20 }, (_, i) => i + from);
    const games = parseRows([run(1), run(11), run(21), run(51), run(61)], lm);
    for (const quantity of [1, 21, 30, 31]) {
      const result = await generateMaximumGames(games, lm, { quantity });
      expect(result).toHaveLength(quantity);
      expect(new Set(result.map((game) => game.nums.join(","))).size).toBe(quantity);
      const contests = result.flatMap((game) => game.contests);
      expect(new Set(contests).size).toBe(contests.length);
    }
  });
  it("keeps the chosen quantity between 1 and 500 and defaults to 20", () => {
    expect(clampQuantity("31")).toBe(31);
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(9999)).toBe(500);
    expect(clampQuantity("30.9")).toBe(30);
    expect(clampQuantity("abc")).toBe(20);
  });
  it("summarizes how many games reached each number of contests", () => {
    const game = (maximumCount: number): MaximumGame => ({
      nums: [],
      maximumHits: 20,
      maximumCount,
      counts: [],
      contests: [],
    });
    expect(summarizeMaximums(Array.from({ length: 31 }, () => game(6)))).toBe(
      "31 jogos com 6 concursos",
    );
    expect(summarizeMaximums([game(6), game(6), game(5)])).toBe(
      "2 jogos com 6 concursos e 1 com 5",
    );
  });
  it("exports maximum-score counts, contests and Lotomania 00 in a new sheet", () => {
    const nums = [100, ...Array.from({ length: 49 }, (_, i) => i + 1)];
    const item: MaximumGame = {
      nums,
      maximumHits: 20,
      maximumCount: 100,
      counts: Array.from({ length: 21 }, () => 0),
      contests: [1, 2],
    };
    const rows = maximumGamesToRows([item], lm, 100);
    expect(rows[0]?.slice(0, 5)).toEqual([
      "Ranking",
      "Pontuação máxima",
      "Concursos com máximo",
      "% da base",
      "Concursos",
    ]);
    expect(rows[1]?.slice(0, 5)).toEqual([1, 20, 100, "100.00%", "1, 2"]);
    expect(rows[1]?.[5]).toBe(0);
    expect(rows[1]?.slice(5)).toHaveLength(50);
    expect(lm.maxSheet).toBe("Lotomania_Max");
  });
});
