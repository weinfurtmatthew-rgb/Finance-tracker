# Finance Tracker

A private personal finance app for iPhone, in the spirit of Rocket Money, where **everything stays on the device**.
There's no server, no account, no bank login and no analytics. The app is a Home Screen web app (PWA): it opens full-screen,
works offline, and keeps its data in the phone's local database (IndexedDB).

## Install on iPhone

1. Open the app's URL in **Safari** (`https://weinfurtmatthew-rgb.github.io/Finance-tracker/`).
2. Tap **Share** → **Add to Home Screen**.
3. Open it from the Home Screen icon from now on. Home Screen apps keep their own storage and are exempt from Safari's
   7-day cleanup of website data.

The first launch shows a short intro (what stays private, how to bring in transactions, keeping a backup), opening on a
card in your accent.
**Settings → About** has the version and build, the **Privacy** policy in plain words, and the intro again.

> Your data lives only on this phone. Deleting the Home Screen icon deletes the data too, so use
> **Settings → Backup & Restore → Back Up Now…** regularly and keep the file in iCloud Drive (Today reminds you; choose how often in Settings).

## Getting transactions in

Download a file from your bank's **website** and import it (Activity → ⬇︎ button):

| Bank | Best format | Notes |
|---|---|---|
| Citizens | OFX / QFX | Includes your balance; CSV also works with the column mapper |
| Discover | CSV (or QFX) | Purchases are positive in Discover's CSV. Detected and flipped automatically |
| Capital One | CSV | Card (Debit/Credit columns) and 360 (Transaction Type column) formats detected. ~90 days per download |
| Fidelity | CSV | Activity & Orders → download. Header row found below Fidelity's blank lines; buys/sells filed as Investments. With all your accounts in one file, each goes to its own account (see below) |
| Rocket Money | Export CSV | All your accounts in one file, each to its own account (see below). Signs flipped to the bank convention; Rocket Money's store names and categories used |
| Venmo | Statement CSV | venmo.com → Statements → Download CSV, monthly. Sets the Venmo balance |
| Cash App | Activity CSV | cash.app → Activity / Statements → Export CSV |
| Apple Cash | (no export) | Card-funded payments show in your bank's file; use People → Log a Payment for the rest |

**Files with several accounts** (Fidelity's activity download for all accounts, Rocket Money's export, or any CSV with an
Account or Account Number column, like Monarch's or Empower's) are split by account (`src/lib/sourceAccounts.ts`). The
review lists each account in the file with where it goes: an app account (matched by the last 4 digits of its number, or its
name), a new account named and typed from the file (Fidelity's "Individual - TOD" as Investment, "ROTH IRA" as Roth IRA,
"Cash Management" as Checking), or nowhere. One tap imports them all, and the next file from there goes to the same places
(remembered by account number). A file that was imported before with every account in one (as Fidelity and Rocket Money files
were before the app read their account columns) is put right by the same import: those rows move to their accounts, with
signs fixed for Rocket Money and copies of what a bank's own file brought in merged, so nothing counts twice. A positions
file opened here (what you hold, not activity) points to the investment account's Import Positions instead.

Any other bank's CSV works through the column mapper, which is remembered per file layout. Re-importing an overlapping date range
skips transactions you already have, even from a different kind of file (a CSV month, then the same month as a QFX statement):
rows are matched one to one by amount, store name and date (a few days apart for posting dates), and listed on the review
screen with an "Import these anyway" switch. A QFX file finds the account an earlier CSV went into and remembers its number.
Settings → Imports → Duplicate Imports (and a card on Today) finds and removes copies from before this, keeping your edits and the
balance your bank confirmed.

**Undo an import** from its summary screen (Undo This Import), or later from Settings → Imports → Undo Last Import (the
last 5, newest first). It removes what the import added and puts back anything it changed: a new account, a balance it
set, payment-app lines it merged, remembered file columns (`src/lib/importUndo.ts`).

## Features

### Look & feel

- Dark and premium: deep black (or soft gray in light mode) behind solid cards and sheets with a hairline edge, and
  one soft glow of your accent color in the top corner (softer in light mode). Text never sits on see-through color,
  so its contrast is what the tokens say: `tests/contrast.test.ts` checks every text and background pair in both
  modes and every accent, including where the glow is brightest, a card's lit corner, a pill, and white on the
  accent's gradient (deep enough to carry it, with no light veil over it)
- Inter, bundled so it works offline (`@fontsource-variable/inter`; its Latin letters are cached, 73 KB): its display
  cut takes over at large sizes, so big numbers are drawn fine and light (300) and titles are 650. Nothing is
  smaller than 12 pt, and form fields are 16 pt so iPhone doesn't zoom in when you tap one
- A floating tab bar (the one see-through surface): the selected tab is a pill with its name, ink on its color
  (black in light mode, white in dark), and the others are icons; the pill morphs from tab to tab. Main buttons are
  black and white too; the accent is for highlights. What scrolls under the bar fades into the background around
  it, and what scrolls up fades out under the status bar
- Moving around feels like an iPhone app: Browse's pages (Spending, Bills, Net Worth, Money Health) push in from the
  right with a round back button, and a swipe from the left edge follows your finger back (View Transitions, in
  Safari 18 and later; tabs switch at once). Each tab and page keeps where you'd scrolled, Browse remembers the page you
  left it on (tap Browse again for its start), and tapping the tab you're on scrolls back to the top
- Sheets have a grabber and close with a swipe down (one with Save only gives a little and springs back, so nothing
  typed is lost), a round ✕ to close and, on editors, an accent ✓ to save (other actions are a pill with their
  name). A sheet opened from a sheet slides in inside it with a back button, so there's one sheet at a time; a swipe
  down closes them all
