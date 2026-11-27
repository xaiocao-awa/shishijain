import React from 'react';
import ReactDOM from 'react-dom/client';
import { NotePage } from './pages/NotePage';
import { SettingsPage } from './pages/SettingsPage';
import { ReminderPage } from './pages/ReminderPage';
import { OverviewPage } from './pages/OverviewPage';
import './styles.css';

const params = new URLSearchParams(window.location.search);
const view = params.get('window') ?? 'note';
const noteId = params.get('noteId') ?? undefined;
document.body.dataset.view = view;

window.addEventListener('error', (event) => {
  void window.shishi?.logError(`${event.message} (${event.filename}:${event.lineno})`);
});
window.addEventListener('unhandledrejection', (event) => {
  void window.shishi?.logError(`未处理的 Promise 异常：${String(event.reason)}`);
});

function App() {
  if (view === 'settings') return <SettingsPage />;
  if (view === 'overview') return <OverviewPage />;
  if (view === 'reminder') return <ReminderPage />;
  return <NotePage noteId={noteId} />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
