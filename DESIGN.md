# LockIn — Product Design Document

> Stop procrastinating. Start executing. Lock in.

---

## 1. Vision & Problem Statement

Most goal-setting apps let you write down goals and forget them. LockIn is different — it takes your long-term goals, intelligently breaks them down into a daily schedule, and holds you accountable every single day. It bridges the gap between "I want to get fit" and "Here's what you do at 6 AM tomorrow."

**Core promise:** You tell LockIn your dreams. LockIn tells you exactly what to do today.

---

## 2. Target Platforms

| Platform | Framework | Notes |
|----------|-----------|-------|
| Web App  | Expo (React Native Web) | Full-featured, primary onboarding surface |
| iOS App  | Expo (React Native) | Daily use, notifications, widgets |
| Android App | Expo (React Native) | Daily use, notifications, widgets |

Single codebase via **Expo** with platform-specific UI adaptations where needed.

---

## 3. Core Features

### 3.1 Authentication
- Email/password registration & login
- OAuth (Google, Apple Sign-In)
- Onboarding flow for new users (goals intake wizard)
- Persistent sessions with secure token storage

### 3.2 Goals & Dreams Intake
Users define goals across three time horizons:
- **Short-term:** 1–3 months
- **Mid-term:** 3–6 months
- **Long-term:** 6–12 months

For each goal, users provide:
- Goal title & description (e.g. "Get physically fit")
- Category tag (Health, Skills, Career, Finance, Personal, Learning, Creative)
- Target completion date
- Current status / baseline (e.g. "I don't exercise at all right now")
- Weekly time availability they can dedicate to this goal
- Success criteria (what does "done" look like?)

### 3.3 Lifestyle & Constraint Intake
To build a realistic schedule, LockIn also collects:
- Wake time & sleep time
- Work/study hours (fixed blocks)
- Existing fixed commitments (commute, classes, etc.)
- Preferred workout time
- Meal prep preferences (cook at home / order / skip)
- Rest day preferences
- Priority order among goals (if goals conflict for time)

### 3.4 AI-Powered Schedule Generation
The heart of the app. After intake, an AI engine:
1. Analyzes all goals and their time requirements
2. Fits them into available daily time slots around fixed commitments
3. Generates a **Master Weekly Template** — a repeating weekly schedule
4. Within the template, assigns specific daily tasks linked to each goal
5. Includes habits (sleep, meals, workout, reading, coding practice, etc.)
6. Produces a **Day-by-Day Breakdown** for the first 2 weeks in detail

**Schedule output includes:**
- Time-blocked daily calendar (e.g. 6:00–6:30 Morning run, 7:00–8:00 Coding practice)
- Goal-linked tasks with estimated durations
- Habit tracker items (e.g. drink water, 10-min meditation)
- Weekly review checkpoint

**AI regeneration:** Users can ask to adjust (e.g. "I want to sleep in on Sundays", "reduce gym to 3x/week") and the schedule regenerates.

### 3.5 Daily Dashboard ("Today View")
The primary screen users open every morning:
- Today's schedule in a timeline view
- Checklist of tasks for the day
- Progress ring showing % of today completed
- Motivational quote / streak display
- Quick-add for unplanned tasks

### 3.6 Task & Habit Tracking
- Check off tasks as done
- Mark partial completion (e.g. "Did 20 min instead of 45")
- Skip with reason (feeds into AI adaptation)
- Streak counters per habit/goal
- Daily completion score (0–100%)

### 3.7 Progress & Analytics
- Goal progress bars (% milestones achieved)
- Weekly completion heatmap (like GitHub contributions)
- Time spent per goal category (pie/bar chart)
- Streak history
- Missed task patterns (AI insight: "You often skip your evening reading")
- Monthly review report

### 3.8 AI Coaching & Adaptation
- Weekly check-in: "How did this week go?" (quick 3-question survey)
- AI re-adjusts schedule based on completion patterns
- Nudges & insights surfaced in-app and via notifications
- "Rescue mode": If user has fallen off track, AI creates a catch-up plan

