import { useSyncExternalStore } from 'react';
import type { AiMeta, Event, Member, State } from './types';
import { LOCKED, type Permission, can, caseFingerprint, parseSections, reqFingerprint, uid } from './logic';
import { buildSeed } from './seed';

export const WORKSPACES = { 'demo-user': 'Demo workspace', 'demo-admin': 'Admin sandbox' } as const;
export type WsId = keyof typeof WORKSPACES;
const KEY = (w: string) => `bidforge:v1:${w}`, SESSION = 'bidforge:v1:session';
interface Session { ws: WsId; member: string }
export interface Toast { id: string; kind: 'ok' | 'err' | 'info'; text: string }
export interface Snapshot { state: State; me: Member; session: Session; toasts: Toast[]; storageError: string }
export interface ActionInput { action: string; perm: Permission; ownerId?: string | null; targetType: string; target: string; oppId: string | null; summary: string; ai?: AiMeta; correlationId?: string; quiet?: boolean; allowLocked?: boolean }

const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); return ''; } catch { return 'Browser storage is unavailable or full. Export a JSON backup to keep your work.'; } } };
export function hydrate(s: State): State { for (const d of s.documents) d.sections = parseSections(d.text); return s; }

/** Structural and relationship validation for imported or restored state. */
export function validateState(x: unknown): string | null {
  const s = x as State; if (!s || typeof s !== 'object' || s.version !== 1) return 'Not a BidForge version 1 workspace file';
  const lists = ['members', 'opportunities', 'documents', 'requirements', 'evidence', 'proposals', 'tasks', 'comments', 'submissions', 'alerts', 'events'] as const;
  for (const k of lists) { if (!Array.isArray(s[k])) return `Missing list: ${k}`; if (s[k].length > 5000) return `Too many records in ${k}`; }
  if (!s.workspace || typeof s.workspace.name !== 'string' || !['Assist', 'Copilot', 'Controlled Automation'].includes(s.workspace.autonomy)) return 'Invalid workspace profile';
  const opp = new Set(s.opportunities.map(o => o.id)), ev = new Set(s.evidence.map(e => e.id)), mem = new Set(s.members.map(m => m.id));
  if (opp.size !== s.opportunities.length || ev.size !== s.evidence.length) return 'Duplicate record IDs';
  if (!s.members.some(m => m.status === 'Active')) return 'No active member';
  for (const m of s.members) if (!['Manager', 'Contributor', 'Reviewer', 'Admin'].includes(m.role)) return `Invalid role for ${m.id}`;
  for (const e of s.evidence) if (typeof e.title !== 'string' || typeof e.content !== 'string' || !Array.isArray(e.tags) || Number.isNaN(Date.parse(e.validFrom))) return `Invalid evidence ${e.id}`;
  for (const o of s.opportunities) if (typeof o.title !== 'string' || !(o.status in { Draft: 1, 'In Review': 1, 'Changes Requested': 1, Approved: 1, 'Ready to Submit': 1, Submitted: 1, Awarded: 1, Declined: 1, Archived: 1 })) return `Invalid opportunity ${o.id}`;
  for (const r of s.requirements) { if (typeof r.quote !== 'string' || typeof r.response !== 'string' || !Array.isArray(r.evidenceIds)) return `Invalid requirement ${r.id}`; if (!opp.has(r.oppId)) return `${r.code} points to an unknown opportunity`; if (r.evidenceIds.some(i => !ev.has(i))) return `${r.code} links to unknown evidence`; if (r.ownerId && !mem.has(r.ownerId)) return `${r.code} has an unknown owner`; }
  for (const o of opp) { if (!s.submissions.some(z => z.oppId === o)) return `Opportunity ${o} has no submission record`; if (!s.proposals.some(z => z.oppId === o && Array.isArray(z.sections) && z.sections.every(y => typeof y.content === 'string' && Array.isArray(y.versions)))) return `Opportunity ${o} has no valid proposal`; }
  if (s.documents.some(d => typeof d.text !== 'string' || !opp.has(d.oppId))) return 'Invalid document';
  return null;
}
function load(ws: string): State { const raw = ls.get(KEY(ws)); if (raw) { try { const p = JSON.parse(raw); if (!validateState(p)) return hydrate(p); } catch { /* fall through to a fresh seed */ } } return hydrate(buildSeed(ws)); }
function serialize(s: State) { return JSON.stringify({ ...s, documents: s.documents.map(d => ({ ...d, sections: [] })) }); }
function loadSession(): Session { try { const s = JSON.parse(ls.get(SESSION) ?? ''); if (s.ws in WORKSPACES) return s; } catch { /* default */ } return { ws: 'demo-user', member: 'm-nadia' }; }

let session = loadSession(); let state = load(session.ws); let toasts: Toast[] = []; let storageError = '';
const subs = new Set<() => void>();
const who = () => state.members.find(m => m.id === session.member && m.status === 'Active') ?? state.members.find(m => m.status === 'Active')!;
let snap: Snapshot = { state, me: who(), session, toasts, storageError };
const emit = () => { snap = { state, me: who(), session, toasts, storageError }; subs.forEach(f => f()); };
const save = () => { storageError = ls.set(KEY(session.ws), serialize(state)); };
export const getSnap = () => snap;
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', e => { if (e.key === KEY(session.ws)) { state = load(session.ws); emit(); } });

