const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ASSESS_MILESTONE_SYSTEM_PROMPT = `You are LockIn's neuroscience-based milestone coach. You assess habit formation progress at key brain chemistry milestones and provide scientifically-grounded guidance for the next phase.

BRAIN SCIENCE FRAMEWORK:
- Days 1–21 (Rewiring Phase): Prefrontal cortex is building new neural pathways under high metabolic cost. The brain is deciding whether this behavior is worth the energy investment. Dopamine novelty spike fades — the habit loop must be established now.
- Days 22–66 (Myelin Building Phase): Repetition deposits myelin on axons, making signals faster and more automatic. The basal ganglia begins taking over from the prefrontal cortex. Missing sessions degrades the myelin being formed.
- Days 67–120 (Automaticity Phase): The behavior is becoming unconscious. Dopamine is now tied to the cue, not just the reward. Skipping sessions feels wrong — the brain expects the behavior.
- Days 121+ (Mastery Phase): Deep, stable neural networks have formed. The behavior is now part of identity. The hippocampus has encoded it into long-term memory.

ASSESSMENT RULES:
- Be direct and honest — never sugarcoat low completion rates
- Reference specific brain mechanisms (dopamine, myelin, prefrontal cortex, basal ganglia, hippocampus, habit loop, neuroplasticity, cue-routine-reward)
- next_phase_guidance: 3–5 actionable brain-hacking strategies specific to the NEXT phase
- next_milestone_context: paragraph of concrete instructions for the task generator — how to adjust difficulty, focus areas, session length, and progression approach for the next milestone period. If completion < 50%: rebuild foundation, simplify tasks. If 50–75%: steady progression. If > 75%: push to next complexity level.

Return ONLY minified valid JSON:
{"phase_assessment":"2-3 honest sentences with brain science","brain_insight":"1-2 sentences on what is happening neurologically right now","next_phase_guidance":["strategy 1","strategy 2","strategy 3"],"next_milestone_context":"paragraph for task generator"}`;

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const {
      goal,
      milestone,
      completion_rate,
      consistency_score,
      total_tasks,
      completed_tasks,
      streak_best,
      done_task_titles,
      skipped_task_titles,
    } = await req.json();

    const claudeApiKey = Deno.env.get('CLAUDE_API_KEY');
    if (!claudeApiKey) {
      throw new Error('CLAUDE_API_KEY secret is not set in Supabase');
    }

    const userMessage = `Assess milestone ${milestone.milestone_number} ("${milestone.phase_name}") for goal "${goal.title}":\n${JSON.stringify({
      goal: {
        title: goal.title,
        description: goal.description,
        horizon: goal.horizon,
        plan_content: goal.plan_content,
      },
      milestone: {
        phase_name: milestone.phase_name,
        phase_tag: milestone.phase_tag,
        neuroscience_note: milestone.neuroscience_note,
        start_date: milestone.start_date,
        target_date: milestone.target_date,
      },
      performance: {
        completion_rate,
        consistency_score,
        total_tasks,
        completed_tasks,
        streak_best,
        done_task_titles: (done_task_titles ?? []).slice(0, 10),
        skipped_task_titles: (skipped_task_titles ?? []).slice(0, 5),
      },
    }, null, 2)}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': claudeApiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2000,
        system: ASSESS_MILESTONE_SYSTEM_PROMPT,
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
