import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Project } from '../../remotion/types.ts';
import './styles.css';
import { api } from './api.ts';
import { Home, NewProject } from './Home.tsx';
import { Settings } from './Settings.tsx';
import { Studio, type Tab } from './Studio.tsx';

// Routes: #/ (all videos), #/new, #/settings and #/p/<id>/<tab>
type Route = { view: 'home' | 'new' | 'settings' | 'project'; id?: string; tab: Tab };
function parse(): Route {
  const [, kind, id, tab] = location.hash.replace(/^#/, '').split('/');
  const tabs: Tab[] = ['brief', 'storyboard', 'edit', 'export'];
  if (kind === 'p' && id) return { view: 'project', id, tab: tabs.includes(tab as Tab) ? (tab as Tab) : 'brief' };
  return { view: kind === 'new' || kind === 'settings' ? kind : 'home', tab: 'brief' };
}

const openProject = (id: string) => { location.hash = `#/p/${id}/brief`; };

function Sidebar({ projects, route }: { projects: Project[]; route: Route }) {
  return (
    <nav className="side" aria-label="Videos">
      <a className="side-head" href="#/"><span className="logo" aria-hidden>S</span>Shortform Studio</a>
      <a className={`side-item${route.view === 'new' ? ' on' : ''}`} href="#/new"><span className="side-icon" aria-hidden>+</span>New video</a>
      <a className={`side-item${route.view === 'home' ? ' on' : ''}`} href="#/"><span className="side-icon" aria-hidden>▦</span>All videos</a>
      <a className={`side-item${route.view === 'settings' ? ' on' : ''}`} href="#/settings"><span className="side-icon" aria-hidden>⚙</span>Setup and API keys</a>
      {projects.length > 0 && <span className="side-label">Recent</span>}
      <div className="side-list">
        {projects.slice(0, 30).map((p) => (
          <a key={p.id} className={`side-item${route.id === p.id ? ' on' : ''}`} href={`#/p/${p.id}/brief`} title={p.title}>
            <span className="side-icon" aria-hidden>▢</span><span className="side-text">{p.title}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

function App() {
  const [route, setRoute] = useState(parse);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // Reload the list on every navigation so new and renamed videos show up in the sidebar.
  useEffect(() => { api.projects().then(setProjects).catch((e) => setError(e.message)); }, [route.view, route.id]);
  useEffect(() => { window.scrollTo(0, 0); }, [route.view, route.id, route.tab]);

  return (
    <div className="app">
      <Sidebar projects={projects ?? []} route={route} />
      <div className="page">
        {route.view === 'home' && <Home projects={projects} error={error} open={openProject} />}
        {route.view === 'settings' && <Settings />}
        {route.view === 'new' && <NewProject onCancel={() => { location.hash = '#/'; }} onCreated={(p) => openProject(p.id)} />}
        {route.view === 'project' && route.id && (
          <Studio key={route.id} id={route.id} tab={route.tab} go={(t) => { location.hash = `#/p/${route.id}/${t}`; }} home={() => { location.hash = '#/'; }} />
        )}
      </div>
    </div>
  );
}

// The first visit lands on Setup, which checks the free tools and offers the optional ones.
if (!location.hash && !localStorage.getItem('setupSeen')) { localStorage.setItem('setupSeen', '1'); location.hash = '#/settings'; }

createRoot(document.getElementById('root')!).render(<App />);
