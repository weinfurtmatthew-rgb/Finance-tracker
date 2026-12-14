/**
 * What's new, newest first. Add an entry with each change people would notice; the newest one is shown
 * once after the update arrives (and any they missed since the last one they saw). Keep each line to
 * what it means for the person using the app, in plain words.
 */
export interface Release {
  /** Unique and never reused: the date it shipped, with a letter if there are two in a day. */
  id: string;
  date: string;
  title: string;
  items: string[];
}

export const RELEASES: Release[] = [
  {
    id: '2026-12-14a',
    date: 'December 14, 2026',
    title: 'Fixed: a blank screen on opening',
    items: [
      'The app could open to a blank white screen when a saved transaction was missing its name or description. Those are now filled in as the app reads them, and Today’s reminders can’t stop it from opening.',
      'If something ever does go wrong, you’ll see what happened instead of a blank page, with a button to save a backup of your data and one to get the newest version.',
    ],
  },
  {
    id: '2026-12-13b',
    date: 'December 13, 2026',
    title: 'Apple Pay, logged automatically',
    items: [
      'An iPhone Shortcut can add a line to a file every time you pay with Wallet. Import that file whenever you like: each card goes to its own account, and the whole file again adds nothing twice. Steps are under Import → Apple Pay (automatic log).',
    ],
  },
  {
    id: '2026-12-13a',
    date: 'December 13, 2026',
    title: 'Faster imports, and rules that suggest themselves',
    items: [
      'Pick several bank files at once. Each goes to its own account, and Next File takes you to the following one without going back to choose it.',
      'Today reminds you when an account you import regularly has gone quiet (over 10 days), and opens the import for it. Later hides it for a few days.',
      'Once you’ve put the same store in one category a few times, Today offers to make a rule for it, ready to save. It never changes a category you chose yourself, and Rules lists what’s suggested.',
    ],
  },
  {
    id: '2026-12-08g',
    date: 'December 8, 2026',
    title: 'Investments, Credit Score and Plan are pages',
    items: [
      'Investments (it was Portfolio), Credit Score and Plan open as their own pages from Browse, like Net Worth: the big number first, then its chart and the numbers behind it. Swipe from the left edge or tap back to return.',
    ],
  },
  {
    id: '2026-12-08f',
    date: 'December 8, 2026',
    title: 'Faster pages',
    items: ['Net Worth, Bills & Subscriptions and the other pages in Browse open right away on iPhone, instead of freezing for a moment first.'],
  },
  {
    id: '2026-12-08e',
    date: 'December 8, 2026',
    title: 'More at the top of Today',
    items: [
      'The big number on Today takes turns: what’s left to spend, your net worth and your investments. Swipe between them, or tap one to open its page.',
      'Pull Today’s top down to see this month’s spending add up against last month’s and your budget. Push it back up to hide it.',
    ],
  },
  {
    id: '2026-12-08d',
    date: 'December 8, 2026',
    title: 'Your Daily Brief',
    items: [
      'The morning summary is now the Daily Brief, like a morning paper: the date, a greeting and your day in one line, then a few plain sentences on how things are going, where you stand, your To do list and what’s worth a look side by side, and the next 7 days day by day. Open it any time from Brief on Today.',
      'Today opens in your accent: what’s left to spend with your Spend Readiness beside it, and a bar for each day of the month. Touch the bars to see what you spent on a day.',
      'Pages read more simply: the key number set to the left, the numbers behind it as tiles, and icons in one quiet tone, so color means something.',
    ],
  },
  {
    id: '2026-12-08c',
    date: 'December 8, 2026',
    title: 'Your cards, like a wallet',
    items: [
      'On Activity, pull the transactions down and your cards fan out like a wallet, each with its balance, sized to fit your screen. Tap one to see only its transactions; push the list back up to fold them away.',
      'Viewing one card, swipe it left or right for the next card or the one before.',
      'Scrolling down, the list slides up over the colored top, and a slim bar of it stays at the top: tap it to go back up.',
    ],
  },
  {
    id: '2026-12-08b',
    date: 'December 8, 2026',
    title: 'Browse and Settings, made over',
    items: [
      'Every page in Browse opens on its key number, big and centered, with how it compares just under it, like Activity and Net Worth: Spending, Bills & Subscriptions, Money Health, Budgets, Portfolio, Credit Score, Plan, People, Trips & Tags and more.',
      'Round buttons for what you do on each page, like Budgets on Spending, Add on Bills & Subscriptions and Play in Year in Review, and one strip of numbers in place of the boxed tiles.',
      'Money Health opens on its ring, with the seven parts in one list.',
      'Every page in Settings now looks like its first one: a line icon on each row, and no boxes.',
      'The Recurring page is now called Bills & Subscriptions everywhere.',
    ],
  },
  {
    id: '2026-12-08a',
    date: 'December 8, 2026',
    title: 'Smoother all round',
    items: [
      'A page opened inside a sheet slides back out when you go back. The keypad and menus slide away instead of vanishing, and messages at the bottom pop up in place.',
      'With Reduce Motion on, sheets, menus and the keypad fade in and out instead of moving.',
      'On Activity, a card you pick glides to the front, and the cards stay put when you pick one.',
      'Amounts you’ve entered show their commas ($1,650.00), in a transaction and in Plan’s calculators, until you tap in to change them.',
      'Close-up charts, like a week of your portfolio, label their scale in whole dollars instead of repeating $1.1K.',
      'Small text buttons, like Edit, All bills and Show as table, are easier to tap, and Year in Review’s period menu no longer zooms the page in.',
    ],
  },
  {
    id: '2026-12-07g',
    date: 'December 7, 2026',
    title: 'A keypad of its own',
    items: [
      'Wherever you type a number (an amount, a rate, a day, a card’s last 4 digits), the app’s own keypad comes up instead of the phone’s keyboard, with Done to put it away.',
      'Adding a transaction opens with the keypad up, ready for the amount.',
    ],
  },
  {
    id: '2026-12-07f',
    date: 'December 7, 2026',
    title: 'Activity and Settings, made over',
    items: [
      'Activity’s top is in your accent: the month’s spending, how it compares with last month, and your cards stacked underneath. Tap a card to see only its transactions.',
      'Round buttons to add, import, filter and review, with how many transactions need a look.',
      'Settings is a short list: each part opens its own page, and Erase All Data sits apart at the end.',
    ],
  },
  {
    id: '2026-12-07e',
    date: 'December 7, 2026',
    title: 'A new look, part five: the rest of the app',
    items: [
      'A transaction opens on who and what: its category’s icon, the store, the category and the day, above the amount.',
      'Settings → Accent Color shows the six accents as tiles, with your net worth previewed in the one you pick.',
      'The morning summary’s cards, Year in Review’s stories and the cards on detail pages are easier to read: their text is solid white or ink, never faded, on colors checked against it.',
      'The welcome screen opens on a card in your accent.',
    ],
  },
  {
    id: '2026-12-07d',
    date: 'December 7, 2026',
    title: 'A new look, part four: your cards',
    items: [
      'Net Worth shows your credit cards and debit cards as real cards you can swipe through: what’s on each, the last 4 digits and the network.',
      'Credit cards are in your accent and debit cards black. Pick another color on a card’s page: black, titanium or any of the six accents.',
      'Only the last 4 digits are ever kept. Add them and the network in the account’s settings; Discover and American Express cards know their own.',
    ],
  },
  {
    id: '2026-12-07c',
    date: 'December 7, 2026',
    title: 'A new look, part three: Today, Activity and Browse',
    items: [
      'Today is shorter: what’s left to spend and your Spend Readiness side by side, then round buttons to add, import, ask a question or open your morning summary. What’s on hand is on Net Worth, and recent transactions are in Activity.',
      'Activity is one list per day, with each month under its name. Each transaction shows its account under the amount, so long store names have room.',
      'Browse’s pinned cards are a row you can swipe, with this year so far just below.',
      'Easier to read: accent links, pills and money colors stay clear where the accent’s glow is brightest, and the year’s card is a deeper shade so its white text reads.',
    ],
  },
  {
    id: '2026-12-07b',
    date: 'December 7, 2026',
    title: 'A new look, part two: getting around',
    items: [
      'The tab bar shows the tab you’re on by name, and the pill moves to the one you tap.',
      'Spending, Bills, Net Worth and Money Health slide in from Browse; swipe from the left edge to go back. Every tab remembers where you’d scrolled, and Browse remembers the page you left it on.',
      'Sheets have a grabber and close with a swipe down. Something opened from a sheet slides in inside it, with a back button, instead of piling another sheet on top.',
    ],
  },
  {
    id: '2026-12-07',
    date: 'December 7, 2026',
    title: 'A new look, part one',
    items: [
      'Dark and premium: deep black behind solid cards, bigger and finer numbers, and a new typeface, Inter.',
      'Your accent is one of six now: Ember (the new default), Electric, Prism, Sage, Rose or Graphite, in Settings → Appearance. A color you picked before is kept.',
      'Easier to read: every text color is checked against what’s behind it, nothing is smaller than 12 points, and tapping a filter no longer zooms the screen.',
    ],
  },
  {
    id: '2026-11-27',
    date: 'November 27, 2026',
    title: 'Selling everything sells everything',
    items: [
      'After selling all of a stock, it could still show a speck of a share: your brokerage reinvests dividends at its own price, so its count and the app’s differ a little. Now a sale that would leave only a speck sells it all.',
    ],
  },
  {
    id: '2026-11-26',
    date: 'November 26, 2026',
    title: 'Sales of shares you bought before',
    items: [
      'A sale of shares bought before your files start used to be left out of your holdings without a word. Now it’s listed on the account’s page under From your bank files, and on its own page.',
      'Tap it to add when you bought those shares and what they cost: the sale then goes in, with its gain.',
    ],
  },
  {
    id: '2026-11-24b',
    date: 'November 24, 2026',
    title: 'A stock bought and sold the same day',
    items: [
      'When a file lists a sale above that day’s purchase (Fidelity lists the newest first), the sale now sells what was bought, instead of being left out with the stock still showing as held.',
      'A sale left out before is waiting on the account’s page under From your bank files: tap Add to put it in.',
    ],
  },
  {
    id: '2026-11-24',
    date: 'November 24, 2026',
    title: 'Periodic investments in your portfolio',
    items: [
      'Purchases in an investment account’s activity file (“YOU BOUGHT … FIDELITY 500 INDEX FUND (FXAIX)”) now go into its holdings, with the shares when the file has them. Each import adds the new ones on its own.',
      'Ones you imported before wait on the account’s page under From your bank files: one tap adds them. Anything up to your last positions file is counted in it already.',
      'Those lines say what they bought now: “Bought FXAIX” instead of a name cut off before the fund.',
    ],
  },
  {
    id: '2026-11-17',
    date: 'November 17, 2026',
    title: 'Every account in a Fidelity file, in its own place',
    items: [
      'Fidelity’s activity download for all your accounts now splits by account: the import review lists each one and where it goes, matched by its number, as a new account, or not at all.',
      'One tap imports them all, and the next file goes to the same places. Rocket Money exports and other files with an account column work the same way.',
      'If a file like this went into one account before, importing it again moves each transaction to its own account, so nothing counts twice.',
    ],
  },
  {
    id: '2026-11-16c',
    date: 'November 16, 2026',
    title: 'Stock news in your morning summary',
    items: [
      'Headlines about the companies you hold, from the last week. Add a free Alpha Vantage key in Settings → Stock News; a headline opens its article.',
      'With stock prices on, the companies’ own announcements too, from Twelve Data. Only ticker symbols are sent.',
    ],
  },
  {
    id: '2026-11-16b',
    date: 'November 16, 2026',
    title: 'More in your morning summary',
    items: [
      'On Mondays, where last week’s money went: by category, as a burst of circles and a list, and the places most of it went.',
      'Worth a look: a charge that might be a double charge, a fee, something far above what a place usually costs, or a first visit of $100 or more.',
      'How this month’s spending is pacing, your stocks (with what moved this week and where the market stands), and your goals and milestones.',
    ],
  },
  {
    id: '2026-11-16',
    date: 'November 16, 2026',
    title: 'Your morning summary',
    items: [
      'The first time you open the app each morning, a summary opens: where you stand, what to do, what changed in the last 7 days and what’s coming in the next 7.',
      'Open it any time from the sun button on Today. Add your name in Settings → Appearance and it greets you by it.',
    ],
  },
  {
    id: '2026-11-13c',
    date: 'November 13, 2026',
    title: 'Better bills and subscriptions',
    items: [
      'A paycheck that lands on a Tuesday one time and a Thursday the next is expected on the right day, for bills before payday and the calendar.',
      'Adding a subscription yourself counts only its own charges: whole words, and only amounts close to its price. The editor shows what it will match as you type.',
      'Apple bills every App Store subscription as “Apple”. Name each one (Apple Music, iCloud+) when you add it, and its charges show that name.',
    ],
  },
  {
    id: '2026-11-13b',
    date: 'November 13, 2026',
    title: 'Finishing touches',
    items: [
      'The amount at the top of a transaction stays centered as you type.',
      'Lists that open, like Show as table and the bank guides in Import, use a chevron that turns as they open.',
      'Year in Review’s categories show each share next to its amount, one line per category.',
      'Apostrophes are typeset the same way everywhere.',
    ],
  },
  {
    id: '2026-11-13',
    date: 'November 13, 2026',
    title: 'Smoother edges',
    items: [
      'What scrolls under the tab bar fades out softly instead of showing around its edges.',
      'Amounts use a true minus sign, so −$12.34 lines up with +$12.34.',
      'Longer lines break evenly, and lines with dots between their parts (like Money Health’s) break between the parts. Plan’s calculator list and bill suggestions show their whole description.',
      'The welcome screens keep their icon and title in the same place as you go through them.',
    ],
  },
  {
    id: '2026-11-10',
    date: 'November 10, 2026',
    title: 'A tidier look',
    items: [
      'Categories use one set of icons everywhere: Spending, Budgets and Year in Review show the same colored icons as your transactions. Categories you made keep their emoji.',
      'Labels in forms and calculators stay on one line, and category names in Spending are no longer cut off.',
    ],
  },
  {
    id: '2026-11-09',
    date: 'November 9, 2026',
    title: 'Mortgage calculator',
    items: [
      'Plan has a mortgage calculator: a home’s monthly cost with property tax, insurance, PMI and HOA, and what it is next to your take-home pay and your rent now.',
      'See the price that fits your budget, the cash you’d need to buy, and how paying a little extra each month shortens the loan.',
    ],
  },
  {
    id: '2026-11-08e',
    date: 'November 8, 2026',
    title: 'Taxes, and what’s worth a look',
    items: [
      'Portfolio starts with what’s worth a look: shares about to turn long-term, holdings below what you paid (with a heads-up on wash sales), a lot riding on one company, and big drops. Facts, not advice.',
      'Taxes, for brokerage accounts: what you sold this year, short- and long-term, your dividends, and what selling everything today would realize.',
      'The market: how far the S&P 500 is from its high, and from its 200-day average.',
      'Each holding shows its high and low of the last year, and its shares by term. Today reminds you when shares are about to turn long-term, and Year in Review has an Investments card.',
    ],
  },
  {
    id: '2026-11-08d',
    date: 'November 8, 2026',
    title: 'Import your positions',
    items: [
      'On an investment account’s page, import a positions file from Fidelity, Schwab or Vanguard: every holding and the cash, in one go.',
      'Each holding starts at its value that day and keeps its cost basis, so its gain is right from the start.',
      'Import again later to catch up: more or fewer shares are bought or sold, and anything no longer in the file can be sold.',
    ],
  },
  {
    id: '2026-11-08c',
    date: 'November 8, 2026',
    title: 'Mix and dividends',
    items: [
      'Portfolio shows your mix: US and international stocks, bonds, real estate and cash. Popular funds and companies are known; set the rest on a holding’s page.',
      'Set a target mix, and see how far each part is from it and what would put it back.',
      'It points out when one company, your three biggest, or one industry is a lot of your investments.',
      'Dividends: the last 12 months, the next 12 at the same rate, your yield, and when the next ones are due.',
    ],
  },
  {
    id: '2026-11-08b',
    date: 'November 8, 2026',
    title: 'Portfolio',
    items: [
      'Browse → Portfolio puts everything in your investment accounts together: what it’s worth, and how it did today, this week, this month, in 6 months, this year or since you started.',
      'See it next to the S&P 500: the same money, put in on the same days, with dividends reinvested. Money you add or take out isn’t counted as a gain.',
      'Each holding’s own return, the best and worst, and after a year, your yearly return.',
    ],
  },
  {
    id: '2026-11-08',
    date: 'November 8, 2026',
    title: 'Stocks, ETFs and funds',
    items: [
      'Add what’s in an investment account, IRA or 401(k): on its page in Net Worth, tap Add a Stock, ETF or Fund.',
      'Turn on stock prices in Settings with a free Twelve Data key. Then how much you put in and when is enough: the app works out the shares, follows splits, and reinvests dividends (or pays them into the account’s cash).',
      'Each holding shows what it’s worth, what it cost and your gain, and the account’s value follows its prices.',
      'Without a key, add the shares and type in prices yourself. Only ticker symbols are sent to Twelve Data, never amounts or accounts.',
    ],
  },
  {
    id: '2026-11-04',
    date: 'November 4, 2026',
    title: 'Credit score',
    items: [
      'Track your credit score in Browse → Credit Score: add it from your bank, your card’s app or Credit Karma, see it on a chart, and set a goal.',
      'Add your card limits to see how much of them you’re using. Add a statement day, and Today tells you what to pay before it closes so a low balance is reported.',
      'Credit is now part of Money Health, and Plan uses typical rates for your score.',
      'Year in Review shows how your score changed.',
    ],
  },
  {
    id: '2026-10-21c',
    date: 'October 21, 2026',
    title: '401(k)s',
    items: [
      'Add a 401(k), 403(b) or Roth 401(k) in Net Worth, under Retirement, with the value from your 401(k) site.',
      'Enter what you put in and your employer’s match, and the app checks you get the full match. Today reminds you when you don’t.',
      'See what you’ll put in this year at your rate, against the IRS limit.',
      'Your 401(k) and the match count in your savings rate (Money Health and Financial independence) and in Retirement savings.',
    ],
  },
  {
    id: '2026-10-21b',
    date: 'October 21, 2026',
    title: 'Roth and Traditional IRAs',
    items: [
      'Add a Roth or Traditional IRA in Net Worth with its value today. Contributions you make after that add to it.',
      'See what you’ve put in this year against the IRS limit (for all your IRAs together) and the April 15 deadline.',
      'Import a bank file and money sent to a brokerage shows up in Today: tap IRA Contribution or Not One. You can also add one by hand.',
      'Plan has a Retirement savings calculator: what your IRAs could grow to by the age you retire.',
    ],
  },
  {
    id: '2026-10-21',
    date: 'October 21, 2026',
    title: 'CDs',
    items: [
      'Add a CD in Net Worth: the deposit, when it opened, the term and the APY. It grows on its own, so there’s no value to update.',
      'Today reminds you two weeks before a CD matures. After that, tell the app whether it renewed or you moved the money.',
      'CDs count as investments in Plan and Money Health.',
    ],
  },
  {
    id: '2026-10-05b',
    date: 'October 5, 2026',
    title: 'A simpler app',
    items: [
      'Today is about half as long: your recent transactions, money on hand and bills coming up, then one short To do list.',
      'Browse groups everything into Money, Plan & Look Back, and People & Trips. Show it as a list or as tiles with the button at the top.',
      'Money Health and Year in Review are pinned in Browse. Money owed to you is in People.',
      'Settings is just setup now, with Backup first.',
      'The same names everywhere, like Bills & Subscriptions and Trips & Tags.',
    ],
  },
  {
    id: '2026-10-05',
    date: 'October 5, 2026',
    title: 'Numbers you can trust',
    items: [
      'Today, Spending and Activity now agree: spent is everyday spending plus bills, the same everywhere.',
      'Rent, utilities and other bills count as bills right away, before you confirm anything.',
      'Changed your mind about an import? Undo it from the import screen or Settings → Backup.',
      'Updates wait for a quiet moment instead of reloading while you’re in the middle of something.',
      'Money Health says “not enough info” instead of scoring what it can’t see.',
      'Switching screens and searching are several times faster with years of history.',
    ],
  },
  {
    id: '2026-10-02',
    date: 'October 2, 2026',
    title: 'A livelier app, made yours',
    items: [
      'Numbers count up, charts draw in, and a small celebration marks a goal reached or a month on budget. Reduce Motion in iOS settings keeps it calm.',
      'Pick an accent color in Settings → Appearance.',
      'Activity’s quick filters moved into one Filters button.',
      'Backups can be protected with a password, and checked before you rely on them.',
    ],
  },
];

/** The releases someone hasn't seen yet: those newer than `seen` (just the newest when unknown). */
export function unseenReleases(seen: string | undefined): Release[] {
  if (!seen) return RELEASES.slice(0, 1);
  const i = RELEASES.findIndex((r) => r.id === seen);
  return i === -1 ? RELEASES.slice(0, 1) : RELEASES.slice(0, i);
}
