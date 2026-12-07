import { useEffect, useState } from 'preact/hooks';
import { db, deleteMeta, eraseEverything, setMeta } from '../db';
import { useCategories, useMeta, useRules, useTransactions } from '../hooks';
import { useNav } from '../nav';
import type { PasscodeRecord } from '../lib/lock';
import { saveFile } from '../lib/files';
import { BACKUP_INTERVALS, checkBackup, DEFAULT_BACKUP_EVERY_DAYS, restoreBackup, summarizeBackup, type BackupSummary } from '../lib/backup';
import { BackupCheckSheet, BackupSheet, openBackupFile } from './Backup';
import { AboutSheet, PrivacySheet, versionLabel } from './About';
import { WhatsNewSheet } from './WhatsNew';
import { ACCENTS, DEFAULT_ACCENT, SUPPORT_URL, type Accent } from '../lib/appearance';
import { ActionSheet, Field, Row, Section, Sheet } from '../components/ui';
import { TidyUp, useOldGuesses } from './TidyUp';
import { IMPORT_UNDO_KEY, undoLastImport, type ImportRecord } from '../lib/importUndo';
import { DuplicatesSheet } from './Duplicates';
import { SetPasscode } from './Lock';
import { CategoriesSheet } from './Categories';
import { RulesSheet } from './Rules';
import { AiSettings } from '../components/AiSettings';
import { StockPricesRow } from './StockPrices';
import { StockNewsRow } from './StockNews';
import { DEFAULT_SETTINGS, type PriceAlertRule } from '../lib/recurring';
import { GREET_NAME } from './Morning';
import type { AmountMode } from '../types';

const AUTO_LOCK = [
  { minutes: 0, label: 'Immediately' },
  { minutes: 1, label: 'After 1 minute' },
  { minutes: 5, label: 'After 5 minutes' },
  { minutes: 15, label: 'After 15 minutes' },
];

/** Settings, opened from the profile button. */
export function SettingsSheet(props: { onClose: () => void }) {
  return (
    <Sheet title="Settings" onClose={props.onClose}>
      <Settings />
    </Sheet>
  );
}

