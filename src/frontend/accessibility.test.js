import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('R4 (Frontend Accessibility): Event and club action buttons have descriptive accessible names (aria-label)', () => {
  const appCode = readFileSync(join(import.meta.dirname, 'App.jsx'), 'utf8');

  // Verify that buttons rendering "View Details" or action links have aria-label attributes
  const viewDetailsCount = (appCode.match(/>View Details<\/button>/g) || []).length;
  const ariaLabelCount = (appCode.match(/aria-label=/g) || []).length;

  assert.strictEqual(
    viewDetailsCount > 0 && ariaLabelCount >= viewDetailsCount,
    true,
    'All generic "View Details" buttons must have descriptive aria-label attributes for screen reader accessibility (R4)'
  );
});
