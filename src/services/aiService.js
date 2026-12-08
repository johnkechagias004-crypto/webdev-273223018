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
      summary: `Fallback summary for ${category}: ${notes || 'none'}`,
      tags: category || 'General'
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const model = process.env.MODEL_NAME || 'gemini-3.5-flash-lite';
    const prompt = `Suggest an event title, summary and tags for category: ${category}, original title: ${title}, notes: ${notes}`;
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
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Invalid model output');
    }

    return {
      title: title || 'Event',
      summary: text.trim(),
      tags: category || 'General'
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('AI event suggestions generation failed:', err.message);
    return {
      title: title || 'Untitled Event',
      summary: `Fallback summary for ${title} - AI service unavailable or timed out.`,
      tags: category || 'General'
    };
  }
}
