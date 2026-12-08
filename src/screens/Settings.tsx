import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Glyph, type GlyphName } from '../components/icons';
import { db, deleteMeta, eraseEverything, setMeta } from '../db';
import { useCategories, useMeta, useRules, useTransactions } from '../hooks';
import { useNav } from '../nav';
import type { PasscodeRecord } from '../lib/lock';
import { saveFile } from '../lib/files';
import { BACKUP_INTERVALS, checkBackup, DEFAULT_BACKUP_EVERY_DAYS, restoreBackup, summarizeBackup, type BackupSummary } from '../lib/backup';
import { BackupCheckSheet, BackupSheet, openBackupFile } from './Backup';
import { AboutSheet, PrivacySheet, versionLabel } from './About';
import { WhatsNewSheet } from './WhatsNew';
import { AccentChooser } from './AccentPicker';
import { SUPPORT_URL } from '../lib/appearance';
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

/** The parts of Settings, in the order of its list, each with its line icon and its page. */
const PAGES: { title: string; glyph: GlyphName; body: () => JSX.Element }[] = [
  { title: 'Backup & Restore', glyph: 'upload', body: () => <BackupPage /> },
  { title: 'Security', glyph: 'lock', body: () => <SecurityPage /> },
  { title: 'Appearance', glyph: 'sun', body: () => <AppearancePage /> },
  { title: 'Bills & Subscriptions', glyph: 'repeat', body: () => <BillsPage /> },
  { title: 'Categories & Rules', glyph: 'tag', body: () => <CategoriesPage /> },
  { title: 'Imports', glyph: 'fileIn', body: () => <ImportsPage /> },
  { title: 'Stocks & AI', glyph: 'spark', body: () => <StocksAiPage /> },
  { title: 'About', glyph: 'info', body: () => <AboutPage /> },
];

/**
 * Settings, opened from the profile button: a short list, a line icon and a name for each part (no boxes or
 * lines), each opening its own page, and erasing everything in red at the end.
 */
export function SettingsSheet(props: { onClose: () => void }) {
  const nav = useNav();
  const [erase, setErase] = useState(false);
  return (
    <Sheet look="plain" title="Settings" onClose={props.onClose}>
      <nav class="settings-list" aria-label="Settings">
        {PAGES.map((page) => (
          <button
            type="button"
            class="settings-link"
            onClick={() =>
              nav.present((close) => (
                <Sheet look="plain" title={page.title} onClose={close} closeLabel="Done">
                  {page.body()}
                </Sheet>
              ))
            }
          >
            <Glyph name={page.glyph} />
            <span>{page.title}</span>
          </button>
        ))}
        <button type="button" class="settings-link danger" onClick={() => setErase(true)}>
          <Glyph name="alert" />
          <span>Erase All Data</span>
        </button>
      </nav>
      <p class="section-footer center">Finance Tracker · private &amp; on-device</p>
      {erase && (
        <ActionSheet
          title="Erase all data?"
          message="All accounts, transactions, rules and settings will be permanently deleted from this phone."
          actions={[{ label: 'Erase All Data', destructive: true, onClick: eraseEverything }]}
          onCancel={() => setErase(false)}
        />
      )}
    </Sheet>
  );
}