function Settings() {
  const nav = useNav();
  const passcode = useMeta<PasscodeRecord>('passcode');
  const autoLock = useMeta<number>('autoLockMinutes') ?? 1;
  const lastBackup = useMeta<number>('lastBackupAt');
  const categories = useCategories();
  const rules = useRules();
  const oldGuessCount = useOldGuesses()?.length ?? 0;
  const txns = useTransactions();
  const amountMode = useMeta<AmountMode>('recurringAmountMode') ?? DEFAULT_SETTINGS.amountMode;
  const priceAlert = useMeta<PriceAlertRule>('priceAlert') ?? DEFAULT_SETTINGS.priceAlert;
  const reminderDays = useMeta<number>('reminderDays') ?? DEFAULT_SETTINGS.reminderDays;
  const dismissedCount = useMeta<string[]>('dismissedRecurring')?.length ?? 0;
  const backupEvery = useMeta<number>('backupEveryDays') ?? DEFAULT_BACKUP_EVERY_DAYS;
  const accent = useMeta<Accent>('accent') ?? DEFAULT_ACCENT;
  const savedName = useMeta<string>(GREET_NAME);
  const [name, setName] = useState<string | null>(null);
  const lastImport = useMeta<ImportRecord[]>(IMPORT_UNDO_KEY)?.[0];
  const [ask, setAsk] = useState<null | 'remove-passcode' | 'erase' | 'autolock' | 'amount-mode' | 'reminder' | 'backup-every' | 'accent' | 'undo-import' | { restore: string; summary: BackupSummary }>(null);
  const [usage, setUsage] = useState<string>();

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => e.usage != null && setUsage(`${(e.usage / 1024 / 1024).toFixed(1)} MB`)).catch(() => {});
  }, [txns.length]);

  const setPasscode = () =>
    nav.present((close) => (
      <Sheet title="Passcode" onClose={close}>
        <SetPasscode
          onDone={async (record) => {
            await setMeta('passcode', record);
            nav.toast('Passcode set');
            close();
          }}
        />
      </Sheet>
    ));

  const pickRestore = (file: File) =>
    openBackupFile(nav, file, (text) => {
      try {
        setAsk({ restore: text, summary: summarizeBackup(text) });
      } catch (e) {
        nav.toast((e as Error).message);
      }
    }).catch((e) => nav.toast((e as Error).message));

  const pickCheck = (file: File) =>
    openBackupFile(nav, file, (text) => {
      try {
        const check = checkBackup(text);
        nav.present((close) => <BackupCheckSheet check={check} onClose={close} />);
      } catch (e) {
        nav.toast((e as Error).message);
      }
    }).catch((e) => nav.toast((e as Error).message));

  const exportCsv = async () => {
    const accounts = new Map((await db.accounts.toArray()).map((a) => [a.id, a.name]));
    const cats = new Map(categories.map((c) => [c.id, c.name]));
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = ['Date,Account,Payee,Category,Amount,Notes,Bank Description'];
    for (const t of [...txns].reverse()) {
      lines.push([t.date, accounts.get(t.accountId) ?? '', t.payee, cats.get(t.categoryId) ?? '', (t.amount / 100).toFixed(2), t.notes, t.description].map(esc).join(','));
    }
    await saveFile(`transactions-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv').catch(() => {});
  };

  return (
    <>
      <Section
        title="Backup"
        footer={
          <>
            Your data exists only on this phone. If you delete the app from your Home Screen, the data goes with it. Save a backup to iCloud Drive regularly; you can protect it with a password.
            {lastBackup ? ` Last backup: ${new Date(lastBackup).toLocaleDateString()}.` : ' No backup yet.'}
          </>
        }
      >
        <Row title="Back Up Now…" onClick={() => nav.present((close) => <BackupSheet onClose={close} />)} />
        <Row
          title="Backup Reminder"
          detail={BACKUP_INTERVALS.find((i) => i.days === backupEvery)?.label ?? `Every ${backupEvery} days`}
          onClick={() => setAsk('backup-every')}
        />
        <FilePickRow title="Restore from Backup…" onPick={pickRestore} />
        <FilePickRow title="Check a Backup File…" onPick={pickCheck} />
        <Row title="Export Transactions as CSV…" onClick={exportCsv} />
        {lastImport && (
          <Row
            title="Undo Last Import…"
            subtitle={`${lastImport.label}, ${new Date(lastImport.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
            onClick={() => setAsk('undo-import')}
            wrap
          />
        )}
      </Section>

      <Section title="Security" footer="The passcode protects this app when someone else has your unlocked phone. There is no way to recover a forgotten passcode.">
        {passcode ? (
          <>
            <Row title="Change Passcode" onClick={setPasscode} />
            <Row title="Lock" detail={AUTO_LOCK.find((a) => a.minutes === autoLock)?.label} onClick={() => setAsk('autolock')} />
            <Row title="Turn Passcode Off" danger onClick={() => setAsk('remove-passcode')} chevron={false} />
          </>
        ) : (
          <Row title="Turn Passcode On" onClick={setPasscode} />
        )}
      </Section>

      <Section title="Appearance">
        <Row
          icon={<span class="accent-swatch" data-swatch={accent} aria-hidden="true" />}
          title="Accent Color"
          detail={ACCENTS.find((a) => a.id === accent)?.label}
          onClick={() => setAsk('accent')}
        />
      </Section>
      <Section footer="Used only to greet you in the morning summary.">
        <Field label="Your Name">
          <input
            value={name ?? savedName ?? ''}
            placeholder="Optional"
            autocomplete="given-name"
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            onBlur={() => name != null && void (name.trim() ? setMeta(GREET_NAME, name.trim()) : deleteMeta(GREET_NAME))}
          />
        </Field>
      </Section>

      <Section title="Bills & Subscriptions">
        <Row title="Predict Variable Bills" detail={AMOUNT_MODES.find((m) => m.value === amountMode)?.short} onClick={() => setAsk('amount-mode')} />
        <Row title="Price Increase Alerts" detail={describeRule(priceAlert)} onClick={() => nav.present((close) => <PriceAlertSheet rule={priceAlert} onClose={close} />)} />
        <Row title="Show Upcoming" detail={`${reminderDays} day${reminderDays === 1 ? '' : 's'} ahead`} onClick={() => setAsk('reminder')} />
        {dismissedCount > 0 && (
          <Row
            title="Restore Dismissed Suggestions"
            detail={dismissedCount}
            onClick={async () => {
              await setMeta('dismissedRecurring', []);
              nav.toast('Suggestions restored');
            }}
          />
        )}
      </Section>

      <Section title="Categories & Rules">
        <Row title="Categories" detail={categories.length} onClick={() => nav.present((close) => <CategoriesSheet onClose={close} />)} />
        <Row title="Rules" subtitle="Auto-rename and categorize imports" detail={rules.length} onClick={() => nav.present((close) => <RulesSheet onClose={close} />)} />
        <Row title="Duplicate Imports" subtitle="Find transactions that came in twice" onClick={() => nav.present((close) => <DuplicatesSheet onClose={close} />)} />
        <Row
          title="Tidy Up Old Categories"
          subtitle="Review transactions filed by a guess"
          detail={oldGuessCount || undefined}
          onClick={() => nav.present((close) => <TidyUp onClose={close} />)}
        />
      </Section>

      <StockPricesRow />
      <StockNewsRow />

      <AiSettings />

      <Section
        title="Storage"
        footer="Stored in this browser’s private database on your iPhone. Nothing is uploaded; the app has no server. With stock prices or news on, only ticker symbols are sent, to Twelve Data and Alpha Vantage."
      >
        <Row title="Transactions" detail={txns.length.toLocaleString()} chevron={false} />
        {usage && <Row title="Space Used" detail={usage} chevron={false} />}
        <Row title="Erase All Data" danger chevron={false} onClick={() => setAsk('erase')} />
      </Section>

      <Section title="About">
        <Row title="What’s New" onClick={() => nav.present((close) => <WhatsNewSheet onClose={close} />)} />
        <Row title="Privacy" onClick={() => nav.present((close) => <PrivacySheet onClose={close} />)} />
        <Row title="About Finance Tracker" detail={versionLabel()} onClick={() => nav.present((close) => <AboutSheet onClose={close} />)} />
        {/* Until there's a pay-what-you-want link (VITE_SUPPORT_URL), this is a placeholder that says so. */}
        {SUPPORT_URL ? (
          <a class="row" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
            <span class="row-main">
              <span class="row-title">Support Finance Tracker</span>
              <span class="row-subtitle wrap">Free for everyone. Chip in what you like to keep it updated and running.</span>
            </span>
            <span class="chevron" aria-hidden="true">
              ›
            </span>
          </a>
        ) : (
          <Row
            title="Support Finance Tracker"
            subtitle="Free for everyone. Chip in what you like to keep it updated and running."
            onClick={() => nav.toast('Ways to support are coming soon. Thank you!')}
            wrap
          />
        )}
      </Section>
      <p class="section-footer center">Finance Tracker · private &amp; on-device</p>

      {ask === 'autolock' && (
        <ActionSheet
          title="Require passcode"
          actions={AUTO_LOCK.map((a) => ({
            label: a.label,
            bold: a.minutes === autoLock,
            onClick: async () => {
              await setMeta('autoLockMinutes', a.minutes);
              setAsk(null);
            },
          }))}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'amount-mode' && (
        <ActionSheet
          title="Predict variable bills"
          message="How to guess the next amount for bills that change, like electric. You can override it for any single bill."
          actions={AMOUNT_MODES.map((m) => ({
            label: m.label,
            bold: m.value === amountMode,
            onClick: async () => {
              await setMeta('recurringAmountMode', m.value);
              setAsk(null);
            },
          }))}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'reminder' && (
        <ActionSheet
          title="Show Upcoming Bills on Today"
          actions={[1, 3, 7, 14].map((d) => ({
            label: `${d} day${d === 1 ? '' : 's'} ahead`,
            bold: d === reminderDays,
            onClick: async () => {
              await setMeta('reminderDays', d);
              setAsk(null);
            },
          }))}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'accent' && (
        <ActionSheet
          title="Accent color"
          message="Colors the hero cards, charts, links and highlights. Money in stays green and warnings red, whatever you pick."
          actions={ACCENTS.map((a) => ({
            label: a.label,
            bold: a.id === accent,
            onClick: async () => {
              await setMeta('accent', a.id);
              setAsk(null);
            },
          }))}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'backup-every' && (
        <ActionSheet
          title="Remind me to back up"
          message="A reminder shows on Today when it’s been this long since your last backup."
          actions={BACKUP_INTERVALS.map((i) => ({
            label: i.label,
            bold: i.days === backupEvery,
            onClick: async () => {
              await setMeta('backupEveryDays', i.days);
              setAsk(null);
            },
          }))}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'remove-passcode' && (
        <ActionSheet
          message="Anyone with your unlocked phone will be able to open the app."
          actions={[
            {
              label: 'Turn Passcode Off',
              destructive: true,
              onClick: async () => {
                await deleteMeta('passcode');
                setAsk(null);
                nav.toast('Passcode off');
              },
            },
          ]}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'undo-import' && lastImport && (
        <ActionSheet
          title="Undo this import?"
          message={`${lastImport.label}. Its transactions are removed and anything it changed goes back to how it was, including edits you’ve made to those transactions since.`}
          actions={[
            {
              label: 'Undo Import',
              destructive: true,
              onClick: async () => {
                await undoLastImport();
                setAsk(null);
                nav.toast('Import undone');
              },
            },
          ]}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'erase' && (
        <ActionSheet
          title="Erase all data?"
          message="All accounts, transactions, rules and settings will be permanently deleted from this phone."
          actions={[{ label: 'Erase All Data', destructive: true, onClick: eraseEverything }]}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask && typeof ask === 'object' && (
        <ActionSheet
          title="Replace everything with this backup?"
          message={`Backup from ${new Date(ask.summary.exportedAt).toLocaleString()} with ${ask.summary.accounts} accounts and ${ask.summary.transactions} transactions. Everything currently in the app will be replaced.`}
          actions={[
            {
              label: 'Restore Backup',
              destructive: true,
              onClick: async () => {
                try {
                  await restoreBackup(db, ask.restore);
                  nav.toast('Backup restored');
                } catch (e) {
                  nav.toast(`Restore failed: ${(e as Error).message}`);
                }
                setAsk(null);
              },
            },
          ]}
          onCancel={() => setAsk(null)}
        />
      )}
    </>
  );
}

/** A row that opens the file picker for a backup file. */
function FilePickRow(props: { title: string; onPick: (file: File) => void }) {
  return (
    <label class="row">
      <span class="row-main">
        <span class="row-title">{props.title}</span>
      </span>
      <span class="chevron">›</span>
      <input
        type="file"
        class="hidden-file"
        accept=".json,application/json"
        aria-label={props.title}
        onChange={(e) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (f) props.onPick(f);
          (e.target as HTMLInputElement).value = '';
        }}
      />
    </label>
  );
}

const AMOUNT_MODES: { value: AmountMode; label: string; short: string }[] = [
  { value: 'average', label: 'Average of the last 3 charges', short: 'Average' },
  { value: 'last', label: 'Same as the last charge', short: 'Last charge' },
  { value: 'manual', label: 'The amount I enter', short: 'Manual' },
];

function describeRule(r: PriceAlertRule): string {
  if (r.mode === 'off') return 'Off';
  if (r.mode === 'any') return 'Any increase';
  return r.mode === 'percent' ? `Over ${r.value}%` : `Over $${r.value}`;
}

function PriceAlertSheet(props: { rule: PriceAlertRule; onClose: () => void }) {
  const [mode, setMode] = useState(props.rule.mode);
  const [value, setValue] = useState(String(props.rule.value));
  const num = Number(value);
  const needsValue = mode === 'percent' || mode === 'dollars';
  const valid = !needsValue || (Number.isFinite(num) && num >= 0);
  return (
    <Sheet
      title="Price Alerts"
      onClose={props.onClose}
      saveDisabled={!valid}
      onSave={async () => {
        await setMeta('priceAlert', { mode, value: needsValue ? num : 0 });
        props.onClose();
      }}
    >
      <Section footer="Compares each new charge with the previous one. Card payments and income are never flagged.">
        <Field label="Alert me">
          <select value={mode} onChange={(e) => setMode((e.target as HTMLSelectElement).value as PriceAlertRule['mode'])}>
            <option value="percent">When it goes up more than a %</option>
            <option value="dollars">When it goes up more than $</option>
            <option value="any">On any increase</option>
            <option value="off">Never</option>
          </select>
        </Field>
        {needsValue && (
          <Field label={mode === 'percent' ? 'Percent' : 'Dollars'}>
            <input inputMode="decimal" value={value} onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
          </Field>
        )}
      </Section>
    </Sheet>
  );
}
