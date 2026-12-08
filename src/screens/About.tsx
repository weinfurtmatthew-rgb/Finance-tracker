import { useNav } from '../nav';
import { Row, Section, Sheet } from '../components/ui';
import { Glyph } from '../components/icons';
import { IconChip } from '../components/icons';
import { ImportFlow } from '../lazy';
import { Onboarding } from './Onboarding';

/** "0.1.0 (abc1234)": the version, and the build's commit when it came from GitHub. */
export const versionLabel = () => (__BUILD_COMMIT__ ? `${__APP_VERSION__} (${__BUILD_COMMIT__})` : __APP_VERSION__);

/** The privacy policy, in plain words. Everything here is true of how the app is built; keep it that way. */
export function PrivacySheet(props: { onClose: () => void }) {
  return (
    <Sheet look="plain" title="Privacy" onClose={props.onClose} readable>
      <div class="prose">
        <p class="prose-lead">Your financial data never leaves this phone. There’s no account, no server and no tracking.</p>

        <h3>What the app stores</h3>
        <p>
          The accounts, transactions, categories, budgets and settings you add are kept in this browser’s private storage on your phone. Only this app,
          on this phone, can read them.
        </p>

        <h3>What it sends</h3>
        <p>
          Nothing about your money. The app has no server to send it to, and it’s built so it can only talk to the website it’s loaded from, and
          to two stock services, Twelve Data and Alpha Vantage (a security rule blocks every other address). It contacts that website only to:
        </p>
        <ul>
          <li>load the app itself, and its updates;</li>
          <li>download the on-device AI model, if you turn that on in Settings. The model then runs on your phone.</li>
        </ul>
        <p>
          It contacts Twelve Data only if you turn on stock prices in Settings with a key of your own: to get prices of the stocks, ETFs and funds
          you hold, to look up tickers as you type them, and for the morning summary, the companies’ announcements. It sends ticker symbols (like
          VTI) and your key, never amounts, shares or accounts. Twelve Data can see your phone’s IP address, as any website can.
        </p>
        <p>
          It contacts Alpha Vantage only if you turn on stock news in Settings with a key of your own: once a morning, for the last week’s
          headlines about the companies you hold. It sends the same: ticker symbols and your key. A headline you tap opens the article on its
          own website, like any link.
        </p>
        <p>
          The app is hosted on GitHub Pages. Like any website host, GitHub can see that your phone loaded the app (for example its IP address),
          but never anything you enter.
        </p>

        <h3>No tracking</h3>
        <p>No analytics, no ads, no cookies, and no third-party code that reports on what you do.</p>

        <h3>Bank files and backups</h3>
        <p>
          Files you import are read on the phone and aren’t kept. Backups are files you save where you choose, like iCloud Drive; protect them
          with a password to make them unreadable without it.
        </p>

        <h3>Deleting your data</h3>
        <p>
          Settings → Erase All Data deletes everything from this phone right away. Removing the app from your Home Screen does too. Backups you
          saved elsewhere stay until you delete them.
        </p>
      </div>
    </Sheet>
  );
}

/** About: the version, and the intro again. */
export function AboutSheet(props: { onClose: () => void }) {
  const nav = useNav();
  const showIntro = () =>
    nav.present((close) => (
      <div class="onboarding-layer">
        <Onboarding
          onDone={(next) => {
            close();
            if (next === 'import') nav.present((c) => <ImportFlow onClose={c} />);
          }}
        />
      </div>
    ));
  return (
    <Sheet look="plain" title="About" onClose={props.onClose}>
      <div class="about-head">
        <IconChip name="shield" hue="green" size="lg" />
        <h2>Finance Tracker</h2>
        <p class="muted">Private money tracking that stays on your phone.</p>
      </div>
      <Section>
        <Row icon={<Glyph name="info" />} title="Version" detail={versionLabel()} chevron={false} />
        <Row icon={<Glyph name="wrench" />} title="Built" detail={new Date(`${__BUILD_DATE__}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })} chevron={false} />
      </Section>
      <Section>
        <Row icon={<Glyph name="shield" />} title="Privacy" onClick={() => nav.present((close) => <PrivacySheet onClose={close} />)} />
        <Row icon={<Glyph name="play" />} title="Show the Intro Again" onClick={showIntro} />
      </Section>
    </Sheet>
  );
}