- One set of rules: corners from `--r-sm` to `--r-xl` (10, 16, 24, 34) plus pills and circles, and five motion
  durations (`--dur-press` 120 ms, `--dur-fade` 200 ms, `--dur-morph` 450 ms, `--dur-move` 460 ms with a 340 ms
  exit, `--dur-slow` 600 ms) on iOS's own curve for sheets
- Amounts use a true minus sign (−, not a hyphen). Headings and short lines break into even lines (`text-wrap:
  balance`), paragraphs avoid a lone last word, and lines of parts joined by dots break only between parts (`Dotted`
  in `src/components/ui.tsx`). Text uses curly apostrophes (’); straight ones stay only where text is matched
  against bank data (merchant names in `src/lib/categorize.ts`, payee names in `src/lib/payee.ts`)
- Lists that open (`<details>`) show a chevron that turns as they open instead of the browser's triangle, and the
  amount at the top of a transaction is as wide as what's typed, so it stays centered (`BigAmount`). It and Plan's
  money fields show their commas ($1,650.00) until you tap in to change them (`useGrouped`)
- **Numbers are typed on the app's own keypad**, docked at the bottom, instead of the phone's keyboard: amounts,
  rates, days, the last 4 digits, everywhere (`NumberPad.tsx`, `src/lib/numpad.ts`). Every number field gets it from
  how it's marked (`inputmode` decimal or numeric, which it turns to `none` so the phone's keyboard stays down), the
  keys edit the field like typing does, a field for whole numbers has no point, and nothing goes past a field's
  length. A new transaction opens with it up. A hardware keyboard still types, and on a computer the keyboard is the
  way in
- Line icons for the built-in categories wherever they appear (transactions, Spending's bars, budgets, Year in
  Review), on a round chip in one quiet tone: color is kept for what a number means (money in, over budget, a
  change up or down). Categories you make (or give your own emoji) keep their emoji; the category picker lists names
- **Accent color** (Settings → Appearance: six tiles with a preview of your net worth in the one you pick): Ember (burnt orange, the default), Electric, Prism, Sage, Rose or Graphite colors the hero cards, charts' main
  line, links and highlights, and the glow behind the page; each is checked for readable contrast in light and dark
  mode. A color picked before the rename is kept (Blue is now
  Electric, Green Sage, Violet Prism, Pink Rose). Money in stays green and warnings red, whatever the accent
- Everything is free. Settings → About → **Support Finance Tracker** opens a pay-what-you-want link when the app is
  built with `VITE_SUPPORT_URL` set (nothing is unlocked or checked); until then it says support is coming soon
- Light and dark mode each have their own colors; Reduce Transparency gives solid surfaces, and Reduce Motion turns
  movement off: sheets, the pages inside them, menus, the keypad and toasts cross-fade instead (a sheet you pull
  down still follows your finger)
- Motion (subtle, Apple-like): the first time you open a screen in a visit its cards rise in one after another,
  big numbers count up, and charts draw themselves (bars grow, lines draw, the Spend Readiness dial lights segment by
  segment, the Money Health ring sweeps to its score). Numbers roll to new values when they change. The tab pill
  morphs between tabs, the screen recedes behind an open sheet, sheets slide back down when closed (a page inside a
  sheet slides back out to the right), the keypad and menus slide away rather than vanish, a card picked on
  Activity glides to the front of the stack, and cards and toggles respond to a press
- One thing moves on its own: on Today, today's bar pulses slowly (it pauses while the app is in the background, or
  while you read another day)
- Small celebrations for good moments: your first backup, reaching a savings goal, and finishing a month with every
  budget held (once each)
- Accessibility: every control has a VoiceOver name, keyboard focus shows a tinted ring, and an automated check (axe)
  scans the main screens and sheets in the browser tests, along with a check that nothing scrolls sideways
- Fast to open: Import, Plan and Settings load the first time you open them (they're still saved for offline use)

### Daily Brief

- Like a morning paper for your money. Opens by itself the first time you open the app on a morning (4 a.m. to
  noon), once a day, and any time from the **Brief** button on Today. There's no server, so it can't arrive as a
  notification; it's there when you open the app
- **At the top, in your accent:** the date (and how recent your bank files are), a greeting, and the day in one
  line: the bills before your next paycheck, how spending is pacing, and what that means ("One bill before
  Friday's paycheck, and spending's under pace. You're ahead of it.")
- **Daily brief:** a few plain sentences: Today's (the month's pace, a category running hot or cool, the bills before
  payday) and the week's (net worth up or down and the account that moved it most, what came in, and what you spent
  next to a usual week)
- **Where you stand:** net worth and its change this week, cash (checking & savings), what's on your cards, and
  Money Health, as tiles. Each opens where it comes from
- **Top priorities:** the top of Today's To do list and what's worth a look, side by side; each opens what it's about
- **The next 7 days:** day by day, the bills due and the paychecks coming in (and any not seen yet, first), and
  whether checking covers what's due before payday
- **The last 7 days:** net worth up or down, the accounts that moved most, money that came in, what you spent next to
  a usual week (the 8 weeks before), and the biggest purchases
