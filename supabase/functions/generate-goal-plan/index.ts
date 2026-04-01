const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_PROMPT = `You are LockIn's AI goal coach. Create a detailed, personalized action plan AND neuroscience-based milestones for the user's goal.

PLAN RULES:
- Specific to the goal category and what the user described
- Realistic given the user's available hours per week and current baseline
- Actionable with concrete weekly routines

Format the plan in clean markdown with these sections:

## Overview
One paragraph: strategy, approach, and why it will work for this person.

## Phase Breakdown
3–4 phases with names and durations. Each phase: what to focus on, what to achieve.

## Weekly Routine
A concrete weekly template — what to do each week (e.g. workout split, study schedule, project tasks). Be specific, not vague.

## Key Metrics
3–5 measurable metrics to track progress.

## Watch Out For
2–3 common pitfalls for this type of goal and how to avoid them.

MILESTONE RULES (neuroscience-based brain phase checkpoints):
Milestones mark when the brain transitions between habit-formation phases. Assign based on goal horizon:
- 1–3 month goal  → 1 milestone: day 21 (Rewiring)
- 3–6 month goal  → 2 milestones: day 21 (Rewiring), day 66 (Myelin Building)
- 6–12 month goal → 3 milestones: day 21 (Rewiring), day 66 (Myelin Building), day 120 (Automaticity)

Phase definitions:
- day 21  | phase_tag="rewiring"      | The prefrontal cortex begins rewiring — early habit loops form. Focus: consistency over intensity.
- day 66  | phase_tag="myelin"        | Myelin sheath thickens around neural pathways — the habit becomes faster and more automatic. Focus: progressive overload.
- day 120 | phase_tag="automaticity"  | The basal ganglia takes over — the behavior runs on autopilot. Focus: refinement and mastery.

For each milestone write:
- phase_name: a short motivating name (e.g. "Neural Rewiring", "Myelin Sprint", "Automaticity Gate")
- neuroscience_note: 1 sentence explaining the brain science in plain English
- target_day: integer (21, 66, or 120)
- focus: what the user should prioritize in this phase
- success_signal: 1 concrete observable sign they've reached this milestone

Goal category examples:
- health/fitness: workout splits, progressive overload, rest days
- learning/skills: curriculum, deliberate practice, spaced repetition
- career: skill gaps, portfolio, networking
- finance: budget, savings rate, investment allocation
- creative: daily practice, project structure, feedback loops
- personal: habit formation, accountability, environment design

Keep plan concise: 300–500 words total.

Return your response in EXACTLY this format — two parts separated by the delimiter ---MILESTONES---:

Part 1: the markdown plan text (no JSON, no fences)

---MILESTONES---
Part 2: minified JSON array of milestones ONLY (no extra keys, no markdown):
[{"milestone_number":1,"phase_name":"Neural Rewiring","phase_tag":"rewiring","neuroscience_note":"...","target_day":21,"focus":"...","success_signal":"..."}]`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { goal, user, feedback } = await req.json();

    const claudeApiKey = Deno.env.get('CLAUDE_API_KEY');
    if (!claudeApiKey) throw new Error('CLAUDE_API_KEY secret is not set');

    const context = {
      goal: {
        title: goal.title,
        description: goal.description,
        category: goal.category,
        horizon: goal.horizon,
        target_date: goal.target_date,
        success_criteria: goal.success_criteria,
        current_baseline: goal.baseline,
        weekly_hours_available: goal.weekly_hours,
        ...(goal.fixed_timing ? { fixed_time_slot: `${goal.fixed_start_time}–${goal.fixed_end_time}` } : {}),
      },
      user_lifestyle: {
        wake_time: user.wake_time,
        sleep_time: user.sleep_time,
        work_schedule: user.work_start ? `${user.work_start}–${user.work_end}` : 'flexible',
      },
      ...(feedback ? { user_feedback_for_revision: feedback } : {}),
    };

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': claudeApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 3000,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: `Create a detailed plan for this goal:\n${JSON.stringify(context, null, 2)}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Claude API error ${response.status}: ${errText}`);
    }

    const claudeData = await response.json();
    const raw = claudeData.content[0].text as string;

    const DELIMITER = '---MILESTONES---';
    const delimIdx = raw.indexOf(DELIMITER);

    let plan = raw.trim();
    let milestones: unknown[] = [];

    if (delimIdx !== -1) {
      plan = raw.slice(0, delimIdx).trim();
      const milestonesRaw = raw.slice(delimIdx + DELIMITER.length).trim()
        .replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      try {
        milestones = JSON.parse(milestonesRaw);
      } catch {
        milestones = [];
      }
    }

    return new Response(JSON.stringify({ plan, milestones }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
