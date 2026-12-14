import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import { Home } from './Home.tsx';
import { Studio, type Tab } from './Studio.tsx';

// Routes: #/ (projects) and #/p/<id>/<tab>
function parse(): { id?: string; tab: Tab } {
  const [, kind, id, tab] = location.hash.replace(/^#/, '').split('/');
  const tabs: Tab[] = ['brief', 'storyboard', 'edit', 'export'];
  return kind === 'p' && id ? { id, tab: tabs.includes(tab as Tab) ? (tab as Tab) : 'brief' } : { tab: 'brief' };
}

function App() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.id, route.tab]);
  if (!route.id) return <Home open={(id) => { location.hash = `#/p/${id}/brief`; }} />;
  return <Studio key={route.id} id={route.id} tab={route.tab} go={(t) => { location.hash = `#/p/${route.id}/${t}`; }} home={() => { location.hash = '#/'; }} />;
}

createRoot(document.getElementById('root')!).render(<App />);
