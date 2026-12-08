import { useState } from 'preact/hooks';
import { enableAi, removeAi, useAi } from '../ai/client';
import { ActionSheet, Row, Section } from './ui';
import { Glyph } from './icons';

const mb = (bytes?: number) => (bytes ? `${Math.round(bytes / 1e6)} MB` : '');

export function AiSettings() {
  const ai = useAi();
  const [confirm, setConfirm] = useState(false);
  const footer =
    'The AI runs entirely on this phone: a one-time download from this app’s own site, then it works offline. Nothing you type or store is sent anywhere. Numbers in answers are always calculated by the app, not the AI.';

  return (
    <Section title="On-device AI" footer={footer}>
      {ai.phase === 'checking' && <Row icon={<Glyph name="spark" />} title="Checking…" chevron={false} />}
      {ai.phase === 'unavailable' && <Row icon={<Glyph name="spark" />} title="Not Available" subtitle="Not included in this copy of the app" chevron={false} />}
      {ai.phase === 'off' && (
        <Row icon={<Glyph name="download" />} title="Download On-Device AI" subtitle="Category suggestions and questions in your own words." detail={mb(ai.sizeBytes)} onClick={() => void enableAi()} />
      )}
      {ai.phase === 'downloading' && (
        <div class="row">
          <span class="row-main">
            <span class="row-title">{ai.progress && ai.progress.loaded < ai.progress.total ? 'Downloading…' : 'Loading…'}</span>
            <span class="goal-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ai.progress?.total ? Math.round((ai.progress.loaded / ai.progress.total) * 100) : 0}>
              <span class="goal-fill" style={{ width: `${ai.progress?.total ? (ai.progress.loaded / ai.progress.total) * 100 : 2}%` }} />
            </span>
            <span class="row-subtitle">
              {ai.progress?.total ? `${mb(ai.progress.loaded)} of ${mb(ai.progress.total)}` : 'Starting…'} · you can keep using the app
            </span>
          </span>
        </div>
      )}
      {ai.phase === 'ready' && (
        <>
          <Row icon={<Glyph name="spark" />} title="Categorizing & Questions" subtitle="Suggests categories; understands questions in your own words" detail="On ✓" chevron={false} />
          <Row icon={<Glyph name="close" />} title="Remove AI from This Phone" danger chevron={false} onClick={() => setConfirm(true)} />
        </>
      )}
      {ai.phase === 'error' && (
        <>
          <Row icon={<Glyph name="alert" />} title="AI Couldn’t Start" subtitle={ai.error} chevron={false} />
          <Row icon={<Glyph name="repeat" />} title="Try Again" onClick={() => void enableAi()} />
          <Row icon={<Glyph name="close" />} title="Remove AI from This Phone" danger chevron={false} onClick={() => setConfirm(true)} />
        </>
      )}
      {confirm && (
        <ActionSheet
          message="Delete the downloaded AI model from this phone? Your data isn’t affected, and you can download it again later."
          actions={[
            {
              label: 'Remove AI',
              destructive: true,
              onClick: async () => {
                setConfirm(false);
                await removeAi();
              },
            },
          ]}
          onCancel={() => setConfirm(false)}
        />
      )}
    </Section>
  );
}