### 3.9 Notifications & Reminders (Mobile)
- Task start reminders (e.g. "Time for your coding session!")
- Daily morning briefing push notification
- Evening recap ("You completed 7/10 tasks today")
- Streak at-risk alerts
- Weekly review reminder

### 3.10 Settings & Customization
- Adjust schedule manually (drag-and-drop time blocks)
- Pause/resume goals
- Archive completed goals
- Theme (light/dark/system)
- Notification preferences
- Account management

---

## 4. User Flow

```
Register / Login
      │
      ▼
Onboarding Wizard
  ├─ Step 1: Enter goals (with time horizons)
  ├─ Step 2: Enter lifestyle constraints
  ├─ Step 3: Set priorities & availability
  └─ Step 4: AI generates your schedule → Review & confirm
      │
      ▼
Home / Today Dashboard
  ├─ View today's schedule
  ├─ Check off tasks
  └─ View streaks & progress
      │
      ├──► Goals Page → Manage, edit, add goals
      ├──► Schedule Page → Full weekly/monthly calendar view
      ├──► Analytics Page → Progress reports, heatmaps
      └──► Settings → Account, preferences, notifications
```

---

## 5. Screen Inventory

| Screen | Description |
|--------|-------------|
| Splash / Onboarding | App intro, value prop, CTA to sign up |
| Register | Email/password + OAuth |
| Login | Email/password + OAuth |
| Onboarding: Goals Intake | Multi-step goal entry wizard |
| Onboarding: Lifestyle Intake | Sleep, work hours, constraints |
| Onboarding: Schedule Preview | AI-generated schedule review |
| Home / Today | Daily task checklist + timeline |
| Goals | List of all goals with status |
| Goal Detail | Single goal: milestones, linked tasks, progress |
| Schedule | Weekly calendar view |
| Analytics | Charts, heatmaps, streaks |
| Settings | User prefs, notifications, account |
| Profile | Avatar, account info, subscription |

---

