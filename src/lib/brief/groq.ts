import type { BriefPayload } from '../hydraulics/types';

export const GROQ_SYSTEM_PROMPT =
  'You write operations briefings for a municipal water utility. Use ONLY numbers that appear verbatim in the JSON payload. Never invent numbers, node IDs, or facts. Output 120 to 160 words of plain text with no headings: one sentence on the situation, then up to three numbered actions, then one line on confidence. Call out any closed valves and isolated nodes by ID. Put each numbered action (1., 2., 3.) on its own new line and never write any numbers other than verbatim JSON values.';

/**
 * Calls Groq chat completions with an AbortController timeout.
 */
export async function callGroq(
  payload: BriefPayload,
  opts: { apiKey: string; model: string; timeoutMs: number }
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);

  try {
    const bodyPayload: Record<string, unknown> = {
      model: opts.model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: GROQ_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify(payload) },
      ],
    };

    if (opts.model.startsWith('openai/gpt-oss-')) {
      bodyPayload.reasoning_effort = 'low';
    }

    const response = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      let detail = '';
      try {
        const errText = await response.text();
        try {
          const parsed = JSON.parse(errText) as { error?: { message?: string } };
          detail = parsed.error?.message || errText;
        } catch {
          detail = errText;
        }
      } catch {
        detail = response.statusText;
      }
      const suffix = detail ? `: ${detail.trim()}` : '';
      throw new Error(`Groq API error (${response.status})${suffix}`);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Empty response from Groq API');
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}
