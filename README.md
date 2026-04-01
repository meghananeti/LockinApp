# LockIn

> Stop procrastinating. Start executing. Lock in.

LockIn is an AI-powered goal-scheduling app that takes your long-term goals and turns them into a concrete, time-blocked daily schedule. You tell it your dreams — it tells you exactly what to do today.

---

## What It Does

Most goal-setting apps let you write down goals and forget them. LockIn is different:

1. **You define your goals** — with time horizons (1–3 months, 3–6 months, 6–12 months), categories, and weekly time availability
2. **You describe your lifestyle** — wake/sleep times, work hours, fixed commitments, rest day preferences
3. **Claude AI generates your schedule** — a master weekly time-block template plus a detailed 14-day task breakdown
4. **You execute daily** — a Today dashboard shows your time-blocked schedule, checklist, streaks, and progress
5. **The AI adapts** — weekly check-ins feed back into the schedule; missed tasks are data, not failure

---

## Features

| Feature                                         | Status      |
| ----------------------------------------------- | ----------- |
| Email/password + Google OAuth                   | Done        |
| Onboarding wizard (goals + lifestyle intake)    | Done        |
| AI schedule generation (Claude API)             | Done        |
| Today dashboard (timeline + checklist)          | Done        |
| Goals management + AI goal plan generation      | Done        |
| Weekly schedule calendar view                   | Done        |
| Habit tracking with streaks                     | Done        |
| Analytics (charts, heatmaps, completion scores) | Done        |
| AI coaching feedback                            | Done        |
| AI milestone assessment                         | Done        |
| AI weekly task generation                       | Done        |
| Schedule regeneration / rebuild                 | Done        |
| Routines management                             | Done        |
| Lifestyle settings editor                       | Done        |
| Push notifications                              | In Progress |
| Dark mode / theming                             | In Progress |

---

## Tech Stack

### Frontend

| Layer        | Technology                               |
| ------------ | ---------------------------------------- |
| Framework    | Expo SDK 54 (iOS / Android / Web)        |
| Navigation   | Expo Router v6 (file-based)              |
| Language     | TypeScript (strict)                      |
| UI / Styling | React Native + NativeWind (Tailwind CSS) |
| State        | Zustand                                  |
| Forms        | React Hook Form + Zod                    |
| Animations   | React Native Reanimated                  |
| Charts / SVG | react-native-svg                         |

### Backend

| Layer              | Technology                                         |
| ------------------ | -------------------------------------------------- |
| Auth + Database    | Supabase (PostgreSQL + Auth)                       |
| AI                 | Claude API (Anthropic) via Supabase Edge Functions |
| Push Notifications | Expo Notifications (APNs / FCM)                    |
| File Storage       | Supabase Storage                                   |

---

## Project Structure

```
lockIn/
├── app/                        # Screens (Expo Router file-based routing)
│   ├── (auth)/                 # Login, Register
│   ├── (onboarding)/           # Goals intake → Lifestyle → AI schedule preview
│   ├── (tabs)/                 # Main app: Today, Goals, Schedule, Analytics, Settings
│   ├── lifestyle-settings.tsx  # Detailed lifestyle configuration
│   ├── rebuild.tsx             # Schedule regeneration screen
│   └── routines.tsx            # Routine management
│
├── components/
│   ├── ui/                     # Design system: Button, Card, Input, ProgressRing
│   ├── schedule/               # TaskCard
│   └── onboarding/             # StepHeader
│
├── store/                      # Zustand stores: auth, onboarding, schedule
├── lib/                        # Supabase client, Claude AI calls, Google Auth
├── types/                      # Shared TypeScript interfaces & enums
├── constants/                  # Colors, category/horizon configs
└── supabase/
    ├── migrations/             # PostgreSQL schema migrations
    └── functions/              # Edge Functions (Deno)
        ├── generate-schedule/
        ├── generate-goal-plan/
        ├── generate-weekly-tasks/
        ├── assess-milestone/
        └── coaching-feedback/
```

---

## AI Edge Functions

All AI calls go through Supabase Edge Functions (Deno runtime). The Claude API key is stored as a Supabase secret and never exposed client-side.

| Function                | Purpose                                                                         |
| ----------------------- | ------------------------------------------------------------------------------- |
| `generate-schedule`     | Builds the master weekly time-block template from goals + lifestyle constraints |
| `generate-goal-plan`    | Creates a milestone breakdown plan for a specific goal                          |
| `generate-weekly-tasks` | Produces concrete daily tasks for the upcoming week                             |
| `assess-milestone`      | Evaluates user progress against a goal milestone                                |
| `coaching-feedback`     | Generates personalized AI coaching insights from check-in data                  |

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) (package manager)
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- A [Supabase](https://supabase.com) project
- An [Anthropic](https://console.anthropic.com) API key

### 1. Clone & Install

```bash
git clone https://github.com/your-username/lockin.git
cd lockin
bun install
```

### 2. Configure Environment

Create `.env.local` from the example:

```bash
cp .env.local.example .env.local
```

Fill in your values:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Set Up Supabase

Run the database migrations:

```bash
supabase db push
```

Deploy the Edge Functions:

```bash
supabase functions deploy
```

Set the Claude API key as a Supabase secret:

```bash
supabase secrets set CLAUDE_API_KEY=your-claude-api-key
```

### 4. Run the App

```bash
# iOS simulator
bun run ios

# Android emulator
bun run android

# Web
bun run web
```

---

## Environment Variables

| Variable                        | Description                     |
| ------------------------------- | ------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`      | Your Supabase project URL       |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase anon (public) key |

The Claude API key is **never** stored in the app — it lives in Supabase Secrets and is accessed only by Edge Functions.

---

## Security Notes

- Never commit `.env.local` — it is gitignored
- The Supabase anon key is scoped by Row Level Security (RLS) policies
- All AI calls are proxied through Edge Functions to keep the Claude API key server-side
- The `supabase/.temp/` directory is gitignored (contains local dev state)

---

## Design Philosophy

1. **Opinionated, not overwhelming** — The AI makes the schedule. You don't micromanage time slots.
2. **Forgiveness over shame** — Missed tasks are data. The app adapts, not judges.
3. **Daily habit, not weekly guilt** — The Today screen is the hero. Open it every morning.
4. **Speed** — Checking off a task is instant and satisfying.
5. **Transparency** — You always know _why_ something is on your schedule.

---

## License

MIT