/** Settings → Backup & Restore: saving a copy, a reminder to, putting one back, checking one, and a CSV. */
function BackupPage() {
  const nav = useNav();
  const lastBackup = useMeta<number>('lastBackupAt');
  const backupEvery = useMeta<number>('backupEveryDays') ?? DEFAULT_BACKUP_EVERY_DAYS;
  const categories = useCategories();
  const txns = useTransactions();
  const [ask, setAsk] = useState<null | 'backup-every' | { restore: string; summary: BackupSummary }>(null);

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
        footer={
          <>
            Your data exists only on this phone. If you delete the app from your Home Screen, the data goes with it. Save a backup to iCloud Drive regularly; you can protect it with a password.
            {lastBackup ? ` Last backup: ${new Date(lastBackup).toLocaleDateString()}.` : ' No backup yet.'}
          </>
        }
      >
        <Row icon={<Glyph name="upload" />} title="Back Up Now…" onClick={() => nav.present((close) => <BackupSheet onClose={close} />)} />
        <Row
          icon={<Glyph name="bell" />}
          title="Backup Reminder"
          detail={BACKUP_INTERVALS.find((i) => i.days === backupEvery)?.label ?? `Every ${backupEvery} days`}
          onClick={() => setAsk('backup-every')}
        />
        <FilePickRow glyph="download" title="Restore from Backup…" onPick={pickRestore} />
        <FilePickRow glyph="check" title="Check a Backup File…" onPick={pickCheck} />
        <Row icon={<Glyph name="fileOut" />} title="Export Transactions as CSV…" onClick={exportCsv} />
      </Section>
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

/** Settings → Security: the passcode, and how soon it's asked for. */
function SecurityPage() {
  const nav = useNav();
  const passcode = useMeta<PasscodeRecord>('passcode');
  const autoLock = useMeta<number>('autoLockMinutes') ?? 1;
  const [ask, setAsk] = useState<null | 'autolock' | 'remove-passcode'>(null);
  const setPasscode = () =>
    nav.present((close) => (
      <Sheet look="plain" title="Passcode" onClose={close}>
        <SetPasscode
          onDone={async (record) => {
            await setMeta('passcode', record);
            nav.toast('Passcode set');
            close();
          }}
        />
      </Sheet>
    ));
  return (
    <>
      <Section footer="The passcode protects this app when someone else has your unlocked phone. There is no way to recover a forgotten passcode.">
        {passcode ? (
          <>
            <Row icon={<Glyph name="key" />} title="Change Passcode" onClick={setPasscode} />
            <Row icon={<Glyph name="clock" />} title="Lock" detail={AUTO_LOCK.find((a) => a.minutes === autoLock)?.label} onClick={() => setAsk('autolock')} />
            <Row icon={<Glyph name="lock" />} title="Turn Passcode Off" danger onClick={() => setAsk('remove-passcode')} chevron={false} />
          </>
        ) : (
          <Row icon={<Glyph name="key" />} title="Turn Passcode On" onClick={setPasscode} />
        )}
      </Section>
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
    </>
  );
}

/** Settings → Appearance: the accent (a preview and six tiles), and the name the morning summary greets. */
function AppearancePage() {
  const savedName = useMeta<string>(GREET_NAME);
  const [name, setName] = useState<string | null>(null);
  return (
    <>
      <AccentChooser />
      <Section title="You" footer="Used only to greet you in the morning summary.">
        <Field label="Your Name" icon={<Glyph name="person" />}>
          <input
            value={name ?? savedName ?? ''}
            placeholder="Optional"
            autocomplete="given-name"
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            onBlur={() => name != null && void (name.trim() ? setMeta(GREET_NAME, name.trim()) : deleteMeta(GREET_NAME))}
          />
        </Field>
      </Section>
    </>
  );
}

/** Settings → Bills & Subscriptions: guessing amounts, price alerts, how far ahead Today looks. */
function BillsPage() {
  const nav = useNav();
  const amountMode = useMeta<AmountMode>('recurringAmountMode') ?? DEFAULT_SETTINGS.amountMode;
  const priceAlert = useMeta<PriceAlertRule>('priceAlert') ?? DEFAULT_SETTINGS.priceAlert;
  const reminderDays = useMeta<number>('reminderDays') ?? DEFAULT_SETTINGS.reminderDays;
  const dismissedCount = useMeta<string[]>('dismissedRecurring')?.length ?? 0;
  const [ask, setAsk] = useState<null | 'amount-mode' | 'reminder'>(null);
  return (
    <>
      <Section>
        <Row icon={<Glyph name="trend" />} title="Predict Variable Bills" detail={AMOUNT_MODES.find((m) => m.value === amountMode)?.short} onClick={() => setAsk('amount-mode')} />
        <Row icon={<Glyph name="bell" />} title="Price Increase Alerts" detail={describeRule(priceAlert)} onClick={() => nav.present((close) => <PriceAlertSheet rule={priceAlert} onClose={close} />)} />
        <Row icon={<Glyph name="calendar" />} title="Show Upcoming" detail={`${reminderDays} day${reminderDays === 1 ? '' : 's'} ahead`} onClick={() => setAsk('reminder')} />
        {dismissedCount > 0 && (
          <Row
            icon={<Glyph name="undo" />}
            title="Restore Dismissed Suggestions"
            detail={dismissedCount}
            onClick={async () => {
              await setMeta('dismissedRecurring', []);
              nav.toast('Suggestions restored');
            }}
          />
        )}
      </Section>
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
    </>
  );
}

/** Settings → Categories & Rules. */
function CategoriesPage() {
  const nav = useNav();
  const categories = useCategories();
  const rules = useRules();
  return (
    <Section>
      <Row icon={<Glyph name="tag" />} title="Categories" detail={categories.length} onClick={() => nav.present((close) => <CategoriesSheet onClose={close} />)} />
      <Row icon={<Glyph name="wand" />} title="Rules" subtitle="Auto-rename and categorize imports" detail={rules.length} onClick={() => nav.present((close) => <RulesSheet onClose={close} />)} />
    </Section>
  );
}

/** Settings → Imports: taking the last one back, copies that came in twice, and categories it guessed. */
function ImportsPage() {
  const nav = useNav();
  const oldGuessCount = useOldGuesses()?.length ?? 0;
  const lastImport = useMeta<ImportRecord[]>(IMPORT_UNDO_KEY)?.[0];
  const [undo, setUndo] = useState(false);
  return (
    <>
      <Section>
        {lastImport && (
          <Row
            icon={<Glyph name="undo" />}
            title="Undo Last Import…"
            subtitle={`${lastImport.label}, ${new Date(lastImport.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
            onClick={() => setUndo(true)}
            wrap
          />
        )}
        <Row icon={<Glyph name="copy" />} title="Duplicate Imports" subtitle="Find transactions that came in twice" onClick={() => nav.present((close) => <DuplicatesSheet onClose={close} />)} />
        <Row
          icon={<Glyph name="broom" />}
          title="Tidy Up Old Categories"
          subtitle="Review transactions filed by a guess"
          detail={oldGuessCount || undefined}
          onClick={() => nav.present((close) => <TidyUp onClose={close} />)}
        />
      </Section>
      {undo && lastImport && (
        <ActionSheet
          title="Undo this import?"
          message={`${lastImport.label}. Its transactions are removed and anything it changed goes back to how it was, including edits you’ve made to those transactions since.`}
          actions={[
            {
              label: 'Undo Import',
              destructive: true,
              onClick: async () => {
                await undoLastImport();
                setUndo(false);
                nav.toast('Import undone');
              },
            },
          ]}
          onCancel={() => setUndo(false)}
        />
      )}
    </>
  );
}

/** Settings → Stocks & AI: price and news keys, and the on-device AI. */
function StocksAiPage() {
  return (
    <>
      <StockPricesRow />
      <StockNewsRow />
      <AiSettings />
    </>
  );
}

/** Settings → About: what's new, privacy, the version, support, and what's stored. */
function AboutPage() {
  const nav = useNav();
  const txns = useTransactions();
  const [usage, setUsage] = useState<string>();
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => e.usage != null && setUsage(`${(e.usage / 1024 / 1024).toFixed(1)} MB`)).catch(() => {});
  }, [txns.length]);
  return (
    <>
      <Section>
        <Row icon={<Glyph name="spark" />} title="What’s New" onClick={() => nav.present((close) => <WhatsNewSheet onClose={close} />)} />
        <Row icon={<Glyph name="shield" />} title="Privacy" onClick={() => nav.present((close) => <PrivacySheet onClose={close} />)} />
        <Row icon={<Glyph name="info" />} title="About Finance Tracker" detail={versionLabel()} onClick={() => nav.present((close) => <AboutSheet onClose={close} />)} />
        {/* Until there's a pay-what-you-want link (VITE_SUPPORT_URL), this is a placeholder that says so. */}
        {SUPPORT_URL ? (
          <a class="row" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
            <span class="row-icon">
              <Glyph name="heart" />
            </span>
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
            icon={<Glyph name="heart" />}
            title="Support Finance Tracker"
            subtitle="Free for everyone. Chip in what you like to keep it updated and running."
            onClick={() => nav.toast('Ways to support are coming soon. Thank you!')}
            wrap
          />
        )}
      </Section>
      <Section
        title="Storage"
        footer="Stored in this browser’s private database on your iPhone. Nothing is uploaded; the app has no server. With stock prices or news on, only ticker symbols are sent, to Twelve Data and Alpha Vantage."
      >
        <Row icon={<Glyph name="list" />} title="Transactions" detail={txns.length.toLocaleString()} chevron={false} />
        {usage && <Row icon={<Glyph name="database" />} title="Space Used" detail={usage} chevron={false} />}
      </Section>
    </>
  );
}

/** A row that opens the file picker for a backup file. */
function FilePickRow(props: { title: string; glyph: GlyphName; onPick: (file: File) => void }) {
  return (
    <label class="row">
      <span class="row-icon">
        <Glyph name={props.glyph} />
      </span>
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
      look="plain"
      title="Price Increase Alerts"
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
