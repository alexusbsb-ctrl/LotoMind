import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { WorkBook } from "xlsx";
import {
  Upload,
  Download,
  FileSpreadsheet,
  Grid2x2,
  FlaskConical,
  Database,
  ChartNoAxesColumn,
  Layers3,
  LoaderCircle,
  Trophy,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { savedWorkbook, saveWorkbook } from "../lib/loto-storage";
import { PhysicsGlobe } from "../components/PhysicsGlobe";
import {
  LOTTERIES,
  type Game,
  type LotteryKey,
  type MaximumGame,
  type MaximumProgress,
  type Bet,
  drawError,
  checkBets,
  parseBetRows,
  delays,
  evenOdd,
  frequency,
  generateMaximumGames,
  groupByPosition,
  groupsToRows,
  maximumGamesToRows,
  parseBet,
  parseRows,
  profile,
  sameSheetName,
  show,
  sumBands,
  DEFAULT_QUANTITY,
  MAX_QUANTITY,
  MIN_QUANTITY,
  clampQuantity,
  summarizeMaximums,
  scoreLabel,
} from "../lib/loto";

const QUANTITY_KEY = "lotomind.quantity";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LotoMind — Sistema Lotérico Avançado" },
      {
        name: "description",
        content:
          "Conferência, estatísticas e geração de jogos de Lotofácil e Lotomania pelos máximos históricos da planilha Loto.",
      },
      { property: "og:title", content: "LotoMind — Sistema Lotérico Avançado" },
      {
        property: "og:description",
        content: "Conferência, estatísticas e jogos ranqueados pelos máximos históricos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const loadXlsx = () => import("xlsx");

function Panel({ title, tag, children }: { title: string; tag: string; children: ReactNode }) {
  return (
    <section className="section-panel">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="section-index">{tag}</span>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Bars({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length)
    return (
      <div className="empty-chart">
        <ChartNoAxesColumn size={32} />
        <span>Aguardando concursos</span>
      </div>
    );
  return (
    <div className="space-y-1">
      {items.map((i) => (
        <div
          key={i.label}
          className="grid grid-cols-[72px_minmax(0,1fr)_44px] items-center gap-2 font-mono text-xs"
        >
          <span className="text-muted-foreground">{i.label}</span>
          <div className="h-3 rounded-sm bg-muted">
            <div
              className="h-3 rounded-sm bg-primary"
              style={{ width: `${(i.value / max) * 100}%` }}
            />
          </div>
          <span className="text-right">{i.value}</span>
        </div>
      ))}
    </div>
  );
}

function Grid({
  side,
  max,
  cell,
}: {
  side: number;
  max: number;
  cell: (n: number) => { cls: string; title?: string };
}) {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
        const c = cell(n);
        return (
          <div
            key={n}
            title={c.title}
            className={`flex aspect-square items-center justify-center rounded-sm font-mono ${side > 5 ? "text-[10px]" : "text-sm"} ${c.cls}`}
          >
            {side > 5 ? String(n === 100 ? 0 : n).padStart(2, "0") : n}
          </div>
        );
      })}
    </div>
  );
}

