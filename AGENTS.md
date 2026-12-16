<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## LotoMind rules
- All lottery logic lives in pure functions in src/lib/loto.ts (tested in src/test/loto.test.ts); the app is client-only so the Electron bundle works offline.
- Spreadsheets are read/written in the browser with SheetJS (`xlsx`), loaded via dynamic import to stay out of SSR.
- Positional grouping = deterministic k-means on grid row+column counts, so every past game lands in exactly one group.
- Windows desktop build: electron/ + .github/workflows/windows.yml using @electron/packager (not electron-builder).

- Prerender the public index and package only dist/client for Electron, so no Cloudflare-specific server code is shipped into Windows.
- Use Matter.js for rigid-body simulation, dynamically imported after hydration, to share a proven physics engine between browser and desktop.
- Persist the workbook in browser IndexedDB, not a remote service, so closing the offline desktop app does not lose the imported history.
- Lotomania maximum games use a deterministic beam search over contest groups whose union fits the bet, then pick groups sharing no contest; a genetic search over numbers stalled at 5 contests.
- The number of maximum games is chosen by the user and clamped by clampQuantity in src/lib/loto.ts, so UI, export and tests share one limit.
- Lotofácil maximum games count contests at lot.minHits or more (set in LOTTERIES), found exactly by counting every draw's two-swap neighbours in a Uint8Array; top-score-only gives 1 contest per game because draws never repeat.
- Bet checking reads placed wagers from the `betSheet` of each lottery and scores them against a typed draw; prize tiers live in `isPrize` in `src/lib/loto.ts`. Why: the user checks real wagers after a draw, not one bet against the history.