- **Mondays, last week:** what you spent Monday to Sunday next to a usual week, where it went by category as a burst
  of circles (each one's area is its share; the list under it has the numbers), and the places most of it went
- **Worth a look:** charges from the last 7 days that stand out, the likeliest mistakes first: the same charge twice
  a day apart, a fee (late, overdraft, foreign transaction…), a charge at least twice what that place usually costs,
  and a first visit of $100 or more. Bill alerts (a price went up, a charge after cancelling, a trial ending) are
  here too. One you've opened doesn't come back on later mornings
- **This month:** spending so far against an even pace for your budgets (or a usual month), and any budget that's
  over, close to it, or headed over
- **Your stocks:** what your investments are worth and their change this week, the last day's close, holdings that
  moved 2% or more this week, and where the S&P 500 stands against its high of the last year
- **Milestones:** each savings goal (and a quarter mark passed this week), net worth at a new high, $100 or more less
  owed on cards and loans than a month ago, and a credit score that moved
- **Stock news:** the last week's headlines about your 6 biggest stock holdings (not funds), from
  [Alpha Vantage](https://www.alphavantage.co) with a free key of your own (Settings → Stocks & AI → Stock News; 25 requests a day,
  so 1 a company each morning), and the companies' own announcements (press releases) from Twelve Data with the price
  key. Each company is asked about once a day and what comes back is kept in the browser for the day
  (`src/newsSync.ts`). Only ticker symbols are sent; the key stays on the phone. Everything is shown as plain text
  (an announcement's HTML is never put on the page, and no pictures load), and a headline opens its article
- Everything comes from your imported bank files, so it says when the newest transaction is more than 3 days old,
  with a button to import. It greets you by name if you add one (Settings → Appearance → Your Name)
- The logic is in `src/lib/morning.ts` (unit-tested); Today's To do list and the summary's share one hook
  (`src/todoModel.tsx`)

### Today

- **At the top, in your accent:** big, beside your **Spend Readiness** dial, three figures that take turns every
  few seconds: what's left to spend this month, your net worth (and its change since the end of last month, as Net
  Worth shows it) and your investments (and their change this month, once you have holdings). Swipe between them
  or tap a dot; they hold still while you touch them, for a while after, with keyboard focus, and with Reduce
  Motion. Each opens its page. Under them, each day of the month as a bar (today's with what you've spent today;
  touch or drag along them to read another day)
- **Pull the top down** (or tap the grabber at its bottom) for the **spending lines**: this month's everyday spending
  as it adds up, day by day, against last month's and your budget (or your usual month, without budgets). Touch the
  chart to read a day; push the top back up to hide them
- Then four round buttons for what you do most: **Add** a transaction, **Import** a file, **Ask** a question and the
  **Brief**
- **Your day:** a few plain sentences: how the month is pacing, which category is running hot (or cool), and the
  bills landing before your next paycheck
- **Spend Readiness (0–10):** how comfortable today is for spending. Pace this month (40%), bills before payday
  vs. checking (25%), your cash cushion (20%) and the last 7 days vs. a typical week (15%). 9–10 Go For It,
  7–8 On Track, 4–6 Pace Yourself, 0–3 Hold Off. Tap it to see each part
- **Left to spend** against your budgets, or your usual month when you have none. Everyday spending leaves out rent,
  bills and subscriptions; a line under the bars says what bills add
- The summary offers the category running hottest and coolest against your usual, a tap away
- **Coming up:** bills before payday (or this week). What's on hand is on **Net Worth**, and recent transactions are in
  **Activity**
- **To do:** one list for everything that wants a minute (back up, categorize, review bills, set budgets, paybacks,
  shares about to turn long-term, AI picks…), most important first, three at a time. The month-by-month dashboard and charts are in **Browse → Spending**

### What "spent" means

One rule everywhere (`src/lib/spend.ts`), so Today, Spending, Activity, the plan and Money Health agree:

- **Spent** = purchases in expense categories, minus refunds. Transfers, card payments, money you're owed back and
  income never count. Split transactions count once per part
- Spent = **Everyday** + **Bills**. Bills are rent, utilities, insurance, subscriptions, car payments and taxes (by
  category, right away, before you confirm anything), plus charges for any bill you track. Everyday is the rest:
  it's what Today paces and what budgets are suggested for

### Money Health

- A 0–100 score for the bigger picture (85+ Great · 65–84 Good · 45–64 Fair · under 45 Needs work), drawn as a ring
  of seven parts: spend less than you earn (25%), cash cushion (20%), bills on time (15%), long-term savings (15%),
  debt load (15%), planning (10%) and credit (10% on top, once you've added a credit score or card limits, so it
  doesn't change anyone's score who hasn't)
- Each part shows where you are and the next step; the weakest one is shown on Today. Open it from Browse
- Spend less than you earn counts what goes into your 401(k), with the match, as money earned and saved (it leaves
  your paycheck before the bank sees it)
- A part the app has nothing to go on for (no income found, no investment or card accounts added) says **Not enough
  info** and is left out; the others count for more. With under half the picture there's no overall score yet

### Credit score

Open **Browse → Credit Score**. The app never checks your credit: you add your score from wherever you see it (your
bank or card app, Credit Karma, Experian), and it stays on this phone (`src/lib/credit.ts`).

- Your score over time on a chart, with its range (FICO's: 800+ Exceptional, 740–799 Very good, 670–739 Good,
  580–669 Fair, under 580 Poor) and the change since the last one. A month after your last score, Today asks for a
  new one ("Later" waits two weeks)
- A **score goal** (e.g. 750 by June): progress from where you were when you set it, and when you'd reach it at your
  pace over the last 6 months
- **Card use:** add each card's credit limit to see how much of your limits you're using, per card and overall
  (under 30% helps your score, under 10% helps most). It's also on each card's page and under Credit cards in Net Worth
- **Pay before the statement:** add a card's statement day, and in the five days before it closes Today says how much
  to pay so the card reports under 10% of its limit ("Later" skips that statement)
- Elsewhere: a **Credit** part in Money Health (your score and card use), typical loan and card rates for your range
  in Can I afford it? and Debt payoff (for accounts without a rate of their own), a credit note in the rent
  calculator's landlord check, and a Credit score card in Year in Review

### Stocks, ETFs & funds

Add what's in an investment account, IRA or 401(k) on its page in Net Worth (**Add a Stock, ETF or Fund**), and its
value follows their prices (`src/lib/holdings.ts`).

- **Prices with your own free key:** Settings → Stocks & AI → Stock Prices takes a free [Twelve Data](https://twelvedata.com) key
  (US stocks, ETFs and mutual funds; 800 requests a day, 8 a minute). Prices are downloaded straight from Twelve Data
  on the phone, by ticker symbol only: amounts, shares and accounts never leave it, and the key isn't in backups.
  A holding's first prices take 3 requests and each update after that 1, at most every 4 hours while the market is
  open (`src/priceSync.ts`)
- **How much and when is enough:** a purchase is the amount you put in and the day; the shares come from that day's
  close, and the sheet shows what that comes to before you save ("About 10.0197 shares at $499.02, the close on
  Jan 5. After its 2-for-1 split on Jun 15, that's 20.0393 shares today"). Or enter the shares if you know them
- **Splits and dividends**, which the free plan doesn't list, are worked out from the prices: each day's close comes
  three ways (as traded, adjusted for splits, and for splits and dividends), and a split or dividend is a step between
  them on its day (`src/lib/prices.ts`). Dividends buy more shares at that day's close (reinvested), or go to the
  account's cash
- Each holding shows its value, what it cost and your gain, its high and low of the last year and its 200-day
  average, its dividends and its trades (and in a brokerage account, its shares by term). **Sales** use the oldest
  shares first, and can keep the money in the account as cash (or it leaves); a purchase can be paid from that cash.
  Enter the account's cash as your brokerage shows it, and trades and dividends move it on from there
- **Without a key** (or for a fund Twelve Data's free plan doesn't have), enter the shares and type in the price now
  and then; a holding without shares or prices is valued at what you put in
- **Import positions** (`src/lib/positions.ts`): a positions file from Fidelity (Portfolio_Positions), Schwab
  (Positions) or Vanguard (OfxDownload), or one like them, into an investment account. New holdings start at their
  value that day and keep the file's cost basis for their gain; the cash (core or money market position) is set
  from it. Importing again later buys or sells the differences, and can sell what's no longer in the file. A file
  with several accounts picks this one by its last 4 digits; options and bonds by CUSIP are left out. An imported
  purchase shows its cost basis when you edit it
- **Purchases from your bank files** (`src/lib/bankTrades.ts`): a line in an investment account's activity file that
  bought or sold a stock, ETF or fund ("YOU BOUGHT PROSPECTUS UNDER SEPARATE COVER FIDELITY 500 INDEX FUND (FXAIX)
  (Cash)", a periodic investment) goes into its holdings: on its day, for what it cost, with the shares when the
  file's Quantity column says, as money put into the account (a sale's money stays in it as cash). The stock comes
  from the file's Symbol column, the ticker in parentheses, a ticker the account holds named in the line, or one you
  pick once for lines like it. Reinvested dividends, money market funds (the cash), options and bonds aren't trades
  here. Lines up to a positions file's day are counted in it already, and a purchase you typed in yourself counts as
  its line's. On one day, purchases go in before sales: a file doesn't say which came first (Fidelity lists the newest
  first), and since a sale takes the oldest shares that's right either way, so a stock bought and sold the same day
  isn't left held. A sale of shares bought before your files start (and not in a positions file) has nothing to sell
  from: it's listed under From your bank files and on its own page with **Add When You Bought Them**, a purchase of
  the shares it sold (when, and what they cost), after which the sale goes in with its gain; the import's Done screen
  says so too. A sale of everything the brokerage counted sells everything here too: what the brokerage's count and the
  app's differ by (a dividend reinvested at its price rather than that day's close, rounded quantities) is a speck,
  under a share and under 0.5% of the holding or worth under $1, not a holding left over. Once an account has holdings,
  each import adds its new ones (the Done screen says so); purchases
  imported before, or into an account without holdings yet, wait under **From your bank files** on its page, and a
  line's page shows how it stands. Undoing the import, deleting the line or the trade takes it out (a deleted trade's
  line isn't offered again). These lines are named for what they did: "Bought FXAIX", "Sold VTI", "Dividend from VTI"
- From its first trade, an account with holdings is worth its holdings and cash in Net Worth and its history; values
  you typed in before that still count for the days before
- **Browse → Investments** (`src/lib/portfolio.ts`), a page of its own: everything in your investment accounts together, with how it did
  today, this week, this month, in 6 months, this year, in a year or since you started. The gain leaves out money you
  added or took out, and the percent is time-weighted (each day's change on what was there the day before), so a
  deposit never looks like a return
  - **Worth a look** (`src/lib/insights.ts`): facts, not advice, the most pressing first. Shares whose gain turns
    long-term within 30 days; a holding in a brokerage account well below what it cost (and whether a purchase of it
    in another account in the last 30 days, an IRA's too, would make selling it a wash sale); one company over 20% of
    your investments, your three biggest over 50% or one industry's companies over 40% (funds don't count: they hold
    many); a lot of cash, without a target mix that plans for it; and a company 25% or more below its high of the
    last year. One that's dated and close (a gain turning long-term within 2 weeks, a loss in December) goes on
    Today's To do list, with Later
  - **The market** (`src/lib/market.ts`): how far the S&P 500 is from its high of the last year (near it, a pullback,
    a correction or a bear market) and from its average of the last 200 trading days: where it's been, not where
    it's going
  - **Vs the S&P 500:** the same money, put in and taken out on the same days, in SPY with its dividends reinvested
    (its prices are downloaded alongside yours: 3 more requests, then 1 per update), on one chart with yours
  - Each holding across accounts with its own return over the period, the best and worst, what you've put in, your
    gain, and from a year on your yearly return (money-weighted, like a savings rate)
  - **Mix** (`src/lib/mix.ts`): US stocks, international stocks, bonds, real estate and cash. The free plan doesn't say
    what a fund holds or a company's sector, so about 100 popular funds and 150 companies are known, companies are
    US stocks (international for depositary receipts), and you can set any holding on its page. A **target mix**
    shows how far each kind is and what would put it back
  - **Dividends** (`src/lib/dividends.ts`): the last 12 months (and how much was reinvested), the next 12 at the same
    rate on what you hold now, your yield, when the next ones are likely due, and month by month
  - **Taxes** (`src/lib/taxes.ts`), for brokerage accounts (IRAs and 401(k)s aren't taxed on sales): what was sold this
    year and last, short- and long-term (held more than a year), dividends this year, what selling everything today
    would realize, what turns long-term in the next 60 days, and holdings below what they cost. Shares an import
    started with were bought on or before its day, so their term isn't known until a year after it
- An **Investments** card in Year in Review: the gain beyond money put in, the return, dividends, and the S&P 500's

### Activity

- The top is in your accent: the month's spending, large (cents a little lighter), with arrows to step through
  months, how it compares with the month before (at this point in it, for the current month), and what came in and
  how many transactions. Its totals follow the list's filters and search
- Your cards are stacked under it, credit first: tap the front one to show only its transactions (again for every
  account), or the edge of one behind to bring it forward. The rest of the page rides up over them
- **Like a wallet:** at the top of the page, pull the panel with the transactions down and the cards fan out from the
  stack, following your finger, each showing its name and balance and the front one in full (the grabber on the panel
  does it too, for a keyboard or VoiceOver). Tap one to show only its transactions and they fold back with it in
  front; push the panel back up to fold them away. They fit the screen: on a smaller phone, or with more cards, they
  overlap more so the panel stays in sight above the tab bar, and when even that isn't enough the page scrolls to the
  rest (and you push the panel up from there). Viewing one card, swipe it left or right (or use the arrow keys) for
  the next card or the one before; it stops at the first and last with a little bounce
- Scrolling down the list, the colored top stays where it is and dims as the panel slides up over it; once it's
  covered, a slim bar of it (Activity and the month) stays at the top, and tapping it goes back up (so does reaching
  the colored top by keyboard)
- Four round buttons: **Add**, **Import**, **Filter** (All · Spending · Income · Needs review) and **Review** (with
  how many need a look)
- Account, category and tag filters and search under them (Needs review: no category yet, or an AI guess)
- Transactions in one list per day, with each day's total (transfers between your accounts left out), and each month
  under its own name. A transaction is two lines: the store and amount, then its category and the account it was in;
  a long store name gives way only to its amount, and the full name is a tap away
- A transaction opens on who and what: its category's icon, the store, the category and the day, above the amount.
  Each of its settings has an icon at the start of its row, as in Settings

### Detail pages

- **Category:** average a month, a 6-month or yearly chart with your budget line, a highlight ("your priciest dining
  month since May"), budget progress with a pace marker (or set one), top places this month, recent transactions,
  and **Pin** to put it in Browse with this month's total
- **Store:** this year's total and visits, average visit, a monthly chart, and every visit (from a category's top
  places or Search → Places)
- **Account:** balance (or amount owed) with a chart over 6 months, a year or all time, when it was last checked
  against the bank, and recent activity; **Edit** opens the account settings. A card's page starts with the card
  itself, and its color is picked right there

### Getting around

- Three tabs: **Today**, **Activity** and **Browse**, plus a round **Search** button
- **Browse** has every feature once, grouped: **Money** (Spending, Budgets, Bills & Subscriptions, Net Worth, Money
  Health), **Plan & Look Back** (Plan, Year in Review) and **People & Trips** (People, with money owed to you, and
  Trips & Tags). Show it as a list or as tiles (the button at the top; remembered). **Edit** pins your favorites to
  a row of tiles at the top, each with its number, that scrolls sideways (Net Worth, Spending and Money Health to
  start), with this year so far on a wide card under it
- Every page opened from Browse is built the same way, as Activity and Net Worth are (`src/components/Page.tsx`): its
  key figure big and light, set to the left (cents faded), a pill saying how it compares, round buttons for what you
  do there (Budgets, Transactions and Bills on Spending; Add and Free trial on Bills & Subscriptions; Play and Save
  image in Year in Review…), and the numbers that support it as tiles, the name at the top and the number at the
  bottom (two a row, three when there are three). Investments, Credit Score and Plan are pages like these (not
  sheets). Money Health's ring is its figure (centered), and detail pages (a
  category, a store, a holding, Target Mix) and Plan's calculators open on theirs the same
  way, with charts in a card of their own. A page's story in sentences (Spending's month so far) sits on the page
  itself, not in a box
- Each feature has one home: what you look at is in Browse, setup (categories, rules, duplicates, backup) is in
  Settings, and importing is in Activity (and Today's Import button)
- **Search** puts its box at the bottom, by your thumb. Before you type it shows your recent searches, the places you go
  most and example questions; as you type, a **top hit** (the category or store you most likely mean), then categories,
  places, #tags and transactions (by store, note, amount or category). Type a question ("how much did I spend on
  dining last month?") and press return to get the answer right there
- **Settings** opens from the profile button, top right on every tab: a short list, a line icon and a name for each
  part (Backup & Restore, Security, Appearance, Bills & Subscriptions, Categories & Rules, Imports, Stocks & AI,
  About), each opening its own page, with Erase All Data apart at the end, in red. Every page under it looks the
  same (`Sheet look="plain"`): rows with no boxes or lines between them, each leading with a line icon, fields as soft
  pills, and anything destructive in red

### Venmo, Cash App & Apple Cash

- Each app is a **Payment app** account with its own balance (counted as cash in net worth and the calculators).
  Import a Venmo statement or Cash App export once a month; the file is recognized automatically.
- **Nothing counts twice:** a payment paid from your bank or debit card appears in both your bank's file and the app's.
  They become one transaction: the bank's line, with the person, note and category from the app. Import in either
  order; a payment waits in the app account until its bank line arrives, then merges. Re-importing skips what you have.
- **Transfers** between the app and your bank (cash out, add money, instant transfer) are filed under Transfer on both sides.
- **Paybacks:** money from a friend that matches what they owe you asks "Alex paid you back $24?". One tap settles
  it, and the payment isn't counted as income.
- Payments are categorized from the note, emoji included (🍕 Dining, 🏠 Rent, 🍻 Bars…), plus your history with that
  person and the on-device AI. Money from friends is never guessed as income. Ones with no clue go to
  **What was this?** (Today's To do list).
- **People** (Settings): what you've sent to and received from each person, and what they owe you. Ask "how much have
  I sent Alex?" or "who owes me?". **Log a Payment** there covers Apple Cash, which has no export.

### Splits, owed money, categories & tags

- **Split a transaction** into parts that add up to the total, each with its own category (a Target run: $80
  Groceries + $40 Household). Budgets, charts, Ask and the calculators count each part in its category.
- **Paid for someone else:** mark a whole transaction, or one part of a split, as owed by a person. It's not your
  spending; it shows on **Owed to You** (Today's To do list, and Browse → People) until you mark it paid back, picking the Venmo or
  deposit that repaid you (that repayment isn't counted as income) or "paid in cash".
- **More built-in categories:** Coffee, Alcohol & Bars, Clothing, Electronics, Home & Garden, Pets, Kids, Car Payment,
  Car Maintenance, Fitness, Taxes, Charity (plus Owed to Me), with import keywords for common stores.
- **Your own categories:** create one right from any category picker, pick an emoji and color, reorder, hide ones you
  don't use, or merge two (moves transactions, split parts, rules, bills and budgets).
- **Tags** for trips and events: add them on any transaction, or **Tag a Trip** by date range. Each tag shows what it
  cost by category; filter Activity by tag, or ask "how much did the Italy trip cost?".

### Balance check & tidy-up

- After a CSV import, type what your bank shows; OFX/QFX files are checked automatically. Differences are explained
  (possible duplicates, a missing date range, pending charges, a never-set starting balance) with a fix for each.
  Accounts show when they last matched.
- **Tidy Up Old Categories** (Settings → Imports): a one-time review of older guessed categories, with confident AI
  picks filled in.

### Year in review

A Spotify Wrapped–style recap of your money, as tap-through story cards and as a scrolling page with charts. It's
pinned in Browse ("2026 so far") and in Plan, for this year, the last 12 months or any past year, and it opens by
itself once in December (and in early January for the year just ended). Cards appear only when your data supports
them: totals and savings rate, top categories and places, your #1 spot, biggest purchase and priciest/lightest
months, no-spend days and streaks, your busiest weekday, subscriptions (new, cancelled and what that saved), net
worth, goals reached, debt paid down and fees, vs the year before, trips (tags), months within budget, paychecks and
any raise, and a playful spending style. **Save as Image** draws a summary on your phone for you to share.

### Plan: financial calculators

Open **Browse → Plan**. Every calculator starts from your own numbers (cash, 3-month average
spending and income, investments, card and loan balances, savings APY) and says where each came from; change any of
them to try a what-if. Results are estimates, not advice.

- **Emergency fund:** how many months your cash covers, progress toward a 3–6 month target, and when you'll get there
- **Can I afford it?:** pay in full or finance; cash and cushion afterwards, the monthly payment and interest, a
  comfortable / tight / stretch verdict with reasons, and what the money could grow to if invested instead
- **Rent calculator:** what cheap, acceptable and expensive rent looks like for you, from take-home pay (25% / 30%
  rules) checked against your real other costs and a savings goal (the lower limit wins, and it says which). Split with
  roommates evenly (utilities optionally too), include or leave out utilities and extras, and see ranges for your
  share or the whole place on a colored band. Type a listing's rent for a verdict and a bar of where your take-home
  goes. Enter your gross salary for the landlord check (40× rent). Ask "what rent can I afford?" or "can I afford
  $1,400 rent?"
- **Mortgage calculator** (`src/lib/mortgage.ts`): a home's monthly cost (principal and interest for 30, 20 or 15
  years, property tax, insurance, PMI under 20% down until the loan is 78% of the price, and HOA), the interest over the
  loan and when it's paid off, against your take-home pay (28% comfortable, over 36% a stretch) and your housing now.
  Before you enter a price, the price that fits 28% of take-home pay. Cash to buy (down payment and closing costs) and
  what's left, and how paying extra each month shortens the loan
- **Debt payoff:** avalanche (highest APR first) vs snowball (smallest balance first) with extra payments, payoff
  dates, total interest and a chart. Set each card's APR and minimum on the account; otherwise typical values are used
- **True cost of a habit:** pick a subscription or a place you go often; what it costs over 1–30 years vs investing it
- **Savings growth:** your savings at your APY (typed on the account, or estimated from the interest you received)
- **Investment growth:** a start plus monthly contributions at 7% a year, also shown in today's dollars (3% inflation),
  with the Rule of 72
- **Retirement savings:** your IRAs and 401(k)s plus what goes in each year (your IRA contributions, and your 401(k)
  with the match), grown at 7% until the age you retire (from your birth year), also in today's dollars, with the
  monthly income that could pay at the 4% rule
- **Financial independence:** your FI number (yearly spending ÷ 4%) and years to reach it at your savings rate
  (counting what goes into your 401(k), with the match)
- **Will my money last?:** a Monte Carlo test of a retirement budget in 1,000 random markets

### On-device AI (Phase 5, optional)

Turned on in **Settings → Stocks & AI → On-device AI**: a one-time 24 MB download from this app's own site, then it works offline.
It uses a small embedding model (all-MiniLM-L6-v2) running in the browser with
[Transformers.js](https://github.com/huggingface/transformers.js).

- **Ask about your money:** questions are understood by rules first; when they can't, the model matches the question to
  example questions. The app then **calculates the answer from your data**. AI never produces the numbers, and every
  answer shows how it was understood.
- **Smarter categorizing:** the closest payees you've categorized (plus short phrases for each category) vote on
  a category. It respects the direction of money (money in is never spending, money out is never income), trusts your
  own choices most, and only calls a pick "Likely" when one category clearly wins.
  - **At import**, confident picks for transactions that would otherwise be uncategorized, the income fallback or a
    bank's catch-all "Other" are applied automatically, marked ✨, and listed under **Review AI Picks**. Unreviewed picks
    never teach the AI, so a mistake can't reinforce itself.
  - **Learns silently:** fixing a category also offers to fix the same payee's other guessed transactions, and future
    imports from that payee (including refunds) use your choice, with no rule needed.
- **Monthly recap** on Spending, computed exactly from your data.
- **"What is this?"** on a transaction: decodes bank codes (TST*, SQ*, AMZN Mktp…) and suggests a name and category.

A 490 MB language model (Qwen2.5-0.5B) was tried and removed: it was unreliable at understanding questions, invented
numbers in recaps, and needed more memory than Safari allows on iPhone.

Every feature works with AI off. The model isn't in git: CI downloads it (`scripts/fetch-models.mjs`) into the
published site and runs `tests/ai-smoke.test.ts` against it.

### Net worth & goals (Phase 4)

- **Net Worth tab** (formerly Accounts): net worth with change since last month (per account), and a chart over
  6 months / 1 year / all time, as net worth or **assets vs debts**, with a crosshair readout and table view
- **Cards:** your credit cards and your checking accounts' debit cards, drawn as cards in a row you swipe: the name,
  what's on it (owed, or the balance), the last 4 digits and the network, with how much of your card limits you're
  using under them. Credit cards are in your accent and debit cards black; change a card's color on its page (your
  accent, black, titanium or any of the six colors). Only the last 4 digits are ever kept: from your bank's file
  when it has them, or typed in the account's settings, with the network (Visa, Mastercard, American Express,
  Discover; a Discover or American Express card knows its own). `src/lib/cards.ts`, `src/components/PaymentCard.tsx`
- History is rebuilt from your transactions for cash accounts, cards and loans; **investments and vehicles** keep a
  history of the values you enter (Update Values), with a reminder when a value is over 30 days old
- **Vehicle** account type (resale value), alongside auto loans as regular loan accounts
- **CDs** (certificates of deposit), under Investments: enter the deposit, the day it opened, the term and the APY,
  and the value grows on its own (no values to update; `src/lib/cd.ts`). Today mentions it two weeks before it
  matures; once it has, you say whether it **renewed** (pick the new term and rate; the new term starts at what it was
  worth) or you **moved the money** (it closes, staying in net worth history until that day). For a CD that pays its
  interest into another account, switch on "Interest goes to another account" and it stays at the deposit. CDs count
  as investments in Plan and Money Health, not as cash. QFX/OFX files and Rocket Money exports bring CDs in as CDs
- **Roth and Traditional IRAs**, under Retirement (`src/lib/ira.ts`): enter the value shown on your brokerage's site;
  contributions dated after that day add to it until you next update it. Each contribution counts toward a tax year,
  against the IRS limit for all your IRAs together ($7,000 for 2025, $7,500 for 2026, more at 50 and older once you
  add your birth year), and can count for last year until April 15. Net Worth shows the year's total under Retirement,
  and each IRA's page has a meter per open tax year
  - **Spotted in bank files:** money leaving checking or savings for a brokerage (Fidelity, Vanguard, Schwab…), the bank
    an IRA is at, or a line that says Roth or IRA shows up in Today. **IRA Contribution** adds it to the IRA (matching
    one you typed by hand for the same amount that week) and categorizes the bank line as Investments, so it's never
    spending; **Not One** never asks about it again. Or add contributions by hand on the IRA's page
  - From March 1 to April 15, Today reminds you of any room left for last year
  - Rocket Money exports bring Roth and Traditional or rollover IRAs in as IRAs
- **401(k)s, 403(b)s and Roth 401(k)s**, under Retirement (`src/lib/k401.ts`): enter the value shown on your 401(k) site
  and update it now and then, like an investment. What goes in leaves your paycheck before the bank sees it, so instead
  of tracking it, you enter once your pay (before taxes; shared with the rent calculator), the share you put in, and
  your employer's match (e.g. 50% of yours, up to 6% of pay). From those:
  - The account's page shows what you and your employer put in a year, and whether you get the **full match**; if not,
    Today says how much more to put in and what it's worth ("Later" hides it for 90 days)
  - The year at your rate against the IRS limit ($23,500 for 2025, $24,500 for 2026, plus the catch-up at 50 and older,
    and the bigger one at 60 to 63)
  - Your 401(k) and the match count as saved in Money Health and the Financial independence calculator
  - Rocket Money exports bring 401(k)s, 403(b)s and the TSP in as 401(k)s
- **Savings goals** linked to an account: progress bar, projected finish date at your recent 3-month pace, and, with a
  target date, how much to save **per month and per paycheck** (using the paycheck from Bills & Subscriptions)

### Budgets & spending (Phase 3)

- **Spending dashboard** (Browse → Spending) with a month switcher: "left to spend" hero number, Spent / Bills paid / Net worth tiles
- **Monthly category budgets**, pre-filled from your last 3 months of everyday spending (rounded up), fresh start each month
- Bills & subscriptions tracked under Recurring are **bills**: shown separately, never counted against budgets
- Budget bars with an even-pace marker; warnings at **80% used** and when you're **on pace to overspend**
- Charts: **spending by month** (12 months, tap to switch month), **income vs spending** (6 months, with amount saved),
  **where it went** (ranked categories), and **category history** with the budget line. Each chart has a table view.
- Chart colors validated for color-blind safety and contrast in light & dark mode

### Subscriptions & bills (Phase 2)

- **Bills & Subscriptions** (Browse) with Upcoming, Calendar and All views
- **Detection:** the app suggests repeating charges (weekly, every 2 weeks, twice a month, monthly, quarterly, yearly) and you confirm each one.
  Apple's `APPLE.COM/BILL` charges are split by amount into separate subscriptions. Charges that have stopped aren't suggested.
- **Apple subscriptions:** Apple bills every App Store subscription as "Apple", so they're suggested by price ("Apple ($10.99)").
  Name one ("Apple Music") and its charges show that name in Activity, Today and Search (`Recurring.showName`; the payee stays
  Apple). The review points to iPhone Settings → your name → Subscriptions, which lists each one with its price.
- **Paydays that take turns:** a paycheck that lands on a Tuesday, then a Thursday two weeks later (gaps of 16 and 12 days) is
  found as every 2 weeks, and its next dates follow the turns (`alternatingGaps`, `Schedule.alternate`), for the calendar,
  bills before payday and per-paycheck goals. Weekly works the same way (9 and 5 days).
- **Matching:** an item's words must appear whole in a transaction's name or description ("max" matches HBO Max, not
  Maxwell's), and a charge counts for one item only: the closest amount, then the most specific words (`assignCharges`).
  A new subscription, trial or loan only counts charges close to its amount (bills that vary, like electric, take any), and
  the editor lists what will match as you type.
- Tracks subscriptions, bills & utilities, rent & loans, credit card payments, paychecks and **free trials**
- **Totals:** monthly cost, yearly cost, due this month, and **left after bills** (checking balance minus bills due before your next payday)
- **Paid status:** marked automatically when a matching charge is imported, or tap **Mark paid**
- **Price increase alerts** for charges whose price used to be steady (rule set in Settings: %, $, any, or off)
- **Predicting variable bills:** average of last 3 / same as last / manual, set in Settings with a per-bill override
- **Cancelling:** links to cancel pages for well-known services, "money saved since cancelling", and a warning if it charges again
- **Upcoming** bills on Today (3 days ahead by default, configurable)

### Basics (Phase 1)

- Accounts (checking, savings, credit cards, investments, loans) with balances and net worth
- CSV / OFX / QFX / QBO import with bank auto-detection, preview and duplicate detection. Pick several files at once: each
  goes to its own account, and **Next File** moves on after each one. An account you imported from at least 3 lines of
  and haven't for over 10 days (but under 90, after which it's likely set aside) gets a To do on Today that opens the
  import for it (`src/lib/importDue.ts`; Later hides it for 5 days)
- **Apple Pay log** (`WALLET_LOG_HEADER` in `src/lib/csv.ts`): an iPhone Shortcut (Automation → Wallet, "Transaction" before
  iOS 26) adds a line `date,"merchant",amount,"card"` to a file after each payment, steps in Import's help. The file is
  read with or without a header row (the Shortcut makes it without one); amounts are purchases as positive numbers;
  each card is an account (routed and remembered like a Rocket Money or Fidelity file); lines Wallet passed no amount (or
  zero) for are left out and counted. Importing the whole file again adds nothing twice. A bank file later skips what
  matches by amount, store and day (a purchase with a tip has another amount and can show twice)
- Auto-categorization: your rules → merchant keywords → the bank's category
- **Suggested rules** (`src/lib/ruleSuggestions.ts`): after you've put a store in one category yourself 3 times, with other
  lines that a rule would move (a spelling the exact-payee memory misses, or lines from before you chose), Today offers a
  rule, drafted for you, and Settings → Categories & Rules lists them under Suggested. Never when you've put the same
  store somewhere else yourself, and a rule made this way leaves transfers, card payments, splits and what's owed to you
  alone
- "Always categorize this merchant as…?" rules created from your corrections
- Search and filter activity by account, category and month
- Manual transactions
- 6-digit passcode lock with auto-lock
- Backup / restore (JSON) and CSV export. A backup can be **protected with a password** (AES-256-GCM, with the key made
  from the password by PBKDF2-SHA256, 600,000 rounds, all on the phone; the password is never stored). Every backup
  is read back and compared with the app's data before it's offered to save, and **Check a Backup File…** confirms
  an older backup still opens without changing anything
- Light & dark mode
- **Updates never interrupt you.** A new version downloads in the background and waits, then is put in place at a quiet
  moment: right as the app opens, or when you leave it with nothing open on screen (you come back to the same screen).
  A half-filled form is never reloaded away (`src/updates.ts`)
- **What's New** shows once after an update, listing what changed since the last notes you saw; it's always in Settings →
  About. Notes live in `src/releaseNotes.ts`: add an entry with each change people would notice

## Development

```sh
npm install
npm run dev        # http://localhost:5173/finance-tracker/
npm test           # unit tests (parsers, categorizer, dedupe, balances, recurring detection & schedules)
npm run build      # production build in dist/
npm run e2e        # phone-size browser tests (builds, serves and clicks through the app in Chromium)
npm run perf       # speed with three years of history (~4,500 transactions), at full speed and a 4× slower CPU
```

The browser tests live in `e2e/` with sample bank files in `e2e/fixtures/`. They run at iPhone size with the
clock frozen at 29 Sep 2026 (the sample files' dates), in light mode, plus the `@smoke` tests in dark mode. AI
screens use a small stand-in model. `e2e/a11y.e2e.ts` runs axe on the main screens and sheets. First time: `npx playwright install chromium` (or point `PW_CHROMIUM` at an
existing Chromium).

All screens read one shared copy of the data (`src/store.tsx`): each table is read once and re-read only when it
changes, and what's worked out from it (bills, spending by month, balances, the plan numbers, Money Health, the search
index) is computed once and shared until its inputs change.

Stack: Vite, Preact, TypeScript, Dexie (IndexedDB), vite-plugin-pwa (offline service worker), Papa Parse.
A strict Content-Security-Policy (`connect-src 'self' https://api.twelvedata.com https://www.alphavantage.co`)
prevents the app from sending data to any other server; the price and news services get ticker symbols only, and only
once you add your own key.

Every push runs the unit tests, the browser tests and the real-AI smoke test; pushing to `main` then deploys to
GitHub Pages (see `.github/workflows/deploy.yml`). A failing browser test stops the deploy.