function Index() {
  const [wb, setWb] = useState<WorkBook | null>(null);
  const [fileName, setFileName] = useState("Loto.xlsx");
  const [data, setData] = useState<Record<LotteryKey, Game[]>>({ lotofacil: [], lotomania: [] });
  const [key, setKey] = useState<LotteryKey>("lotofacil");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [bets, setBets] = useState<Record<LotteryKey, Bet[]>>({ lotofacil: [], lotomania: [] });
  const [betSheets, setBetSheets] = useState<Record<LotteryKey, boolean>>({
    lotofacil: false,
    lotomania: false,
  });
  const [drawTexts, setDrawTexts] = useState<Record<LotteryKey, string>>({
    lotofacil: "",
    lotomania: "",
  });
  const [k, setK] = useState(12);
  const [openGroup, setOpenGroup] = useState<number | null>(1);
  const [maximums, setMaximums] = useState<Record<LotteryKey, MaximumGame[]>>({
    lotofacil: [],
    lotomania: [],
  });
  const [quantityText, setQuantityText] = useState(String(DEFAULT_QUANTITY));
  const quantity = clampQuantity(quantityText);
  const [maximumBusy, setMaximumBusy] = useState<LotteryKey | null>(null);
  const [maximumProgress, setMaximumProgress] = useState<MaximumProgress | null>(null);
  const lot = LOTTERIES[key];
  const games = data[key];

  const ingest = async (book: WorkBook, name: string) => {
    const XLSX = await loadXlsx();
    const next: Record<LotteryKey, Game[]> = { lotofacil: [], lotomania: [] };
    const nextBets: Record<LotteryKey, Bet[]> = { lotofacil: [], lotomania: [] };
    const hasBetSheet: Record<LotteryKey, boolean> = { lotofacil: false, lotomania: false };
    const missing: string[] = [];
    let skipped = 0;
    let skippedBets = 0;
    for (const l of Object.values(LOTTERIES)) {
      const betName = book.SheetNames.find((s) => sameSheetName(s, l.betSheet));
      const betWs = betName ? book.Sheets[betName] : undefined;
      if (betWs) {
        hasBetSheet[l.key] = true;
        const betRows = XLSX.utils.sheet_to_json<unknown[]>(betWs, { header: 1, raw: true });
        nextBets[l.key] = parseBetRows(betRows, l);
        // The first row is the header, so it is not counted as an ignored wager.
        skippedBets += Math.max(
          0,
          betRows.slice(1).filter((r) => r?.some((v) => v !== null && v !== undefined && v !== ""))
            .length - nextBets[l.key].filter((b) => b.row > 1).length,
        );
      }
      const sheet = book.SheetNames.find((s) => sameSheetName(s, l.sheet));
      const ws = sheet ? book.Sheets[sheet] : undefined;
      if (!ws) {
        missing.push(l.sheet);
        continue;
      }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true });
      next[l.key] = parseRows(rows, l);
      skipped += Math.max(
        0,
        rows.filter((r) => r.some((v) => v !== null && v !== undefined && v !== "")).length -
          next[l.key].length,
      );
    }
    if (!next.lotofacil.length && !next.lotomania.length)
      throw new Error(
        "Nenhum concurso válido encontrado. Confira as planilhas e as colunas A–O / A–T.",
      );
    setWb(book);
    setFileName(name);
    setData(next);
    setBets(nextBets);
    setBetSheets(hasBetSheet);
    setMaximums({ lotofacil: [], lotomania: [] });
    setMsg(
      `${name}: ${next.lotofacil.length} concursos da Lotofácil, ${next.lotomania.length} da Lotomania${missing.length ? ` — planilha não encontrada: ${missing.join(", ")}` : ""}${skipped ? ` — ${skipped} linhas ignoradas (cabeçalhos ou dados inválidos)` : ""}. Apostas: ${nextBets.lotofacil.length} em ${LOTTERIES.lotofacil.betSheet}, ${nextBets.lotomania.length} em ${LOTTERIES.lotomania.betSheet}${skippedBets ? ` — ${skippedBets} linhas de aposta ignoradas (dezenas inválidas, repetidas ou em quantidade errada)` : ""}.`,
    );
  };

  const onFile = async (f: File) => {
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      const bytes = await f.arrayBuffer();
      await ingest(XLSX.read(bytes, { type: "array" }), f.name);
      try {
        await saveWorkbook({ bytes, name: f.name });
      } catch {
        setMsg((m) => `${m} Não foi possível guardar uma cópia local.`);
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível abrir o arquivo.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    void savedWorkbook()
      .then(async (saved) => {
        if (!saved || !active) return;
        const XLSX = await loadXlsx();
        if (active) await ingest(XLSX.read(saved.bytes, { type: "array" }), saved.name);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const makeSample = async () => {
    const XLSX = await loadXlsx();
    const book = XLSX.utils.book_new();
    for (const l of Object.values(LOTTERIES)) {
      const rows: (string | number)[][] = [
        Array.from({ length: l.picks }, (_, i) => `Bola${i + 1}`),
      ];
      for (let c = 0; c < 300; c++) {
        const s = new Set<number>();
        while (s.size < l.picks) s.add(Math.floor(Math.random() * l.max) + (l.max === 100 ? 0 : 1));
        rows.push([...s].sort((a, b) => a - b));
      }
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), l.sheet);
    }
    for (const l of Object.values(LOTTERIES)) {
      const header = [Array.from({ length: l.betMax }, (_, i) => `D${i + 1}`)];
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(header), l.betSheet);
    }
    XLSX.writeFile(book, "Loto.xlsx");
    await ingest(book, "Loto.xlsx (exemplo)");
    try {
      await saveWorkbook({
        bytes: XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
        name: "Loto.xlsx (exemplo)",
      });
    } catch {
      setMsg((m) => `${m} Cópia local indisponível.`);
    }
  };

  const freq = useMemo(() => frequency(games, lot), [games, lot]);
  const del = useMemo(() => delays(games, lot), [games, lot]);
  const groups = useMemo(() => groupByPosition(games, lot, k), [games, lot, k]);
  const drawText = drawTexts[key];
  const placed = bets[key];
  const draw = useMemo(() => parseBet(drawText, lot), [drawText, lot]);
  const invalidDraw = drawError(drawText, lot);
  const check = useMemo(
    () => (draw.length && !invalidDraw && placed.length ? checkBets(placed, draw, lot) : null),
    [placed, draw, invalidDraw, lot],
  );
  const drawn = useMemo(() => new Set(draw), [draw]);
  const maxF = Math.max(1, ...freq.slice(1));
  const ranked = Array.from({ length: lot.max }, (_, i) => i + 1).sort(
    (a, b) => (freq[b] ?? 0) - (freq[a] ?? 0),
  );
  const late = Array.from({ length: lot.max }, (_, i) => i + 1)
    .sort((a, b) => (del[b] ?? 0) - (del[a] ?? 0))
    .slice(0, 10);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(QUANTITY_KEY);
      if (saved) setQuantityText(String(clampQuantity(saved)));
    } catch {
      // Storage can be blocked; the default quantity still works.
    }
  }, []);
  const changeQuantity = (text: string) => {
    setQuantityText(text);
    try {
      if (text.trim()) window.localStorage.setItem(QUANTITY_KEY, String(clampQuantity(text)));
    } catch {
      // Ignore blocked storage.
    }
  };

  const generateMaximum = async () => {
    if (!games.length || maximumBusy) return;
    const lotteryKey = key;
    const selectedLot = lot;
    const selectedGames = games;
    const selectedQuantity = quantity;
    setQuantityText(String(selectedQuantity));
    setMaximumBusy(lotteryKey);
    setMaximumProgress(null);
    try {
      const result = await generateMaximumGames(selectedGames, selectedLot, {
        quantity: selectedQuantity,
        onProgress: setMaximumProgress,
      });
      setMaximums((current) => ({ ...current, [lotteryKey]: result }));
      const short =
        result.length < selectedQuantity
          ? ` A planilha só permite ${result.length} dos ${selectedQuantity} jogos pedidos.`
          : "";
      setMsg(
        `${selectedLot.label}: ${summarizeMaximums(result)} de ${scoreLabel(selectedLot)}, sem repetir jogos nem concursos.${short}`,
      );
    } catch {
      setMsg("Não foi possível gerar os jogos. Tente novamente com a planilha já importada.");
    } finally {
      setMaximumBusy(null);
      setMaximumProgress(null);
    }
  };

  const saveMaximum = async () => {
    if (!wb || busy) return;
    const available = Object.values(LOTTERIES).filter((l) => maximums[l.key].length);
    if (!available.length) return;
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      for (const l of available) {
        const ws = XLSX.utils.aoa_to_sheet(
          maximumGamesToRows(maximums[l.key], l, data[l.key].length),
        );
        ws["!cols"] = [
          { wch: 9 },
          { wch: 18 },
          { wch: 21 },
          { wch: 12 },
          { wch: 60 },
          ...Array.from({ length: l.betSize }, () => ({ wch: 5 })),
        ];
        const existing = wb.SheetNames.find((s) => sameSheetName(s, l.maxSheet));
        if (existing) wb.Sheets[existing] = ws;
        else XLSX.utils.book_append_sheet(wb, ws, l.maxSheet);
      }
      const outputName = "Loto_com_jogos_maximos.xlsx";
      XLSX.writeFile(wb, outputName);
      const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      await saveWorkbook({ bytes, name: outputName });
      setFileName(outputName);
      setMsg(
        `Cópia baixada com ${available.map((l) => l.maxSheet).join(" e ")}. As abas originais foram preservadas.`,
      );
    } catch {
      setMsg("Não foi possível exportar os jogos. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const saveAG = async () => {
    if (!wb) return;
    try {
      const XLSX = await loadXlsx();
      for (const l of Object.values(LOTTERIES)) {
        const gs = groupByPosition(data[l.key], l, k);
        const ws = XLSX.utils.aoa_to_sheet(groupsToRows(gs, l));
        const existing = wb.SheetNames.find((s) => sameSheetName(s, l.agSheet));
        if (existing) {
          wb.Sheets[existing] = ws;
        } else XLSX.utils.book_append_sheet(wb, ws, l.agSheet);
      }
      XLSX.writeFile(
        wb,
        fileName.replace(/ \(exemplo\)$/, "").endsWith(".xlsx")
          ? fileName.replace(/ \(exemplo\)$/, "")
          : "Loto.xlsx",
      );
      setMsg(
        "Cópia de Loto baixada com Lotofácil_AG e Lotomania_AG. O arquivo original permanece intacto.",
      );
      await saveWorkbook({
        bytes: XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
        name: fileName,
      });
    } catch {
      setMsg("Não foi possível exportar ou guardar a cópia local. Tente novamente.");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="app-header">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="brand-symbol">
              <Grid2x2 size={24} />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                Loto<span className="text-primary">Mind</span>
              </h1>
              <p className="text-xs text-muted-foreground">SISTEMA LOTÉRICO AVANÇADO</p>
            </div>
          </div>
          <div className="flex rounded-lg border border-border p-1" role="tablist">
            {Object.values(LOTTERIES).map((l) => (
              <Button
                key={l.key}
                role="tab"
                aria-selected={key === l.key}
                onClick={() => {
                  setKey(l.key);
                  setOpenGroup(1);
                }}
                variant={key === l.key ? "default" : "ghost"}
              >
                {l.label}
              </Button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">LABORATÓRIO DE NÚMEROS</p>
            <h2 className="mt-1 font-display text-3xl font-bold">Visão geral</h2>
          </div>
          <span className="local-status">
            <span /> Local · dados no seu dispositivo
          </span>
        </div>
        <div className="overview-metrics">
          {[
            {
              icon: Database,
              label: "CONCURSOS NA BASE",
              value: games.length.toLocaleString("pt-BR"),
            },
            { icon: Grid2x2, label: "DEZENAS NO QUADRO", value: lot.max },
            { icon: Layers3, label: "GRUPOS POSICIONAIS", value: groups.length || "—" },
            { icon: ChartNoAxesColumn, label: "ESTATÍSTICAS", value: "04" },
          ].map((m) => (
            <div key={m.label} className="metric">
              <m.icon size={18} />
              <span>{m.label}</span>
              <strong>{m.value}</strong>
            </div>
          ))}
        </div>
        <Panel tag="00" title="Base de dados · Loto">
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild>
              <label className="cursor-pointer">
                <Upload /> {busy ? "Abrindo…" : "Abrir planilha Loto"}
                <input
                  type="file"
                  disabled={busy || maximumBusy !== null}
                  accept=".xlsx,.xls,.ods"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onFile(f);
                  }}
                />
              </label>
            </Button>
            <Button
              variant="outline"
              disabled={busy || maximumBusy !== null}
              onClick={() =>
                void makeSample().catch(() => setMsg("Não foi possível gerar o exemplo."))
              }
            >
              <FileSpreadsheet /> Gerar exemplo
            </Button>
            <Button
              variant="outline"
              disabled={!wb || busy || maximumBusy !== null}
              onClick={() => void saveAG()}
            >
              <Download /> Exportar agrupamentos
            </Button>
          </div>
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            {msg ||
              "Planilha Lotofacil: dezenas nas colunas A–O. Planilha Lotomania: dezenas nas colunas A–T (00 aceito)."}
          </p>
        </Panel>

        <>
          <Panel tag="01" title={`Conferência de apostas · ${lot.label}`}>
            <label htmlFor="draw-result" className="mb-2 block text-sm font-medium">
              Resultado sorteado
            </label>
            <textarea
              id="draw-result"
              value={drawText}
              onChange={(e) => setDrawTexts((t) => ({ ...t, [key]: e.target.value }))}
              rows={2}
              placeholder={`Digite as ${lot.picks} dezenas sorteadas, separadas por espaço ou vírgula (${lot.max === 25 ? "01–25" : "00–99"})`}
              className="w-full rounded-md border border-input bg-background p-3 font-mono text-sm"
            />
            {invalidDraw && <p className="mt-2 text-sm text-destructive">{invalidDraw}</p>}
            <p className="mt-3 text-xs text-muted-foreground" data-testid="bet-source">
              {placed.length
                ? `${placed.length} aposta(s) lida(s) da aba ${lot.betSheet}.`
                : betSheets[key]
                  ? `A aba ${lot.betSheet} está vazia. Coloque uma aposta por linha (${lot.betMin === lot.betMax ? lot.betMin : `${lot.betMin} a ${lot.betMax}`} dezenas a partir da coluna A, abaixo do cabeçalho) e abra a planilha de novo.`
                  : `Aba ${lot.betSheet} não encontrada. Crie essa aba na planilha com uma aposta por linha (${lot.betMin === lot.betMax ? lot.betMin : `${lot.betMin} a ${lot.betMax}`} dezenas a partir da coluna A) e abra a planilha de novo.`}
            </p>
            {check && (
              <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <div>
                  <p className="mb-2 text-sm text-muted-foreground">
                    {placed.length} aposta(s) conferida(s) · {check.prizes} em faixa de prêmio (
                    {lot.max === 25 ? "11 a 15 pontos" : "15 a 20 ou 0 pontos"})
                  </p>
                  <Bars items={check.dist.map(([h, c]) => ({ label: `${h} pontos`, value: c }))} />
                </div>
                <div className="max-h-96 overflow-auto rounded-md border border-border">
                  <table className="w-full font-mono text-xs">
                    <thead className="sticky top-0 bg-muted">
                      <tr>
                        <th className="p-2 text-left">Aposta</th>
                        <th className="p-2 text-left">Dezenas</th>
                        <th className="p-2 text-right">Pontos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {check.results.map((r) => (
                        <tr
                          key={r.row}
                          data-prize={r.prize}
                          className={`border-t border-border ${r.prize ? "bg-accent/40" : ""}`}
                        >
                          <td className="whitespace-nowrap p-2 align-top">Linha {r.row}</td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-1">
                              {r.nums.map((n) => (
                                <span
                                  key={n}
                                  className={`rounded-sm px-1 ${drawn.has(n) ? "bg-primary font-bold text-primary-foreground" : "text-muted-foreground"}`}
                                >
                                  {show(n, lot)}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="whitespace-nowrap p-2 text-right align-top font-bold">
                            {r.hits}
                            {r.prize ? " ★" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Panel>

          <div className="statistics-grid">
            <Panel tag="02" title="Frequência no quadro">
              <Grid
                side={lot.side}
                max={lot.max}
                cell={(n) => {
                  const f = (freq[n] ?? 0) / maxF;
                  return {
                    title: `${show(n, lot)}: ${freq[n] ?? 0}x`,
                    cls:
                      f > 0.85
                        ? "bg-primary text-primary-foreground"
                        : f > 0.6
                          ? "bg-accent text-accent-foreground"
                          : "bg-muted text-muted-foreground",
                  };
                }}
              />
              {games.length > 0 && (
                <p className="mt-3 font-mono text-xs text-muted-foreground">
                  Mais:{" "}
                  {ranked
                    .slice(0, 5)
                    .map((n) => show(n, lot))
                    .join(" ")}{" "}
                  · Menos:{" "}
                  {ranked
                    .slice(-5)
                    .map((n) => show(n, lot))
                    .join(" ")}
                </p>
              )}
            </Panel>
            <Panel tag="03" title="Atraso — concursos sem sair">
              <Bars
                items={(games.length ? late : []).map((n) => ({
                  label: `Dezena ${show(n, lot)}`,
                  value: del[n] ?? 0,
                }))}
              />
            </Panel>
            <Panel tag="04" title="Pares por concurso">
              <Bars
                items={evenOdd(games).map(([e, c]) => ({
                  label: `${e}P/${lot.picks - e}I`,
                  value: c,
                }))}
              />
            </Panel>
            <Panel tag="05" title="Faixas de soma das dezenas">
              <Bars
                items={sumBands(games).map((b) => ({ label: `${b.from}–${b.to}`, value: b.count }))}
              />
            </Panel>
          </div>

          <Panel tag="06" title={`Agrupamento por posição no quadro de ${lot.max}`}>
            {!games.length && (
              <p className="mb-4 text-sm text-muted-foreground">Aguardando a base de concursos.</p>
            )}
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor="k">Quantidade de grupos</label>
              <input
                id="k"
                type="number"
                disabled={!games.length}
                min={1}
                max={60}
                value={k}
                onChange={(e) => setK(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                className="w-20 rounded-md border border-input bg-background px-2 py-1 font-mono"
              />
              <span className="text-muted-foreground">
                Cada jogo é comparado pela distribuição em linhas e colunas do quadro.
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <div className="max-h-96 space-y-1 overflow-auto">
                {groups.map((g) => (
                  <Button
                    key={g.id}
                    onClick={() => setOpenGroup(g.id)}
                    variant={openGroup === g.id ? "default" : "secondary"}
                    className="w-full justify-between font-mono text-xs"
                  >
                    <span>Grupo {g.id}</span>
                    <span>{g.games.length} jogos</span>
                  </Button>
                ))}
              </div>
              {(() => {
                const g = groups.find((x) => x.id === openGroup) ?? groups[0];
                if (!g) return null;
                const heat = frequency(g.games, lot),
                  hm = Math.max(1, ...heat.slice(1));
                return (
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
                    <div>
                      <Grid
                        side={lot.side}
                        max={lot.max}
                        cell={(n) => {
                          const f = (heat[n] ?? 0) / hm;
                          return {
                            cls:
                              f > 0.7
                                ? "bg-primary text-primary-foreground"
                                : f > 0.4
                                  ? "bg-accent text-accent-foreground"
                                  : "bg-muted text-muted-foreground",
                          };
                        }}
                      />
                      <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                        Linhas: {g.centroid.slice(0, lot.side).join(" · ")}
                        <br />
                        Colunas: {g.centroid.slice(lot.side).join(" · ")}
                      </p>
                    </div>
                    <div className="max-h-80 overflow-auto font-mono text-xs">
                      {g.games.map((x) => (
                        <div key={x.concurso} className="border-b border-border py-1">
                          <span className="text-primary">#{x.concurso}</span>{" "}
                          {x.nums.map((n) => show(n, lot)).join(" ")}{" "}
                          <span className="text-muted-foreground">
                            [{profile(x.nums, lot).slice(0, lot.side).join("")}]
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </Panel>

          <Panel tag="07" title={`Jogos pela pontuação máxima · ${lot.label}`}>
            <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
              Busca retrospectiva em todos os {games.length.toLocaleString("pt-BR")} concursos:
              ranqueia {quantity} jogos diferentes de {lot.betSize} dezenas pela quantidade de vezes
              em que alcançaram {scoreLabel(lot)}. Cada jogo acerta concursos que nenhum outro jogo
              da lista acerta. Empates são desempatados pelas faixas seguintes.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="quantity" className="text-sm font-medium">
                Quantidade de jogos
              </label>
              <input
                id="quantity"
                type="number"
                inputMode="numeric"
                min={MIN_QUANTITY}
                max={MAX_QUANTITY}
                step={1}
                disabled={maximumBusy !== null}
                value={quantityText}
                onChange={(e) => changeQuantity(e.target.value)}
                onBlur={() => changeQuantity(String(quantity))}
                className="w-24 rounded-md border border-input bg-background px-2 py-1 font-mono"
              />
              <Button
                disabled={!games.length || busy || maximumBusy !== null}
                onClick={() => void generateMaximum()}
              >
                {maximumBusy === key ? <LoaderCircle className="animate-spin" /> : <Trophy />}
                {maximumBusy === key
                  ? "Gerando…"
                  : `Gerar ${quantity} ${quantity === 1 ? "jogo" : "jogos"}`}
              </Button>
              <Button
                variant="outline"
                disabled={!wb || !maximums[key].length || busy || maximumBusy !== null}
                onClick={() => void saveMaximum()}
              >
                <Download /> Exportar Excel
              </Button>
              <span className="text-xs text-muted-foreground">
                A exportação inclui as modalidades já geradas e preserva as abas originais.
              </span>
            </div>
            {maximumBusy === key && maximumProgress && (
              <div className="mt-4 max-w-xl" role="status">
                <div className="mb-2 flex justify-between gap-3 font-mono text-xs">
                  <span>
                    {maximumProgress.phase === "refine"
                      ? "Montando jogos"
                      : lot.minHits < lot.picks
                        ? "Conferindo concursos"
                        : "Agrupando concursos"}
                  </span>
                  <span>
                    {maximumProgress.generation}/{maximumProgress.generations} · melhor:{" "}
                    {maximumProgress.bestCount}
                  </span>
                </div>
                <div className="maximum-progress">
                  <div
                    className="maximum-progress-fill"
                    style={{
                      width: `${(maximumProgress.generation / maximumProgress.generations) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}
            {!!maximums[key].length && !maximumBusy && (
              <p className="mt-4 text-sm font-medium" data-testid="maximum-summary">
                {summarizeMaximums(maximums[key])} de {scoreLabel(lot)} · de {MIN_QUANTITY} a{" "}
                {MAX_QUANTITY} jogos por geração.
              </p>
            )}
            {!!maximums[key].length && !maximumBusy && (
              <div className="maximum-results">
                {maximums[key].map((item, index) => (
                  <article className="maximum-result" key={item.nums.join(",")}>
                    <div className="maximum-result-header">
                      <strong>Jogo {index + 1}</strong>
                      <span>
                        {scoreLabel(lot)} em {item.maximumCount} concurso(s)
                        {lot.minHits < lot.picks &&
                          ` · ${Array.from(
                            { length: lot.picks - lot.minHits + 1 },
                            (_, i) => `${lot.picks - i} pts: ${item.counts[lot.picks - i] ?? 0}`,
                          ).join(" · ")}`}
                      </span>
                    </div>
                    <div className="maximum-number-list">
                      {item.nums.map((n) => (
                        <span key={n}>{show(n, lot)}</span>
                      ))}
                    </div>
                    <p>
                      Concursos com {scoreLabel(lot)}: {item.contests.join(", ") || "nenhum"}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </Panel>

          <Panel tag="08" title="Globo físico — sorteio por modelagem física">
            <PhysicsGlobe lot={lot} freq={freq} />
          </Panel>
        </>
        <footer className="flex flex-wrap justify-between gap-2 border-t border-border py-5 text-xs text-muted-foreground">
          <span>LotoMind · Análise local, sem envio de arquivos.</span>
          <span>Estatísticas históricas não garantem resultados futuros.</span>
        </footer>
      </main>
    </div>
  );
}
