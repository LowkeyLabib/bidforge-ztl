import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Badge, Breakdown, Btn, Public, ROUTES, Score, SourceView } from '../ui/kit';
import { buildSeed } from '../lib/seed';
import { evidenceValidity, readiness, reqFingerprint } from '../lib/logic';

/** Interactive preview: runs the production scoring function on an isolated in-memory copy of the sample. */
function Preview() {
  const base = useMemo(() => buildSeed('preview'), []); const [ev, setEv] = useState('E-03'), [ok, setOk] = useState(false);
  const s = useMemo(() => { const d = structuredClone(base); const r = d.requirements.find(x => x.oppId === 'digital-skills' && x.code === 'R-04')!; r.evidenceIds = [ev]; if (ok) { r.status = 'Approved'; r.review = { decision: 'Approved', by: 'Preview', at: '', reason: '', fingerprint: reqFingerprint(d, r) }; } return d; }, [base, ev, ok]);
  const r = s.requirements.find(x => x.oppId === 'digital-skills' && x.code === 'R-04')!, e = s.evidence.find(x => x.id === ev)!; const start = readiness(base, 'digital-skills').score!, now = readiness(s, 'digital-skills'); const valid = evidenceValidity(e, Date.now(), r.evidenceCategory) === 'Valid';
  return <section className="preview" aria-label="Interactive preview"><div className="pv-l"><div className="row spread"><b>Source, clause {r.sectionRef}</b><small>Page {r.page}</small></div><SourceView text={s.documents[0].text} quote={r.quote} activeRef={r.sectionRef} /></div>
    <div className="pv-r"><div className="row spread"><Score r={now} delta={now.score! - start} /></div><h3>R-04 {r.summary}</h3><div className="evrow"><div><b>{e.id}</b> {e.title}</div><Badge>{evidenceValidity(e, Date.now(), r.evidenceCategory)}</Badge></div>
      <div className="row">{!valid ? <Btn kind="primary" onClick={() => setEv('E-04')}>Replace with E-04</Btn> : !ok ? <Btn kind="good" onClick={() => setOk(true)}>Approve as reviewer</Btn> : <Link className="btn primary" to="/demo-user">Continue in the demo</Link>}{valid && <Btn kind="quiet" onClick={() => { setEv('E-03'); setOk(false); }}>Start again</Btn>}</div><Breakdown r={now} /></div></section>;
}
export default function Landing() {
  return <Public wide><section className="hero"><div><h1>From opportunity to submission.</h1><p>BidForge turns a dense grant, RFP or tender into a cited requirement matrix, a reviewed proposal and a readiness score your team can explain.</p><div className="row"><Link className="btn primary big" to="/demo-user">Launch Demo <ArrowRight size={17} /></Link><Link className="btn big" to="/demo-admin">Admin Demo</Link><a className="btn quiet big" href="#center">Project Center</a></div><p className="hint">No login. Synthetic data. Built first for proposal teams in Dhaka.</p></div></section>
    <Preview />
    <section className="how"><h2>One case, from clause to sign-off</h2><ol>{[['Read the source', 'Import a PDF, a text file or pasted text. Every requirement keeps its exact excerpt, page and section.'], ['Prove each answer', 'Link current, verified records. Expired or unverified proof never counts towards a mandatory clause.'], ['Draft with citations', 'Sections cite requirement and evidence IDs. Missing facts are marked, not invented.'], ['Decide as a team', 'Reviewers approve or reject with a reason. A material change makes the approval stale.'], ['Pass the gate', 'Submission stays blocked until responses, evidence, approvals and the deadline all check out.']].map(([t, d]) => <li key={t}><b>{t}</b><p>{d}</p></li>)}</ol></section>
    <section className="who"><h2>Who it is for</h2><div className="three"><div><b>Nonprofits</b><p>Reuse registration, policy and results records across calls instead of rebuilding each annex.</p></div><div><b>SMEs and exporters</b><p>See which mandatory clauses you cannot yet evidence before spending days on a tender.</p></div><div><b>Proposal consultants</b><p>Show clients exactly what is missing, who owns it and what it is worth in readiness.</p></div></div></section>
    <section id="center" className="center"><h2>Project Center</h2><p>Every page is public and opens without an account.</p><div className="centergrid">{ROUTES.map(([h, l, d]) => <Link key={h} to={h}><b>{l}</b><span>{d}</span><small>{h}</small></Link>)}</div></section></Public>;
}
