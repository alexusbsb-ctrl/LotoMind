import { useEffect, useRef, useState } from "react";
import { CirclePlay, Pause, RotateCcw } from "lucide-react";
import { Button } from "./ui/button";
import { type Lottery, show } from "../lib/loto";

/** Matter.js rigid bodies: mass, gravity, restitution, agitation and a real exit. */
export function PhysicsGlobe({ lot, freq }: { lot: Lottery; freq: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const runningRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [seed, setSeed] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false,
      raf = 0;
    let cleanup = () => {};
    runningRef.current = false;
    setRunning(false);
    setDrawn([]);
    void import("matter-js")
      .then((mod) => {
        if (disposed) return;
        const M = mod.default;
        const ctx = canvas.current?.getContext("2d");
        if (!ctx) return;
        const W = 560,
          H = 420,
          engine = M.Engine.create();
        engine.gravity.y = 1;
        const maxF = Math.max(1, ...freq.slice(1)),
          radius = lot.max === 25 ? 15 : 9;
        const balls = Array.from({ length: lot.max }, (_, i) => {
          const n = i + 1;
          const body = M.Bodies.circle(30 + (i % 10) * 54, 35 + Math.floor(i / 10) * 28, radius, {
            restitution: 0.8,
            friction: 0.02,
            frictionAir: 0.001,
            label: String(n),
          });
          M.Body.setMass(body, 1 + (freq[n] ?? 0) / maxF);
          return body;
        });
        const opts = { isStatic: true };
        const floor = M.Bodies.rectangle(W / 2, H + 10, 88, 24, opts);
        M.Composite.add(engine.world, [
          M.Bodies.rectangle(-10, H / 2, 20, H * 2, opts),
          M.Bodies.rectangle(W + 10, H / 2, 20, H * 2, opts),
          M.Bodies.rectangle(W / 2, -12, W + 40, 24, opts),
          M.Bodies.rectangle(116, H + 10, 232, 24, opts),
          M.Bodies.rectangle(444, H + 10, 232, 24, opts),
          floor,
          ...balls,
        ]);
        let ticks = 0,
          last = 0,
          accumulator = 0;
        const out: number[] = [];
        const css = getComputedStyle(document.documentElement);
        const color = (token: string) => css.getPropertyValue(token).trim();
        const step = (now: number) => {
          if (disposed) return;
          accumulator += Math.min(50, last ? now - last : 16.67);
          last = now;
          M.Body.setPosition(floor, { x: W / 2, y: runningRef.current ? H + 200 : H + 10 });
          while (accumulator >= 1000 / 60) {
            ticks++;
            if (runningRef.current && ticks % 40 === 0) {
              for (const b of balls)
                if (b.position.y < H + 30) {
                  M.Body.applyForce(b, b.position, {
                    x: (Math.random() - 0.5) * 0.045,
                    y: -0.025 - Math.random() * 0.025,
                  });
                }
            }
            M.Engine.update(engine, 1000 / 60);
            accumulator -= 1000 / 60;
            for (const b of balls) {
              const n = Number(b.label);
              if (b.position.y > H + 25 && !out.includes(n)) {
                M.Composite.remove(engine.world, b);
                if (runningRef.current && out.length < lot.picks) {
                  out.push(n);
                  setDrawn([...out]);
                }
                if (out.length === lot.picks) {
                  runningRef.current = false;
                  setRunning(false);
                  M.Body.setPosition(floor, { x: W / 2, y: H + 10 });
                }
              }
            }
          }
          ctx.fillStyle = color("--muted");
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = color("--border");
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, H - 2);
          ctx.lineTo(232, H - 2);
          ctx.moveTo(328, H - 2);
          ctx.lineTo(W, H - 2);
          ctx.stroke();
          for (const b of balls)
            if (b.position.y < H + radius) {
              ctx.beginPath();
              ctx.arc(b.position.x, b.position.y, radius, 0, Math.PI * 2);
              ctx.fillStyle = b.mass > 1.7 ? color("--primary") : color("--secondary");
              ctx.fill();
              ctx.fillStyle = b.mass > 1.7 ? color("--primary-foreground") : color("--foreground");
              ctx.font = `600 ${radius}px ui-monospace, monospace`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(show(Number(b.label), lot), b.position.x, b.position.y + 1);
            }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        cleanup = () => M.Engine.clear(engine);
      })
      .catch(() => setError("Não foi possível iniciar o globo físico."));
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [lot, freq, seed]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <canvas
        ref={canvas}
        width={560}
        height={420}
        className="w-full rounded-lg border border-border"
        aria-label="Globo físico"
      />
      <div className="space-y-4">
        <div className="font-mono text-xs text-muted-foreground">GRAVIDADE · MASSA · COLISÕES</div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={drawn.length === lot.picks || !!error}
            onClick={() => {
              runningRef.current = !runningRef.current;
              setRunning(runningRef.current);
            }}
          >
            {running ? <Pause /> : <CirclePlay />}
            {running ? "Pausar" : "Sortear"}
          </Button>
          <Button
            variant="outline"
            size="icon"
            title="Reiniciar"
            aria-label="Reiniciar"
            onClick={() => setSeed((s) => s + 1)}
          >
            <RotateCcw />
          </Button>
        </div>
        <div className="flex min-h-24 flex-wrap content-start gap-1.5">
          {[...drawn]
            .sort((a, b) => a - b)
            .map((n) => (
              <span key={n} className="number-ball">
                {show(n, lot)}
              </span>
            ))}
        </div>
        <p className="font-mono text-xs text-muted-foreground" role="status">
          {drawn.length}/{lot.picks} bolas
        </p>
        <p className="text-xs text-muted-foreground">
          Simulação experimental. Não reproduz o sorteio oficial nem prevê resultados.
        </p>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}
