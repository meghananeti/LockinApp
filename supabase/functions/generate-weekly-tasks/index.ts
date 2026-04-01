const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const WEEKLY_TASKS_SYSTEM_PROMPT = `You are LockIn's weekly task materializer. Generate specific daily tasks for ONE week, derived from pre-approved goal plans.

RULES:
- Read approved_goal_plan for each goal — extract work appropriate for week_number of the goal horizon
- Do NOT redesign the plan. Follow it faithfully and progressively
- Use previous_week_completion per goal to adapt: if completion_rate < 0.6, make tasks slightly shorter or revisit missed concepts; if > 0.9, progress confidently to next stage
- Use all_completed_titles as context for what has been covered so far — but let the approved_goal_plan be the authority on repetition:
  * RECURRING activities (runs, reading sessions, practice drills, meditation, workouts): REPEAT them as the plan dictates, but evolve the parameters (longer duration, higher intensity, next chapter/page range, harder difficulty) — never flat-repeat with identical parameters
  * ONE-TIME milestones (learn a concept, build a feature, complete a module, finish a book chapter): do NOT repeat if already in all_completed_titles, move forward in the plan instead
- Place tasks in free time: after wake_time, before sleep_time, outside work hours (work_start–work_end on work_days)
- Each task: title ≤40 chars, description ≤60 chars, goal_id (uuid string), start_time (HH:MM), estimated_minutes (30–90), order (int starting at 1)
- Max 5 goal tasks total per day, spread across the week
- Return tasks for EACH of the 7 dates in the dates array
- If milestone_context is provided, use it to calibrate difficulty, focus, and task complexity for this week

Return ONLY minified valid JSON — no markdown, no whitespace:
{"days":[{"date":"YYYY-MM-DD","tasks":[{"title":"...","description":"...","goal_id":"uuid","start_time":"HH:MM","estimated_minutes":45,"order":1}]}]}`;

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { goals, lifestyle, dates, week_number, previous_week_completion, milestone_context } = await req.json();

    const claudeApiKey = Deno.env.get('CLAUDE_API_KEY');
    if (!claudeApiKey) {
      throw new Error('CLAUDE_API_KEY secret is not set in Supabase');
    }

    const userMessage = `Generate tasks for week ${week_number}:\n${JSON.stringify({ goals, lifestyle, dates, previous_week_completion, ...(milestone_context ? { milestone_context } : {}) }, null, 2)}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': claudeApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4000,
        system: WEEKLY_TASKS_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: userMessage,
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

    // Strip markdown fences if present
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsed = JSON.parse(cleaned);

    return new Response(JSON.stringify(parsed), {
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
