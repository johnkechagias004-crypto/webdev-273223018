export async function generateGroupDescription(subject, goals, notes, apiKey = process.env.GEMINI_API_KEY, timeout = 15000) {
  if (!apiKey) {
    return {
      description: `Default study group for ${subject}: ${goals}. (Generated via fallback heuristic)`,
      studyPlan: `1. Review notes: ${notes || 'none'}\n2. Weekly sessions`
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const model = process.env.MODEL_NAME || 'gemini-3.5-flash-lite';
    const prompt = `Suggest a study group description and study plan for subject: ${subject}, goals: ${goals}, notes: ${notes}`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error('Model provider error');
    }

    const data = await response.json();
    const text = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] ? data.candidates[0].content.parts[0].text : '';
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Invalid model output');
    }
    return {
      description: text.trim(),
      studyPlan: 'Default study plan'
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('AI group description generation failed:', err.message);
    return {
      description: `Fallback description for ${subject} - ${goals}. AI assistance unavailable.`,
      studyPlan: `Default fallback study plan. Manual input allowed.`
    };
  }
}

export async function generateEventSuggestions(title, category, notes, apiKey = process.env.GEMINI_API_KEY, timeout = 15000) {
  if (!apiKey) {
    return {
      title: title || 'Untitled Event',
      summary: `Fallback summary for ${category || title || 'Event'}: ${notes || 'none'}`,
      tags: category || 'General'
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const model = process.env.MODEL_NAME || 'gemini-3.5-flash-lite';
    const prompt = `Suggest an event title, a short summary of exactly 2 sentences, and 3-5 relevant tags for category: ${category}, original title: ${title}, notes: ${notes}. Return response as structured JSON with keys: "title" (string), "summary" (string of 2 sentences), and "tags" (array of 3-5 strings or comma-separated string).`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json'
        }
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error('Model provider error');
    }

    const data = await response.json();
    let text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Invalid model output');
    }

    text = text.trim();
    let parsed = null;
    const isJsonAttempt = text.startsWith('{') || text.startsWith('```');

    try {
      let cleanText = text;
      if (cleanText.startsWith('```json')) {
        cleanText = cleanText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanText.startsWith('```')) {
        cleanText = cleanText.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      parsed = JSON.parse(cleanText);
    } catch (e) {
      parsed = null;
    }

    let resTitle = title || 'Event';
    let resSummary = text;
    let resTags = category || 'General';

    if (parsed && typeof parsed === 'object') {
      resTitle = (typeof parsed.title === 'string' && parsed.title.trim().length > 0)
        ? parsed.title.trim()
        : (title || 'Event');

      resSummary = (typeof parsed.summary === 'string' && parsed.summary.trim().length > 0)
        ? parsed.summary.trim()
        : `Fallback summary for ${title || category || 'Event'} - AI service output summary missing or invalid.`;

      if (parsed.tags) {
        if (Array.isArray(parsed.tags)) {
          const validTags = parsed.tags.filter(t => typeof t === 'string' && t.trim().length > 0).map(t => t.trim());
          if (validTags.length > 0) {
            resTags = validTags.join(', ');
          }
        } else if (typeof parsed.tags === 'string' && parsed.tags.trim().length > 0) {
          resTags = parsed.tags.trim();
        }
      }
    } else if (isJsonAttempt) {
      // Never display raw or incomplete JSON as summary when JSON parsing fails
      resSummary = `Fallback summary for ${title || category || 'Event'} - AI service output parsing failed.`;
    }

    return {
      title: resTitle,
      summary: resSummary,
      tags: resTags
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('AI event suggestions generation failed:', err.message);
    return {
      title: title || 'Untitled Event',
      summary: `Fallback summary for ${title || category || 'Event'} - AI service unavailable or timed out.`,
      tags: category || 'General'
    };
  }
}
