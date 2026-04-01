# LockIn — Architecture & Technical Reference

> Goal-setting + scheduling app that uses Claude AI to turn long-term goals into a daily actionable schedule.
> Platforms: iOS, Android, Web — single Expo codebase.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Directory Structure](#directory-structure)
3. [Architecture Patterns](#architecture-patterns)
4. [Data Models](#data-models)
5. [Navigation Architecture](#navigation-architecture)
6. [State Management](#state-management)
7. [Supabase Integration](#supabase-integration)
8. [Google Auth Integration](#google-auth-integration)
9. [AI Integration (Claude)](#ai-integration-claude)
10. [Main Code Paths](#main-code-paths)
11. [Key Code Workflows](#key-code-workflows)
12. [Component Architecture](#component-architecture)
13. [Schedule Screen Architecture](#schedule-screen-architecture)
14. [Environment & Configuration](#environment--configuration)

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Expo | ~54.0.0 |
| Navigation | Expo Router (file-based) | ~5.0.0 |
| Language | TypeScript (strict) | 5.x |
| UI | React Native + NativeWind (Tailwind) | 0.79.2 / 4.1.23 |
| State | Zustand | ^5.0.1 |
| Forms | React Hook Form + Zod | 7.53.2 / 3.23.8 |
| Backend/Auth | Supabase (Postgres + Auth + Edge Functions) | ^2.45.4 |
| AI | Claude API (via Supabase Edge Functions) | — |
| Auth (OAuth) | expo-auth-session + expo-web-browser | ~6.1.0 |
| Charts / SVG | react-native-svg | 15.11.2 |
| Animations | react-native-reanimated | ~3.17.4 |
| Notifications | expo-notifications | ~0.31.2 |
| Package Manager | Bun | — |

---

## Directory Structure

```
lockIn/
├── app/                           # All screens (Expo Router file-based routing)
│   ├── _layout.tsx               # Root layout — auth listener, session restore
│   ├── index.tsx                 # Entry point — redirect logic based on auth state
│   ├── (auth)/                   # Auth group (unauthenticated screens)
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   └── register.tsx
│   ├── (onboarding)/             # Onboarding group (first-run wizard)
│   │   ├── _layout.tsx
│   │   ├── goals.tsx             # Step 1: Goals intake
│   │   ├── lifestyle.tsx         # Step 2: Lifestyle constraints
│   │   └── preview.tsx           # Step 3: AI generation + save to DB
│   ├── (tabs)/                   # Main app — 5-tab layout
│   │   ├── _layout.tsx           # Tab bar configuration
│   │   ├── today.tsx             # Hero screen: daily dashboard
│   │   ├── goals.tsx             # Goals management + AI plan generation
│   │   ├── schedule.tsx          # Calendar (timeline & agenda)
│   │   ├── analytics.tsx         # Progress charts & insights
│   │   └── settings.tsx          # User preferences & lifestyle
│   ├── lifestyle-settings.tsx    # Detailed lifestyle configuration
│   ├── rebuild.tsx               # Schedule regeneration
│   └── routines.tsx              # Routine management
│
├── components/
│   ├── ui/                       # Shared design system
│   │   ├── Button.tsx            # Multi-variant button (primary/secondary/ghost/danger)
│   │   ├── Card.tsx              # Dark-themed card container
│   │   ├── Input.tsx             # Labeled input with error state
│   │   └── ProgressRing.tsx      # SVG circular progress indicator
│   ├── schedule/
│   │   └── TaskCard.tsx          # Task display in schedule/today views
│   └── onboarding/
│       └── StepHeader.tsx        # Step number + progress indicator
│
├── store/                         # Zustand global state
│   ├── authStore.ts              # Session, user profile
│   ├── onboardingStore.ts        # Temp state across onboarding screens
│   └── scheduleStore.ts          # Tasks, goals, schedule template, habits
│
├── lib/                           # Service layer / integration utilities
│   ├── supabase.ts               # Supabase client initialization
│   ├── ai.ts                     # Claude API calls (via Edge Functions)
│   └── googleAuth.ts             # Google OAuth flow (web + native)
│
├── types/
│   └── index.ts                  # All TypeScript interfaces & enums
│
├── constants/
│   └── index.ts                  # Colors, category configs, horizon configs
│
├── supabase/                      # Supabase Edge Functions (server-side)
│   └── (functions deployed separately to Supabase dashboard)
│
├── app.json                       # Expo config (icons, splash, bundle ID)
├── tailwind.config.js            # Tailwind / NativeWind config
├── tsconfig.json                 # TypeScript — @ alias → project root
├── babel.config.js               # Babel config
├── metro.config.js               # Metro bundler config
└── global.css                    # Global CSS for NativeWind
```

---

## Architecture Patterns

### 1. File-Based Routing (Expo Router)

All screens are defined as files under `app/`. Route groups in parentheses `(auth)`, `(tabs)`, `(onboarding)` create nested layouts without adding path segments:

```
app/(tabs)/today.tsx  →  rendered at /today (not /tabs/today)
app/(auth)/login.tsx  →  rendered at /login
```

Each group has its own `_layout.tsx` that wraps child screens (stack, tabs, drawer, etc.).

### 2. Feature-Based State Isolation

State is split into three Zustand stores aligned to feature domains:

- **authStore** — owns `session` and `user`. Single source of truth for auth state.
- **onboardingStore** — short-lived, holds temp form data across wizard steps. Reset on completion.
- **scheduleStore** — owns today's tasks, active goals, habits, schedule template. Drives the main app screens.

### 3. Service Layer Pattern

All external I/O goes through `lib/`:

- `lib/supabase.ts` — client init only. No queries here.
- `lib/ai.ts` — all Claude AI calls (wrapped as Supabase Edge Function invocations).
- `lib/googleAuth.ts` — platform-aware Google OAuth flow.

Stores and screens import from `lib/` directly. No raw `fetch()` calls in components.

### 4. Platform-Aware Implementations

The codebase runs on iOS, Android, and Web from the same code. Platform differences are handled at:

- **Storage:** `lib/supabase.ts` — `AsyncStorage` (native) vs `localStorage` (web)
- **OAuth redirect:** `lib/googleAuth.ts` — direct redirect (web) vs `WebBrowser` + custom scheme (native)
- **Deep linking:** Supabase client enables `detectSessionInUrl` only on web

### 5. AI Behind Edge Functions (API Key Security)

Claude API calls are never made directly from the client. Instead, the client calls Supabase Edge Functions which hold the Claude API key server-side:

```
Client → POST /functions/v1/generate-schedule
                ↓
         Supabase Edge Function
                ↓
         Claude API (claude-3-5-sonnet / similar)
                ↓
         Structured JSON response
                ↓
         Client processes & saves to DB
```

This prevents key exposure and avoids CORS issues.

### 6. Optimistic UI for Task Completion

When a user taps a task to mark it done, the store is updated immediately before the DB call resolves:

```typescript
// scheduleStore.updateTaskStatus
set(state => ({
  todayTasks: state.todayTasks.map(t =>
    t.id === taskId ? { ...t, status } : t
  ),
}));
await supabase.from('daily_tasks').update({ status }).eq('id', taskId);
```

This keeps the UI feeling instant while the async write completes in the background.

---

## Data Models

All interfaces live in [types/index.ts](types/index.ts).

### User
```typescript
interface User {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  created_at: string;
  // Lifestyle preferences
  wake_time: string;          // "06:00"
  sleep_time: string;         // "22:30"
  timezone: string;
  work_start?: string;        // "09:00"
  work_end?: string;          // "17:00"
  work_days: number[];        // [1,2,3,4,5] — Mon-Fri
  onboarding_complete: boolean;
  routines?: Routine[];       // JSONB daily chores
}
```

### Goal
```typescript
interface Goal {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: GoalCategory;     // health|skills|career|finance|personal|learning|creative
  horizon: GoalHorizon;       // 1-3mo|3-6mo|6-12mo
  target_date: string;
  success_criteria: string;
  baseline: string;
  weekly_hours: number;
  status: GoalStatus;         // active|paused|completed|archived
  priority_rank: number;
  progress_percent: number;
  // Fixed-timing feature
  fixed_timing?: boolean;
  fixed_start_time?: string;  // "07:00"
  fixed_end_time?: string;    // "08:00"
  // AI plan
  plan_content?: string;      // Markdown from Claude
  plan_approved?: boolean;
  created_at: string;
}
```

### ScheduleTemplate
```typescript
interface ScheduleTemplate {
  id: string;
  user_id: string;
  generated_at: string;
  version: number;
  is_active: boolean;
  blocks: TimeBlock[];
  ai_rationale?: string;
}
```

### TimeBlock
```typescript
interface TimeBlock {
  id: string;
  template_id: string;
  day_of_week: number;        // 0=Sun … 6=Sat
  start_time: string;         // "07:00"
  end_time: string;           // "08:00"
  title: string;
  type: TimeBlockType;        // sleep|work|meal|goal_task|habit|free|exercise|commute
  goal_id?: string;
  color?: string;
}
```

### DailyTask
```typescript
interface DailyTask {
  id: string;
  user_id: string;
  date: string;               // "2024-03-15"
  title: string;
  description?: string;
  goal_id?: string;
  goal_title?: string;        // Denormalized for display
  goal_category?: GoalCategory;
  start_time?: string;
  end_time?: string;
  estimated_minutes: number;
  actual_minutes?: number;
  status: TaskStatus;         // pending|done|skipped|partial
  skip_reason?: string;
  completed_at?: string;
  order: number;
}
```

### Habit
```typescript
interface Habit {
  id: string;
  user_id: string;
  title: string;
  icon: string;
  target_frequency: 'daily' | 'weekly';
  target_days_per_week?: number;
  streak_current: number;
  streak_best: number;
  linked_goal_id?: string;
  is_active: boolean;
}
```

### Onboarding Inputs (transient)
```typescript
interface GoalInput {
  title: string; description: string; category: GoalCategory;
  horizon: GoalHorizon; target_date: string; success_criteria: string;
  baseline: string; weekly_hours: number;
  fixed_timing?: boolean; fixed_start_time?: string; fixed_end_time?: string;
}

interface LifestyleInput {
  wake_time: string; sleep_time: string;
  work_start: string; work_end: string; work_days: number[];
  has_commute: boolean; commute_minutes: number;
  meal_prep: 'cook' | 'order' | 'both';
  rest_days: number[]; timezone: string;
  routines?: Routine[];
}

interface Routine {
  id: string; title: string;
  duration_minutes: number;
  frequency: 'daily' | 'weekdays' | 'weekends' | 'weekly';
}
```

---

## Navigation Architecture

Expo Router uses file-system routing. The full route tree:

```
Root Stack (_layout.tsx)
│
├── / [index.tsx]
│       └── Redirect logic:
│               no session  → /(auth)/login
│               no user yet → spinner
│               has user    → /(tabs)/today
│
├── (auth)/                   Stack navigator
│       ├── login
│       └── register
│
├── (onboarding)/             Stack navigator
│       ├── goals
│       ├── lifestyle
│       └── preview
│
├── (tabs)/                   Tab navigator (5 tabs)
│       ├── today
│       ├── goals
│       ├── schedule
│       ├── analytics
│       └── settings
│
├── lifestyle-settings        Modal/stack screen
├── rebuild                   Modal screen
└── routines                  Modal screen
```

**Auth gating** is handled in the root layout's `useEffect`. On mount it calls `supabase.auth.getSession()` to restore a persisted session, then subscribes to `onAuthStateChange` for all subsequent auth events. When `SIGNED_OUT` fires, it calls `router.replace('/(auth)/login')`.

---

## State Management

### authStore ([store/authStore.ts](store/authStore.ts))

```typescript
interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  signOut: () => Promise<void>;
  fetchUser: (userId: string) => Promise<void>;
}
```

`fetchUser` queries `SELECT * FROM users WHERE id = userId`. Called on every auth state change.

`signOut` calls `supabase.auth.signOut()`, clears `session` and `user`, and the root layout's listener handles the redirect.

### onboardingStore ([store/onboardingStore.ts](store/onboardingStore.ts))

Ephemeral store for the multi-step wizard. Data accumulates across screens and is written to Supabase in one batch at the preview step. `reset()` wipes it clean after saving.

```typescript
interface OnboardingStore {
  step: number;
  goals: GoalInput[];
  lifestyle: Partial<LifestyleInput>;
  setStep: (step: number) => void;
  addGoal: (goal: GoalInput) => void;
  updateGoal: (index: number, goal: Partial<GoalInput>) => void;
  removeGoal: (index: number) => void;
  setLifestyle: (lifestyle: Partial<LifestyleInput>) => void;
  reset: () => void;
}
```

### scheduleStore ([store/scheduleStore.ts](store/scheduleStore.ts))

Main data store for the app post-onboarding. Drives `today`, `goals`, and `schedule` screens.

```typescript
interface ScheduleStore {
  template: ScheduleTemplate | null;
  todayTasks: DailyTask[];
  goals: Goal[];
  habits: Habit[];
  loading: boolean;
  todayDate: string;
  // Load
  loadToday: (userId: string) => Promise<void>;
  getTodayCompletion: () => number;   // 0.0 – 1.0
  // Task mutations
  updateTaskStatus: (taskId: string, status: TaskStatus, actualMinutes?: number) => Promise<void>;
  // Goal CRUD
  createGoal: (userId: string, data: Omit<Goal, 'id' | 'created_at' | 'user_id'>) => Promise<string | null>;
  updateGoal: (goalId: string, data: Partial<Goal>) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  // Schedule regeneration
  regenerateSchedule: (userId: string, lifestyle: LifestyleInput) => Promise<void>;
}
```

`loadToday` makes three parallel Supabase queries:
1. `daily_tasks` WHERE `date = today AND user_id = userId`
2. `goals` WHERE `user_id = userId AND status = 'active'`
3. `habits` WHERE `user_id = userId AND is_active = true`

---

## Supabase Integration

### Client Initialization ([lib/supabase.ts](lib/supabase.ts))

```typescript
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const storage: SupportedStorage = Platform.OS === 'web'
  ? {
      getItem: (key) => typeof window !== 'undefined'
        ? window.localStorage.getItem(key) : null,
      setItem: (key, value) => {
        if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
      },
      removeItem: (key) => {
        if (typeof window !== 'undefined') window.localStorage.removeItem(key);
      },
    }
  : AsyncStorage;

export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  }
);
```

**Key decisions:**
- `AsyncStorage` on native keeps tokens persisted between app restarts.
- `localStorage` on web with SSR guards (checks `typeof window`) prevents crashes during server-side rendering.
- `detectSessionInUrl: true` only on web — Supabase reads the OAuth token from the URL hash fragment after Google OAuth redirect.
- `autoRefreshToken: true` keeps long-lived sessions alive silently.

### Auth Flow Integration

Auth state is centralized in the root layout ([app/_layout.tsx](app/_layout.tsx)):

```typescript
useEffect(() => {
  // 1. Restore existing session on app launch
  supabase.auth.getSession().then(({ data: { session } }) => {
    setSession(session);
    if (session?.user) fetchUser(session.user.id);
    SplashScreen.hideAsync();
  });

  // 2. Listen for all future auth events
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (event, session) => {
      setSession(session);
      if (session?.user) fetchUser(session.user.id);
      if (event === 'SIGNED_OUT') router.replace('/(auth)/login');
    }
  );

  return () => subscription.unsubscribe();
}, []);
```

### Database Tables

| Table | Purpose |
|---|---|
| `users` | User profiles + lifestyle settings |
| `goals` | User goals with metadata + fixed-timing fields |
| `schedule_templates` | Versioned weekly template containers |
| `time_blocks` | Repeating weekly blocks within a template |
| `daily_tasks` | Concrete per-day task instances |
| `habits` | Habit definitions with streak counters |

### Key Query Patterns

**Load today's data (scheduleStore.loadToday):**
```typescript
const [tasksRes, goalsRes, habitsRes] = await Promise.all([
  supabase.from('daily_tasks')
    .select('*')
    .eq('user_id', userId)
    .eq('date', todayDate)
    .order('order'),
  supabase.from('goals')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active'),
  supabase.from('habits')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true),
]);
```

**Update task status:**
```typescript
await supabase.from('daily_tasks')
  .update({ status, actual_minutes: actualMinutes, completed_at: new Date().toISOString() })
  .eq('id', taskId);
```

**Deactivate old template before inserting new one:**
```typescript
await supabase.from('schedule_templates')
  .update({ is_active: false })
  .eq('user_id', userId);

const { data: template } = await supabase.from('schedule_templates')
  .insert({ user_id: userId, generated_at: new Date().toISOString(), is_active: true, version: 1 })
  .select()
  .single();
```

**Batch insert time blocks:**
```typescript
await supabase.from('time_blocks').insert(
  weeklyBlocks.map(b => ({ ...b, template_id: template.id }))
);
```

**Batch insert daily tasks (first 7 days — enriched with goal metadata):**
```typescript
const tasksToInsert = first7Days.flatMap(day =>
  day.tasks.map(t => ({
    ...t,
    user_id: userId,
    date: day.date,
    goal_title: goals.find(g => g.id === t.goal_id)?.title,
    goal_category: goals.find(g => g.id === t.goal_id)?.category,
  }))
);
await supabase.from('daily_tasks').insert(tasksToInsert);
```

---

## Google Auth Integration

Implementation in [lib/googleAuth.ts](lib/googleAuth.ts).

### Web Flow

```typescript
if (Platform.OS === 'web') {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  return { error: error?.message ?? null };
}
```

Supabase redirects the browser to Google, then back to `window.location.origin`. The `detectSessionInUrl: true` client setting automatically picks up the token from the URL hash and sets the session.

### Native Flow (iOS & Android)

Native cannot do a browser redirect back into the app the same way. The flow uses `expo-web-browser` and a custom URI scheme:

```typescript
// 1. Build redirect URI using the app's custom scheme
const redirectTo = makeRedirectUri({ scheme: 'lockin', path: 'auth/callback' });

// 2. Get the OAuth URL from Supabase (but don't redirect yet)
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: { redirectTo, skipBrowserRedirect: true },
});

// 3. Open an in-app browser tab pointed at Google's OAuth page
const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

// 4. After Google redirects back to lockin://auth/callback,
//    the browser closes and result.url contains the tokens in the fragment
if (result.type !== 'success') return { error: null }; // cancelled

// 5. Parse tokens from URL fragment (#access_token=...&refresh_token=...)
const fragment = result.url.split('#')[1] ?? result.url.split('?')[1] ?? '';
const params = new URLSearchParams(fragment);
const accessToken = params.get('access_token');
const refreshToken = params.get('refresh_token');

// 6. Set the Supabase session manually
await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
```

**Requirements for native Google OAuth to work:**
- App scheme `lockin` registered in `app.json` under `scheme`
- Redirect URI `lockin://auth/callback` added as an allowed callback in Supabase dashboard → Auth → URL Configuration
- Google Cloud Console OAuth client ID for iOS/Android (or Web client if using Supabase's proxy)
- `WebBrowser.maybeCompleteAuthSession()` called at module level to dismiss the browser on iOS

**Full sequence diagram:**

```
User taps "Sign in with Google"
  │
  ▼
signInWithGoogle() called
  │
  ├─ [Web]──────────────────────────────────────────────────────────────────┐
  │   supabase.auth.signInWithOAuth({ provider: 'google' })                │
  │   → Browser navigates to Google sign-in page                           │
  │   → Google redirects to window.location.origin                         │
  │   → Supabase JS SDK reads #access_token from URL hash                  │
  │   → onAuthStateChange fires with SIGNED_IN event                       │
  └─────────────────────────────────────────────────────────────────────────┘
  │
  └─ [Native]───────────────────────────────────────────────────────────────┐
      makeRedirectUri() → "lockin://auth/callback"                         │
      supabase.auth.signInWithOAuth({ skipBrowserRedirect: true })         │
      → Returns Supabase's Google OAuth URL                                │
      WebBrowser.openAuthSessionAsync(oauthUrl, "lockin://auth/callback")  │
      → Opens in-app browser tab                                           │
      → User signs in on Google                                            │
      → Google redirects to lockin://auth/callback#access_token=...       │
      → Browser closes, result.url contains tokens                        │
      Parse access_token + refresh_token from URL fragment                 │
      supabase.auth.setSession({ access_token, refresh_token })            │
      → onAuthStateChange fires with SIGNED_IN event                       │
      Root layout: fetchUser(session.user.id)                              │
      → Redirect to /(tabs)/today                                          │
      └─────────────────────────────────────────────────────────────────────┘
```

---

## AI Integration (Claude)

All AI functions live in [lib/ai.ts](lib/ai.ts). They invoke Supabase Edge Functions which call the Claude API server-side.

### Edge Functions

| Function | Route | Purpose |
|---|---|---|
| `generate-schedule` | `/functions/v1/generate-schedule` | Generate weekly template + first 7 days of tasks + habits |
| `generate-goal-plan` | `/functions/v1/generate-goal-plan` | Generate markdown action plan for a single goal |
| `coaching-feedback` | `/functions/v1/coaching-feedback` | Weekly check-in reflection + adaptive advice |

### generate-schedule

Called during onboarding preview step and schedule rebuild.

**Request payload:**
```typescript
{
  goals: Array<{
    id: string;
    title: string;
    description: string;
    category: GoalCategory;
    horizon: GoalHorizon;
    target_date: string;
    success_criteria: string;
    baseline: string;
    weekly_hours_available: number;
    fixed_time_slot?: string;        // "07:00–08:00 every day" — only if fixed_timing=true
    approved_goal_plan?: string;     // Markdown plan — fed back for consistency
  }>;
  lifestyle: LifestyleInput;
  startDate: string;                 // ISO date, start of generation window
  routines?: string;                 // Natural language list of routines
}
```

**Response (from Edge Function):**
```typescript
{
  weeklyTemplate: Array<{
    day_of_week: number;
    blocks: Omit<TimeBlock, 'id' | 'template_id'>[];
  }>;
  first7Days: Array<{
    date: string;
    tasks: Omit<DailyTask, 'id' | 'user_id'>[];
  }>;
  habits: Array<{
    title: string;
    icon: string;
    target_frequency: 'daily' | 'weekly';
    linked_goal_id?: string;
  }>;
  rationale: string;
}
```

**Client-side processing after response:**
1. Flatten `weeklyTemplate` into `TimeBlock[]` with `day_of_week` attached
2. Map `first7Days` tasks to add `status: 'pending'` and `order` fallback
3. Batch insert into Supabase:
   - Deactivate old template → insert new `schedule_templates` row
   - Batch insert `time_blocks`
   - Batch insert `daily_tasks` with denormalized `goal_title` + `goal_category`
   - Upsert `habits`

### generate-goal-plan

Called from Goals screen when user clicks "Generate Plan" on a specific goal.

```typescript
export async function generateGoalPlan(
  goal: Goal,
  user: { wake_time?: string; sleep_time?: string; work_start?: string; work_end?: string },
  feedback?: string,    // Optional revision feedback
): Promise<string>     // Returns markdown
```

The plan is stored in `goals.plan_content` and displayed in a modal. Once the user taps "Approve", `goals.plan_approved = true`. Approved plans are then fed back to `generate-schedule` as `approved_goal_plan` so Claude can structure tasks that align with the approved plan.

### coaching-feedback

Called weekly or on-demand from analytics/settings.

```typescript
export async function getCoachingFeedback(
  score: number,             // User self-assessment 1-10
  reflection: string,        // User's free-form reflection text
  completionRate: number,    // 0.0 – 1.0
  goals: { title: string; progress: number }[],
): Promise<string>           // Returns markdown coaching response
```

### Error Handling in AI Calls

All Edge Function calls use a shared `extractFunctionError` helper that handles both `FunctionsHttpError` (HTTP-level errors) and `data.error` (application-level errors from the function body):

```typescript
async function extractFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => ({}));
    return body?.error ?? error.message;
  }
  return error instanceof Error ? error.message : 'Unknown error';
}
```

---

## Main Code Paths

### 1. App Cold Start

```
App launches
  → app/_layout.tsx mounts
  → SplashScreen.preventAutoHideAsync() (called in app.json or root layout)
  → supabase.auth.getSession() — reads from AsyncStorage/localStorage
  → If session exists:
      authStore.setSession(session)
      authStore.fetchUser(session.user.id)    ← SELECT from users table
      SplashScreen.hideAsync()
  → If no session:
      SplashScreen.hideAsync()
  → app/index.tsx evaluates:
      !session  → Redirect to /(auth)/login
      !user     → Spinner (fetchUser still running)
      user.onboarding_complete=false → Redirect to /(onboarding)/goals
      user.onboarding_complete=true  → Redirect to /(tabs)/today
```

### 2. Email/Password Register

```
Register form submit
  → react-hook-form validation (zod schema)
  → supabase.auth.signUp({ email, password, options: { data: { name } } })
  → If email confirmation required:
      Show "Check your email" banner
  → If auto-confirmed:
      onAuthStateChange fires with SIGNED_IN
      fetchUser() — user row may not exist yet
      Insert user row into users table (trigger or manual)
      Redirect to /(onboarding)/goals
```

### 3. Onboarding → Schedule Generation

```
(onboarding)/goals.tsx
  → User fills goal form (react-hook-form + zod)
  → onboardingStore.addGoal(goalData)
  → Navigate to /(onboarding)/lifestyle

(onboarding)/lifestyle.tsx
  → User fills lifestyle form
  → onboardingStore.setLifestyle(lifestyleData)
  → Navigate to /(onboarding)/preview

(onboarding)/preview.tsx
  → Show loading state
  → lib/ai.ts generateSchedule(goals, lifestyle, today)
      → POST supabase.functions.invoke('generate-schedule', payload)
      → Edge Function calls Claude API
      → Response: { weeklyBlocks, first7Days, habits, rationale }
  → Save everything to Supabase in sequence:
      1. INSERT INTO goals (one per goal)
      2. UPDATE users SET lifestyle fields + onboarding_complete=true
      3. UPDATE schedule_templates SET is_active=false (deactivate old)
      4. INSERT INTO schedule_templates (new active template)
      5. INSERT INTO time_blocks (batch — all weekly blocks)
      6. INSERT INTO daily_tasks (batch — first 7 days, enriched)
      7. INSERT INTO habits (batch)
  → onboardingStore.reset()
  → router.replace('/(tabs)/today')
```

### 4. Today Screen — Task Completion

```
(tabs)/today.tsx mounts
  → scheduleStore.loadToday(userId)
      → Parallel Supabase queries:
          daily_tasks WHERE date=today
          goals WHERE status=active
          habits WHERE is_active=true
      → Store updated

  User taps task
  → scheduleStore.updateTaskStatus(taskId, 'done')
      → Optimistic: update store immediately
      → Async: UPDATE daily_tasks SET status='done', completed_at=NOW()
  → Progress ring re-renders with new completion %
  → If all tasks done → show celebration state
```

### 5. Goals Screen — Plan Generation

```
(tabs)/goals.tsx
  → Goals list from scheduleStore.goals
  → User taps "Generate Plan" on a goal
  → Show plan modal (loading state)
  → lib/ai.ts generateGoalPlan(goal, user)
      → POST to generate-goal-plan Edge Function
      → Returns markdown string
  → Display markdown in scrollable modal
  → User can:
      "Regenerate" with feedback → re-call generateGoalPlan(goal, user, feedbackText)
      "Approve" → scheduleStore.updateGoal(goalId, { plan_content, plan_approved: true })
```

### 6. Schedule Rebuild

```
(tabs)/goals.tsx or rebuild.tsx
  → scheduleStore.regenerateSchedule(userId, lifestyle)
      → Fetch active goals from store
      → Call generateSchedule(goals, lifestyle, today)
          → Edge Function → Claude → structured response
      → DELETE daily_tasks WHERE date >= today AND user_id = userId
      → Deactivate old schedule_templates
      → INSERT new schedule_template + time_blocks + daily_tasks
      → Reload: scheduleStore.loadToday(userId)
```

---

## Key Code Workflows

### Fixed-Timing Goal Workflow

Goals can be "locked" to a daily time slot (e.g., "Run every day 7:00–8:00"):

**1. Setting the fixed slot (Goals form):**
```typescript
// goals form fields
const { register } = useForm<GoalInput>();
// fixed_timing: boolean toggle
// fixed_start_time: TextInput (react-native) "HH:MM"
// fixed_end_time: TextInput (react-native) "HH:MM"
```

**2. Sending to AI:**
```typescript
// lib/ai.ts — payload construction
...(g.fixed_timing && g.fixed_start_time && g.fixed_end_time ? {
  fixed_time_slot: `${g.fixed_start_time}–${g.fixed_end_time} every day`,
} : {})
```

**3. Rendering in schedule:**
```typescript
// app/(tabs)/schedule.tsx
// Build a map: goalId → { start_time, end_time }
const fixedGoalMap = goals.reduce((acc, g) => {
  if (g.fixed_timing && g.fixed_start_time && g.fixed_end_time) {
    acc[g.id] = { start_time: g.fixed_start_time, end_time: g.fixed_end_time };
  }
  return acc;
}, {} as Record<string, { start_time: string; end_time: string }>);

// Override task times before rendering
const displayTask = task.goal_id && fixedGoalMap[task.goal_id]
  ? { ...task, ...fixedGoalMap[task.goal_id] }
  : task;
```

### Sleep Spanning Midnight

User settings where `sleep_time > wake_time` (e.g., sleep at 23:00, wake at 06:00) require splitting the sleep block:

```typescript
// In schedule.tsx — profile blocks generation
if (user.sleep_time > user.wake_time) {
  // Two segments: sleep_time → '24:00' and '00:00' → wake_time
  profileBlocks.push(
    { title: 'Sleep', type: 'sleep', start_time: user.sleep_time, end_time: '24:00' },
    { title: 'Sleep', type: 'sleep', start_time: '00:00', end_time: user.wake_time },
  );
} else {
  profileBlocks.push(
    { title: 'Sleep', type: 'sleep', start_time: user.sleep_time, end_time: user.wake_time }
  );
}
```

### Timeline Positioning

The schedule timeline uses absolute positioning with a fixed pixel-per-minute ratio:

```typescript
const HOUR_H = 64;        // pixels per hour
const PMIN = HOUR_H / 60; // pixels per minute = 64/60 ≈ 1.067

function timeToY(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h * 60 + m) * PMIN;
}

function durationToPx(start: string, end: string): number {
  return (timeToMins(end) - timeToMins(start)) * PMIN;
}

// Applied to each block/task:
<View style={{
  position: 'absolute',
  top: timeToY(block.start_time),
  height: durationToPx(block.start_time, block.end_time),
  // ...
}} />
```

---

## Component Architecture

### Design System ([components/ui/](components/ui/))

**Button** — variants: `primary`, `secondary`, `ghost`, `danger`. Sizes: `sm`, `md`, `lg`. Loading state with spinner.

**Input** — labeled `TextInput` with error message below. Dark border highlights red on error.

**Card** — dark `View` wrapper (`#1a1a24` background, `#2a2a3a` border) with configurable padding.

**ProgressRing** — SVG `Circle` with `strokeDashoffset` calculated from percentage. Shows % text in center with optional label.

### TaskCard ([components/schedule/TaskCard.tsx](components/schedule/TaskCard.tsx))

Renders a single task row in schedule/today views:
- Checkbox (filled on `status === 'done'`)
- Title (strikethrough when done)
- Start time label
- Duration: computed from `start_time`/`end_time` when both present, else falls back to `estimated_minutes`
- Goal title pill (color-coded by `goal_category`)
- Category accent color on left border

### StepHeader ([components/onboarding/StepHeader.tsx](components/onboarding/StepHeader.tsx))

Onboarding step indicator: step number badge + title + progress dots.

---

## Schedule Screen Architecture

The schedule screen ([app/(tabs)/schedule.tsx](app/(tabs)/schedule.tsx)) has two views:

### Timeline View

- 24-hour vertical scroll view
- Hour labels at left (0–23)
- Grid lines every hour
- **Layer 1 (zIndex 1):** Profile blocks — work, sleep, meals — generated client-side from `user` settings. Never rely on AI for these.
- **Layer 2 (zIndex 2):** `TimeBlock` records from active `schedule_template` (goal task blocks, habit blocks, etc.)
- **Layer 3 (zIndex 3):** `DailyTask` records for selected date
- **Now line:** Red horizontal line at current time, rendered only when `selectedDate === today`

### Agenda View

Compact sorted list of all blocks and tasks for the selected day. Only occupied time slots shown. Tapping tasks toggles completion (same as today screen).

### Profile Blocks vs DB Blocks

Profile blocks (work, sleep, commute) are computed from `authStore.user` settings on every render — they are never stored in the DB or generated by the AI. This ensures they always reflect current user settings without a DB round-trip.

DB `goal_task` blocks (type `goal_task`) in `time_blocks` are skipped from the schedule overlay — their corresponding `daily_tasks` are shown instead, since tasks are the actual granular breakdown.

---

## Environment & Configuration

### Environment Variables (.env.local)

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
EXPO_PUBLIC_CLAUDE_API_KEY=<claude-key>   # Used only in Edge Functions, not client
```

`EXPO_PUBLIC_` prefix exposes variables to the client bundle. The Claude API key is used server-side in Edge Functions and should not be in this file unless consumed only by Edge Functions (which have their own env config in the Supabase dashboard).

### app.json (Key Config)

```json
{
  "expo": {
    "scheme": "lockin",           // Custom URI scheme for OAuth: lockin://
    "ios": { "bundleIdentifier": "com.lockin.app" },
    "android": { "package": "com.lockin.app" },
    "plugins": ["expo-router", "expo-notifications"]
  }
}
```

The `scheme: "lockin"` is required for the native Google OAuth redirect (`lockin://auth/callback`).

### TypeScript Path Alias

```json
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": { "@/*": ["./*"] }
  }
}
```

All imports use `@/lib/supabase`, `@/store/authStore`, etc.

---

## Implementation Phases

| Phase | Status | Scope |
|---|---|---|
| **1 — Foundation/MVP** | In progress | Auth, onboarding wizard, AI schedule gen, Today dashboard |
| **2 — Engagement** | Planned | Goals management, calendar view, habits/streaks, analytics, notifications |
| **3 — AI Coaching** | Planned | Weekly check-in, adaptive schedule, rescue mode, drag-drop |
| **4 — Launch** | Planned | App Store submission, Vercel web deploy, Sentry, PostHog |
