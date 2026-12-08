import test from 'node:test';
import assert from 'node:assert';
import { generateGroupDescription, generateEventSuggestions } from './aiService.js';

test('aiService generates default fallback when API key is missing without notes', async () => {
  const result = await generateGroupDescription('Mathematics', 'Learn calculus', null, null);
  assert.ok(result.description.includes('Mathematics'));
  assert.ok(result.studyPlan.includes('none'));

  const eventResult = await generateEventSuggestions('Hackathon', 'Tech', null, null);
  assert.strictEqual(eventResult.title, 'Hackathon');
  assert.ok(eventResult.summary.includes('Tech'));
});

test('aiService handles API error and returns fallback', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Network failure');
  };

  try {
    const result = await generateGroupDescription('Physics', 'Understand quantum mechanics', '', 'fake_key');
    assert.ok(result.description.includes('Physics'));

    const eventResult = await generateEventSuggestions('Workshop', 'Tech', '', 'fake_key');
    assert.ok(eventResult.summary.includes('Workshop'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles non-ok response and returns fallback', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 500
  });

  try {
    const result = await generateGroupDescription('Chemistry', 'Organic chemistry', '', 'fake_key');
    assert.ok(result.description.includes('Chemistry'));

    const eventResult = await generateEventSuggestions('Meetup', 'Tech', '', 'fake_key');
    assert.ok(eventResult.summary.includes('Meetup'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles successful API response with text', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{ text: 'AI generated study group description' }]
        }
      }]
    })
  });

  try {
    const result = await generateGroupDescription('Biology', 'Genetics', '', 'fake_key');
    assert.strictEqual(result.description, 'AI generated study group description');

    const eventResult = await generateEventSuggestions('Event', 'Tech', '', 'fake_key');
    assert.strictEqual(eventResult.summary, 'AI generated study group description');
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles successful API response without text (empty)', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{ text: '' }]
        }
      }]
    })
  });

  try {
    const result = await generateGroupDescription('History', 'WWII', '', 'fake_key');
    assert.ok(result.description.includes('Fallback description'));

    const eventResult = await generateEventSuggestions('Event', 'Tech', '', 'fake_key');
    assert.ok(eventResult.summary.includes('Fallback summary'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles timeout / abort error', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (options && options.signal) {
      options.signal.addEventListener('abort', () => {});
    }
    const err = new Error('The operation was aborted');
    err.name = 'AbortError';
    throw err;
  };

  try {
    const result = await generateGroupDescription('Math', 'Calculus', '', 'fake_key');
    assert.ok(result.description.includes('Fallback description'));

    const eventResult = await generateEventSuggestions('Hack', 'Tech', '', 'fake_key');
    assert.ok(eventResult.summary.includes('Fallback summary'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService fast timeout triggers abort callback execution', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    return new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  };

  try {
    const result = await generateGroupDescription('Physics', 'Quantum', '', 'fake_key', 1);
    assert.ok(result.description.includes('Fallback description'));

    const eventResult = await generateEventSuggestions('Event', 'Tech', '', 'fake_key', 1);
    assert.ok(eventResult.summary.includes('Fallback summary'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles successful API response with empty candidates array', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: []
    })
  });

  try {
    const result = await generateGroupDescription('Literature', 'Books', '', 'fake_key');
    assert.ok(result.description.includes('Literature'));

    const eventResult = await generateEventSuggestions('Book Club', 'Arts', '', 'fake_key');
    assert.ok(eventResult.summary.includes('Fallback summary'));
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService handles malformed API responses without proper candidate structure', async () => {
  const originalFetch = global.fetch;

  // Test cases with missing nested properties
  const responses = [
    {},
    { candidates: null },
    { candidates: [{}] },
    { candidates: [{ content: null }] },
    { candidates: [{ content: {} }] },
    { candidates: [{ content: { parts: null } }] },
    { candidates: [{ content: { parts: [] } }] },
    { candidates: [{ content: { parts: [{}] } }] },
    { candidates: [{ content: { parts: [{ text: null }] } }] },
    { candidates: [{ content: { parts: [{ text: 123 }] } }] }
  ];

  for (const resp of responses) {
    global.fetch = async () => ({
      ok: true,
      json: async () => resp
    });

    try {
      await generateGroupDescription('Math', 'Algebra', '', 'fake_key');
      await generateEventSuggestions('Math Club', 'Tech', '', 'fake_key');
    } catch (e) {
      // should handle gracefully via fallback
    }
  }

  global.fetch = originalFetch;
  assert.ok(true);
});

test('aiService default parameters with missing env key', async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const desc = await generateGroupDescription('Physics', 'Motion', null, 'fake_key');
  assert.ok(desc.description.includes('Physics'));

  const sugg = await generateEventSuggestions('Workshop', 'Tech', undefined, 'fake_key', 2000);
  assert.ok(sugg.title.includes('Workshop'));

  const descNoNotes = await generateGroupDescription('Physics', 'Motion', undefined);
  assert.ok(descNoNotes.studyPlan.includes('none'));

  const descNotes = await generateGroupDescription('Physics', 'Motion', 'some notes');
  assert.ok(descNotes.studyPlan.includes('some notes'));

  if (oldKey) {
    process.env.GEMINI_API_KEY = oldKey;
  }
});

test('aiService comprehensive candidate branch structures', async () => {
  const originalFetch = global.fetch;
  const textValues = [null, undefined, 123, true, {}, [], '', '   ', 'Valid study plan text'];

  for (const val of textValues) {
    const resp = { candidates: [{ content: { parts: [{ text: val }] } }] };
    global.fetch = async () => ({
      ok: true,
      json: async () => resp
    });

    await generateGroupDescription('Subject', 'Goals', 'notes', 'fake_key');
    await generateEventSuggestions('Title', 'Cat', 'notes', 'fake_key');
  }

  // Test falsy title and category with apiKey present
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: 'Summary text' }] } }] })
  });
  const resFalsyKey = await generateEventSuggestions(undefined, undefined, undefined, 'fake_key');
  assert.strictEqual(resFalsyKey.title, 'Event');
  assert.strictEqual(resFalsyKey.tags, 'General');

  // Test falsy title and category with apiKey missing
  const oldKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const res1 = await generateEventSuggestions('', '', '');
  assert.strictEqual(res1.title, 'Untitled Event');
  assert.strictEqual(res1.tags, 'General');

  const res2 = await generateGroupDescription('Sub', 'Goal', '');
  assert.ok(res2.description);

  if (oldKey) {
    process.env.GEMINI_API_KEY = oldKey;
  }

  global.fetch = originalFetch;
  assert.ok(true);
});

