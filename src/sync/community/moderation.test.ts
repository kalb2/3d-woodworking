import { describe, expect, it } from 'vitest';
import { containsUrl, validatePlanText, validateReportReason } from './moderation';

describe('community moderation', () => {
  it('rejects urls in titles', () => {
    expect(containsUrl('Visit www.example.com')).toBe(true);
    expect(validatePlanText('good title', 'nice plan')).toBeNull();
    expect(validatePlanText('spam https://x.test', '')).toMatch(/links/i);
  });

  it('accepts known report reasons only', () => {
    expect(validateReportReason('Spam or misleading')).toBe(true);
    expect(validateReportReason('made up')).toBe(false);
  });
});