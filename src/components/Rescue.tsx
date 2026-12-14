/**
 * When something breaks, a screen that says so instead of a blank page: what went wrong (to send on),
 * a way to save a backup of your data first (it's all on this phone), and a way to get the newest
 * version. It reads the database directly, so it works even when the part that broke is the app's own
 * copy of the data. Styled inline, so it shows even if the stylesheet didn't load.
 */
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { db, setMeta } from '../db';
import { exportBackup } from '../lib/backup';
import { saveFile } from '../lib/files';

export function errorText(e: unknown): string {
  if (e instanceof Error) {
    // Chrome's stack starts with the message; Safari's doesn't.
    const head = `${e.name}: ${e.message}`;
    const stack = e.stack ?? '';
    return (stack.startsWith(head) ? stack : `${head}\n${stack}`).split('\n').slice(0, 7).join('\n').trim();
  }
  return String(e);
}

/** Puts the newest version in place: the one already waiting, or after a fresh check. */
async function updateNow() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.update().catch(() => {});
      const next = reg.waiting ?? reg.installing;
      if (next) {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        next.postMessage({ type: 'SKIP_WAITING' });
        setTimeout(() => location.reload(), 4000);
        return;
      }
    }
  } catch {
    // Fall through to a plain reload.
  }
  location.reload();
}

const button = (primary: boolean) => ({
  display: 'block',
  width: '100%',
  margin: '0 0 12px',
  padding: '14px 16px',
  border: 0,
  borderRadius: '14px',
  font: 'inherit',
  fontWeight: 600,
  fontSize: '17px',
  color: primary ? '#050506' : '#fff',
  background: primary ? '#fff' : 'rgba(255,255,255,0.12)',
});

export function EmergencyScreen(props: { error: unknown }) {
  // The backup is read first, so the save is still part of the tap (the share sheet needs that).
  const [backup, setBackup] = useState<{ name: string; text: string } | { failed: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string>();
  useEffect(() => {
    exportBackup(db)
      .then((text) => setBackup({ name: `finance-backup-${new Date().toISOString().slice(0, 10)}.json`, text }))
      .catch((e) => setBackup({ failed: errorText(e) }));
  }, []);
  const save = async () => {
    if (!backup || 'failed' in backup) return;
    try {
      await saveFile(backup.name, backup.text, 'application/json');
      setSaved(true);
      setNote(undefined);
      await setMeta('lastBackupAt', Date.now()).catch(() => {});
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setNote(`Couldn’t save: ${(e as Error).message}`);
    }
  };
  return (
    <main
      role="alert"
      style={{
        minHeight: '100vh',
        boxSizing: 'border-box',
        padding: 'calc(env(safe-area-inset-top) + 32px) 20px calc(env(safe-area-inset-bottom) + 24px)',
        background: '#050506',
        color: '#fff',
        fontFamily: '-apple-system, system-ui, sans-serif',
        lineHeight: 1.45,
      }}
    >
      <h1 style={{ margin: '0 0 12px', fontSize: '30px', fontWeight: 700 }}>Something went wrong</h1>
      <p style={{ margin: '0 0 20px', fontSize: '17px', color: 'rgba(255,255,255,0.8)' }}>
        Your data is still on this phone. Save a backup of it first, then get the newest version: a fix may already be there.
      </p>
      <button type="button" style={button(true)} disabled={!backup || 'failed' in backup} onClick={save}>
        {saved ? 'Backup Saved ✓' : backup ? 'Save a Backup of Your Data' : 'Reading your data…'}
      </button>
      {backup && 'failed' in backup && <p style={{ margin: '0 0 12px', color: '#ff8a80' }}>The backup couldn’t be read: {backup.failed}</p>}
      {note && <p style={{ margin: '0 0 12px', color: '#ff8a80' }}>{note}</p>}
      <button type="button" style={button(false)} onClick={() => void updateNow()}>
        Get the Newest Version
      </button>
      <button type="button" style={button(false)} onClick={() => location.reload()}>
        Try Again
      </button>
      <p style={{ margin: '20px 0 8px', fontSize: '15px', color: 'rgba(255,255,255,0.7)' }}>What went wrong (a screenshot of this helps fix it):</p>
      <pre
        style={{
          margin: 0,
          padding: '12px',
          borderRadius: '12px',
          background: 'rgba(255,255,255,0.08)',
          fontSize: '12px',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          color: 'rgba(255,255,255,0.85)',
        }}
      >
        {errorText(props.error)}
      </pre>
    </main>
  );
}

/** Catches anything that breaks while the app draws itself, and shows the screen above instead. */
export class Rescue extends Component<{ children: ComponentChildren }, { error?: unknown }> {
  state: { error?: unknown } = {};
  componentDidCatch(error: unknown) {
    console.error(error);
    this.setState({ error });
  }
  render() {
    return this.state.error !== undefined ? <EmergencyScreen error={this.state.error} /> : this.props.children;
  }
}
