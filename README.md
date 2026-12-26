# BidForge

**From opportunity to submission.** BidForge turns grants, RFPs and tenders into a cited requirement matrix, a reviewed proposal and an explainable readiness score. It is designed first for proposal teams in Dhaka.

All demo organizations, people and opportunities are synthetic. Do not enter confidential data.

## What works

- Import pasted text, TXT or text PDFs with page and clause numbers
- Requirement extraction with excerpts matched against the source
- Compliance matrix, shared evidence library with expiry and verification, and assignments
- Cited drafting with change preview and version history
- Deterministic readiness score and an impact simulator that never saves
- Reviews, stale-approval detection, seven submission gates, audit timeline and exports

See `/features` for twelve numbered claims with direct test steps.

## Run

```bash
npm install
npm run dev
npm test
npm run build
```

`npm run dev` does not run the server function, so the app shows labelled deterministic results. Use `vercel dev` to run `/api/ai` locally.

## Configuration

`GEMINI_API_KEY` (server only) enables live extraction, drafting and review. Without it, or on any provider error, BidForge keeps your drafts and uses labelled deterministic results.

## Structure

| Path | Purpose |
|---|---|
| `src/lib/logic.ts` | Scoring, gates, permissions, grounding, ranking and drafting rules |
| `src/lib/store.ts` | Typed store with one audited mutation path and local persistence |
| `src/lib/actions.ts` | Business actions |
| `src/lib/ai.ts` | AI orchestrator and fallbacks |
| `api/ai.js` | Vercel function with three fixed Gemini tasks |
| `src/content/registry.ts` | Feature claims and recorded checks |
| `tests/` | Rules, store and endpoint tests |

## Limitations

- Records stay in one browser. There are no accounts, server database or cross-device sync.
- Roles are simulated and do not prove identity. The audit trail is not tamper-proof.
- There is no OCR and no automated submission to external portals.
- The score measures completion. It does not predict eligibility or award.