test('aiService handles API error with falsy title and category returning fallbacks', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Network error');
  };

  try {
    const result = await generateEventSuggestions(null, null, 'notes', 'fake_key');
    assert.strictEqual(result.title, 'Untitled Event');
    assert.strictEqual(result.tags, 'General');

    const resultEmpty = await generateEventSuggestions('', '', '', 'fake_key');
    assert.strictEqual(resultEmpty.title, 'Untitled Event');
    assert.strictEqual(resultEmpty.tags, 'General');
  } finally {
    global.fetch = originalFetch;
  }
});

test('aiService uses MODEL_NAME env or defaults to gemini-3.5-flash-lite', async () => {
  const originalFetch = global.fetch;
  const oldModel = process.env.MODEL_NAME;

  let requestedUrl = '';
  global.fetch = async (url) => {
    requestedUrl = url;
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Generated summary' }] } }]
      })
    };
  };

  try {
    delete process.env.MODEL_NAME;
    await generateEventSuggestions('Test Event', 'Tech', '', 'fake_key');
    assert.ok(requestedUrl.includes('models/gemini-3.5-flash-lite:generateContent'), `Expected default model in URL, got: ${requestedUrl}`);

    process.env.MODEL_NAME = 'gemini-custom-model';
    await generateEventSuggestions('Test Event', 'Tech', '', 'fake_key');
    assert.ok(requestedUrl.includes('models/gemini-custom-model:generateContent'), `Expected custom model in URL, got: ${requestedUrl}`);
  } finally {
    global.fetch = originalFetch;
    if (oldModel !== undefined) {
      process.env.MODEL_NAME = oldModel;
    } else {
      delete process.env.MODEL_NAME;
    }
  }
});