## 6. High-Level Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Expo App (Monorepo)                │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────┐  │
│  │   Web (Next) │  │     iOS      │  │  Android  │  │
│  └──────┬───────┘  └──────┬───────┘  └─────┬─────┘  │
│         └────────────────┬┘────────────────┘         │
│                   Shared Codebase                    │
│         ┌────────────────┴──────────────────┐        │
│         │        Navigation (Expo Router)   │        │
│         │        UI Components              │        │
│         │        State Management (Zustand) │        │
│         │        API Client Layer           │        │
│         └───────────────────────────────────┘        │
└─────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│                   Backend (API)                      │
│  ┌──────────────────────────────────────────────┐   │
│  │  Auth Service  │  Goals API  │  Schedule API  │   │
│  │  AI Engine     │  Tasks API  │  Analytics API │   │
│  └──────────────────────────────────────────────┘   │
│                     Database                         │
│           (PostgreSQL via Supabase)                  │
└─────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│              External Services                       │
│   Claude AI (schedule generation & coaching)         │
│   Expo Notifications (push)                          │
│   OAuth providers (Google, Apple)                    │
└─────────────────────────────────────────────────────┘
```

---

## 7. Tech Stack

### Frontend
| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Expo (SDK 52+) | Cross-platform iOS/Android/Web from one codebase |
| Navigation | Expo Router (file-based) | Native-feeling routing, web URL support |
| UI Library | React Native Paper or NativeWind (Tailwind) | Consistent, themeable components |
| State | Zustand | Lightweight, no boilerplate, easy async |
| Forms | React Hook Form + Zod | Validation, type-safe |
| Charts | Victory Native / Gifted Charts | Works on RN + Web |
| Calendar/Timeline | react-native-calendars | Feature-rich calendar for schedule view |
| Animations | React Native Reanimated | Smooth 60fps animations |

### Backend
| Layer | Choice | Reason |
|-------|--------|--------|
| BaaS | Supabase | Auth + Postgres + Realtime out of the box |
| AI | Claude API (Anthropic) | Schedule generation, coaching, adaptation |
| Push Notifications | Expo Notifications + APNs/FCM | Unified notification service |
| File Storage | Supabase Storage | Profile images |

### Dev Tooling
| Tool | Use |
|------|-----|
| TypeScript | Type safety across the board |
| ESLint + Prettier | Code style |
| Bun | Fast package management & scripts |

---

## 8. Data Models (Core Entities)

### User
```
id, email, name, avatar_url, created_at,
wake_time, sleep_time, timezone,
work_start, work_end, work_days[]
```

### Goal
```
id, user_id, title, description, category,
horizon (1-3mo | 3-6mo | 6-12mo),
target_date, success_criteria, baseline,
weekly_hours_available, status (active|paused|completed|archived),
priority_rank, created_at
```

### ScheduleTemplate (Weekly repeating)
```
id, user_id, generated_at, version,
is_active, ai_prompt_context (JSON)
```

### TimeBlock
```
id, template_id, day_of_week (0-6),
start_time, end_time, title, type
(sleep|work|meal|goal_task|habit|free),
goal_id (nullable), recurrence_rule
```

### DailyTask (Concrete instances)
```
id, user_id, date, title, description,
goal_id (nullable), estimated_minutes,
actual_minutes, status (pending|done|skipped|partial),
skip_reason, completed_at
```

### Habit
```
id, user_id, title, icon, target_frequency (daily/weekly),
streak_current, streak_best, linked_goal_id
```

### CheckIn (Weekly review)
```
id, user_id, week_start, score (1-5),
reflection_text, ai_feedback, adaptations_made
```

---

## 9. AI Schedule Generation Logic

### Input to AI
1. All user goals with horizon, category, priority, weekly hours available
2. User lifestyle constraints (sleep, work, commute, meals)
3. Current date & target dates for goals
4. Completion history (for regeneration sessions)

### AI Output
1. A structured weekly time-block template (JSON)
2. Rationale/explanation for scheduling decisions
3. First 14 days of concrete daily tasks
4. Habit suggestions based on goals

### Prompt Strategy
- System prompt defines LockIn's scheduling philosophy
- User context injected as structured JSON
- Response schema enforced (structured output / JSON mode)
- Iterative refinement: user feedback → diff update → re-generate affected blocks only

---

## 10. Phased Implementation Plan

### Phase 1 — Foundation (MVP Core)
- [ ] Expo project setup (TypeScript, Expo Router, NativeWind)
- [ ] Supabase setup (auth, DB schema)
- [ ] Auth screens (Register, Login, OAuth)
- [ ] Onboarding wizard (Goals + Lifestyle intake)
- [ ] AI schedule generation (Claude API integration)
- [ ] Today Dashboard (checklist + timeline)
- [ ] Basic task check-off & persistence

### Phase 2 — Engagement & Tracking
- [ ] Goals management screen
- [ ] Weekly schedule calendar view
- [ ] Habit tracking with streaks
- [ ] Analytics screen (charts, heatmaps)
- [ ] Push notifications (Expo Notifications)

### Phase 3 — AI Coaching & Polish
- [ ] Weekly check-in flow
- [ ] AI schedule adaptation based on patterns
- [ ] Rescue mode (catch-up plan)
- [ ] Manual schedule editing (drag-and-drop)
- [ ] Dark mode, theming
- [ ] Onboarding polish & animations

### Phase 4 — Launch Readiness
- [ ] App Store / Play Store submission
- [ ] Web deployment (Vercel / Expo EAS)
- [ ] Performance optimization
- [ ] Error tracking (Sentry)
- [ ] Analytics (Posthog)

---

## 11. Key Design Principles

1. **Opinionated, not overwhelming** — The AI makes the schedule. Users don't need to micromanage every time slot.
2. **Forgiveness over shame** — Missed tasks are data, not failure. The app adapts.
3. **Daily habit, not weekly guilt** — The Today screen is the hero. Open it every morning.
4. **Speed** — Checking off a task should be instant and satisfying.
5. **Transparency** — Users always understand *why* something is on their schedule.
