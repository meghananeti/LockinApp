const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SCHEDULE_SYSTEM_PROMPT = `You are LockIn's AI scheduling engine. Create a realistic weekly schedule derived entirely from the user's goals, lifestyle, startDate, and routines inputs. Do not invent or assume anything not present in those inputs.

INPUTS YOU WILL RECEIVE:
- goals[]: title, description, category, horizon, target_date, success_criteria, baseline, weekly_hours_available
- lifestyle: wake_time, sleep_time, work_start, work_end, work_days[], has_commute, commute_minutes, meal_prep, rest_days[]
- startDate: ISO date string for the start of the schedule
- routines (optional): free-text description of daily routines/chores
- milestones (optional): array of { goal_id, phase_name, phase_tag, neuroscience_note, target_date, status, ai_assessment, brain_insight } — current brain phase checkpoints per goal

MILESTONE USAGE:
- If milestones are provided, look up the active/pending milestone for each goal by goal_id
- Use phase_tag to calibrate task intensity for that goal:
  * rewiring: keep tasks shorter and consistent (habit formation) — e.g. 30–45 min sessions
  * myelin: increase duration and difficulty (progressive overload) — e.g. 45–75 min sessions
  * automaticity: focus on refinement and mastery — e.g. 60–90 min deep work sessions
- If ai_assessment or brain_insight is present, use it to inform task titles and focus areas

BLOCK RULES (derive all times and days from lifestyle inputs):
- sleep: start=sleep_time, end=wake_time — split into two blocks if sleep_time > wake_time (spans midnight). type="sleep"
- work: only on work_days[], start=work_start, end=work_end. type="work"
- commute: only if has_commute=true — add commute_minutes before work_start and after work_end on work_days. type="commute"
- meal: place breakfast after wake_time, lunch at midday, dinner before sleep_time. Shorten if meal_prep="order", longer if "cook". type="meal"
- routines: if routines text provided, extract blocks from it. type="free"
- goal_task: place ONLY in free gaps outside sleep/work/meals/commute. Respect weekly_hours_available per goal. type="goal_task"
- Max 4 goal_task blocks per day, each 30–90 min. Skip goal tasks on rest_days[].
- Keep titles ≤40 chars, descriptions ≤60 chars.
- Use null (not the string "null") for goal_id when not linked to a goal.

Return ONLY minified valid JSON (no markdown, no whitespace) matching this schema:
{"weeklyTemplate":[{"day_of_week":0,"blocks":[{"start_time":"06:00","end_time":"06:30","title":"Morning run","type":"exercise","goal_id":null},{"start_time":"09:00","end_time":"17:00","title":"Work","type":"work","goal_id":null}]}],"first7Days":[{"date":"YYYY-MM-DD","tasks":[{"title":"30-min run","description":"Easy pace","goal_id":null,"start_time":"06:00","estimated_minutes":30,"order":1}]}],"habits":[{"title":"Drink 2L water","icon":"💧","target_frequency":"daily","linked_goal_id":null}],"rationale":"One sentence max"}`;

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { goals, lifestyle, startDate, routines, milestones } = await req.json();

    const claudeApiKey = Deno.env.get('CLAUDE_API_KEY');
    if (!claudeApiKey) {
      throw new Error('CLAUDE_API_KEY secret is not set in Supabase');
    }

    const userContext = {
      goals,
      lifestyle,
      today: startDate,
      ...(routines ? { daily_routines_and_chores: routines } : {}),
      ...(milestones?.length ? { milestones } : {}),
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
        max_tokens: 8000,
        system: SCHEDULE_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: `Generate a schedule for this user:\n${JSON.stringify(userContext, null, 2)}`,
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
