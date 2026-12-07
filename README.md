# Garapan Tracker

Never miss a claim. Track every airdrop, faucet and quest in one place — claim
countdowns, deadlines, points and streaks.

Built for the AWS **Amplify Your Ideas** hackathon (category:
`#daily-life-enhancement`), with the new **AWS Amplify Gen 3** and the Amplify
skill from the **AWS Agent Toolkit**.

**Live app:** _(URL added after deploy)_
**Demo video:** _(coming soon)_
**Article:** _(coming soon)_

## The problem

Airdrop farmers juggle dozens of testnets at once: a faucet every 6 hours
here, a daily quest there, a mint deadline next week. Miss one window and the
streak — and the points — are gone. Spreadsheets are too slow to check on a
phone, and most trackers want a wallet connection just to show a timer.

## What it does

- **Add / edit / delete garapans** — name, chain, type (faucet / quest /
  testnet / airdrop), deadline, points per claim, claim cycle in hours.
- **Live countdown** to the next claim window, ticking every second, with a
  hero card for the soonest claim.
- **One-tap claim** — marks the claim, awards the points and grows your daily
  streak (miss a day and the streak resets, like it should).
- **Dashboard stats** — total points earned, active tasks, day streak and a
  completion ring.
- **Filter by status** (ready to claim / active / overdue / done), **by chain**,
  and **search** across names, chains and notes.
- **Persistent** — everything is stored in `localStorage`, so your list
  survives reloads. No account, no wallet connection, no data leaves the
  browser.

## Tech

- **Next.js 16** (App Router) + React 19 + TypeScript
- **Tailwind CSS 4**, mobile-first dark UI
- **AWS Amplify Gen 3** (`aws amplifygen3`) — hosting on the free Basic plan
- Data: browser `localStorage` (an Amplify Postgres backend is a planned
  next step, not required for the core experience)

## Run it locally

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build check
```

## Deploy (Amplify Gen 3)

```bash
# one-time: install the Amplify skill into the AWS Agent Toolkit
aws agent-toolkit add-skill --skill-name aws-amplify

# sign in (Google sign-in works, no AWS account needed for Gen 3)
aws login --remote

# create + deploy (preview env by default)
aws amplifygen3 create --name garapan-tracker
aws amplifygen3 deploy
```

The deploy prints the public URL. Production deploys use
`aws amplifygen3 deploy -e production`.

## Cost

$0 — the app runs entirely inside the Amplify Basic free tier, and all data
is client-side.

## License

MIT