export function toast(text: string, kind: Toast['kind'] = 'ok') { const t = { id: uid('t'), kind, text }; toasts = [...toasts.slice(-2), t]; emit(); setTimeout(() => { toasts = toasts.filter(x => x.id !== t.id); emit(); }, 5200); }
export const dismissToast = (id: string) => { toasts = toasts.filter(t => t.id !== id); emit(); };
export function startSession(ws: WsId, member: string) { if (session.ws === ws && session.member === member) return; const changed = session.ws !== ws; session = { ws, member }; ls.set(SESSION, JSON.stringify(session)); if (changed) state = load(ws); emit(); }
export const switchMember = (id: string) => { startSession(session.ws, id); toast(`Now acting as ${who().name}, ${who().role}`, 'info'); };
const mkEvent = (i: Omit<ActionInput, 'perm'>, outcome: Event['outcome'], summary = i.summary): Event => { const m = who(); return { id: uid('ev'), at: new Date().toISOString(), actor: m.name, actorRole: m.role, action: i.action, targetType: i.targetType, target: i.target, oppId: i.oppId, outcome, summary: summary.slice(0, 220), correlationId: i.correlationId ?? uid('cx').slice(3), seeded: false, ai: i.ai }; };

/** Every material change invalidates approvals whose fingerprint no longer matches. */
export function reconcile(d: State, cid: string): string[] {
  const notes: string[] = []; const sys = (action: string, targetType: string, target: string, oppId: string, summary: string) => { d.events.unshift({ id: uid('ev'), at: new Date().toISOString(), actor: 'BidForge rules', actorRole: 'System', action, targetType, target, oppId, outcome: 'Success', summary, correlationId: cid, seeded: false }); notes.push(summary); };
  for (const r of d.requirements) if (r.status === 'Approved' && (!r.review || r.review.fingerprint !== reqFingerprint(d, r))) { if (LOCKED.includes(d.opportunities.find(o => o.id === r.oppId)!.status)) continue; r.review = null; r.status = r.evidenceIds.length ? 'Evidence Attached' : r.response ? 'In Progress' : 'Missing'; sys('approval.invalidated', 'Requirement', r.code, r.oppId, `${r.code} changed after approval and needs review again`); }
  for (const s of d.submissions) { const o = d.opportunities.find(x => x.id === s.oppId)!; if (s.approval?.decision === 'Approved' && !s.approval.stale && !LOCKED.includes(o.status) && s.approval.fingerprint !== caseFingerprint(d, s.oppId)) { s.approval.stale = true; const from = o.status; o.status = 'Changes Requested'; s.history.push({ from, to: 'Changes Requested', at: new Date().toISOString(), by: 'BidForge rules', reason: 'Content changed after final approval' }); sys('approval.invalidated', 'Proposal', o.id, o.id, 'Final approval is stale because content changed'); } }
  return notes;
}
/** The single mutation path: permission check, copy, change, reconcile, audit, persist. `fn` may return an error string to abort. */
export function act(i: ActionInput, fn: (d: State, m: Member) => string | void): boolean {
  const m = who(); const deny = (msg: string, outcome: Event['outcome']) => { state = { ...state, events: [mkEvent(i, outcome, msg), ...state.events].slice(0, 1500) }; save(); toast(msg, 'err'); return false; };
  if (!can(m, i.perm, i.ownerId)) return deny(m.role === 'Contributor' && can({ ...m, role: 'Manager' }, i.perm) && i.ownerId !== undefined && i.ownerId !== m.id ? `Contributors can only edit work assigned to them (${i.target})` : `${m.role} cannot perform this action. Switch role in the top bar to continue.`, 'Denied');
  const o = i.oppId ? state.opportunities.find(x => x.id === i.oppId) : null;
  if (o && LOCKED.includes(o.status) && !i.allowLocked) return deny(`${o.title} is ${o.status.toLowerCase()} and locked for editing`, 'Denied');
  const d = structuredClone(state); const err = fn(d, m); if (err) return deny(err, 'Failed');
  const e = mkEvent(i, 'Success'); if (o) { const x = d.opportunities.find(y => y.id === o.id); if (x) x.updatedAt = e.at; }
  const notes = reconcile(d, e.correlationId); d.events.unshift(e); d.events = d.events.slice(0, 1500); state = d; save();
  if (i.quiet) emit(); else toast(notes.length ? `${i.summary}. ${notes[0]}.` : i.summary);
  return true;
}
export function logEvent(i: Omit<ActionInput, 'perm'>, outcome: Event['outcome'] = 'Success') { state = { ...state, events: [mkEvent(i, outcome), ...state.events].slice(0, 1500) }; save(); emit(); }
export function resetWorkspace() { state = hydrate(buildSeed(session.ws)); save(); toast('Synthetic data restored', 'info'); }
export function importState(json: string): string | null {
  if (!can(who(), 'import')) return `${who().role} cannot import a workspace`; if (json.length > 4_000_000) return 'File is larger than 4 MB';
  let p: State; try { p = JSON.parse(json); } catch { return 'File is not valid JSON'; } const err = validateState(p); if (err) return err;
  p.workspace.id = session.ws; state = hydrate(p); logEvent({ action: 'workspace.imported', targetType: 'Workspace', target: session.ws, oppId: null, summary: 'Imported a validated workspace file' }); toast('Workspace imported'); return null;
}
export const exportState = () => serialize(state);
