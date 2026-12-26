import { Component, StrictMode, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import './styles.css';
import Shell from './ui/Shell';
import Guide from './ui/Guide';
import { Card, Empty, Public, UseSession } from './ui/kit';
import Landing from './pages/Landing';
import { Opportunities, OpportunityDetail, Overview } from './pages/Workspace';
import { Compliance, EvidencePage, Studio } from './pages/Work2';
import { AiWorkforce, Governance, Submissions, Team } from './pages/Work3';
import { AdminPage, Architecture, Audit, DataPage, DocsPage, Features, ProjectPage, PromptPage, Security } from './pages/Docs';
import Market, { Pitch, Presentation } from './pages/Market';

const TITLES: Record<string, string> = { app: 'Workspace', 'demo-user': 'Guided demo', 'demo-admin': 'Admin sandbox', admin: 'Administration', features: 'Feature claims', architecture: 'Architecture', data: 'Data', security: 'Security', audit: 'Audit', presentation: 'Presentation', pitchdeck: 'Pitch deck', market: 'Market', docs: 'Documentation', prompt: 'Master prompt', project: 'Project evidence' };
function Titles() { const { pathname, hash } = useLocation(); useEffect(() => { const t = TITLES[pathname.split('/')[1]]; document.title = t ? `${t} | BidForge` : 'BidForge | From opportunity to submission'; if (hash) document.querySelector(hash)?.scrollIntoView(); else scrollTo(0, 0); }, [pathname, hash]); return null; }
class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } render() { return this.state.bad ? <div className="crash"><h1>This view could not be shown</h1><p>Your saved data has not been removed.</p><a className="btn primary" href="/app">Reload the workspace</a><a className="btn" href="/">Home</a></div> : this.props.children; } }
const DemoUser = () => <UseSession ws="demo-user" member="m-nadia"><div className="pagehead"><div><h1>Guided demo</h1><p>You are Nadia Rahman, a sample proposal manager. Each step changes the real sandbox.</p></div><Link className="btn primary" to="/app?opp=digital-skills">Open workspace</Link></div><Guide /><Card title="What to look for"><ul><li>The score moves only when a record changes.</li><li>Steps that need a reviewer switch the visible role for you.</li><li>Use the reset button in the top bar to start again.</li></ul></Card></UseSession>;

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><Titles /><Boundary><Routes>
  <Route path="/" element={<Landing />} />
  <Route path="/app" element={<Shell><Outlet /></Shell>}><Route index element={<Overview />} /><Route path="opportunities" element={<Opportunities />} /><Route path="opportunities/:id" element={<OpportunityDetail />} /><Route path="compliance" element={<Compliance />} /><Route path="studio" element={<Studio />} /><Route path="evidence" element={<EvidencePage />} /><Route path="team" element={<Team />} /><Route path="submissions" element={<Submissions />} /><Route path="ai" element={<AiWorkforce />} /><Route path="governance" element={<Governance />} /><Route path="*" element={<Empty title="This workspace page does not exist"><Link className="btn" to="/app">Back to Overview</Link></Empty>} /></Route>
  <Route path="/demo-user" element={<Shell><DemoUser /></Shell>} /><Route path="/demo-admin" element={<Shell><UseSession ws="demo-admin" member="m-priya"><Governance intro /></UseSession></Shell>} />
  <Route path="/admin" element={<AdminPage />} /><Route path="/features" element={<Features />} /><Route path="/architecture" element={<Architecture />} /><Route path="/data" element={<DataPage />} /><Route path="/security" element={<Security />} /><Route path="/audit" element={<Audit />} /><Route path="/presentation" element={<Presentation />} /><Route path="/pitchdeck" element={<Pitch />} /><Route path="/market" element={<Market />} /><Route path="/docs" element={<DocsPage />} /><Route path="/prompt" element={<PromptPage />} /><Route path="/project" element={<ProjectPage />} />
  <Route path="*" element={<Public><article className="doc"><h1>Page not found</h1><p className="lead">The address does not match a BidForge page.</p><Link className="btn primary" to="/">Go to the Project Center</Link></article></Public>} />
</Routes></Boundary></BrowserRouter></StrictMode>);
