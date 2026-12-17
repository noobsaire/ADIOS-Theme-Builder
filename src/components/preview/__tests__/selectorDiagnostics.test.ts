import { describe, expect, it } from 'vitest';
import { parseSelectorDiagnostics } from '../selectorDiagnostics';

describe('parseSelectorDiagnostics', () => {
  it('accepts the report returned by diagnose()', () => {
    expect(parseSelectorDiagnostics('[{"part":"sidebar","matchedCount":1,"matchedSelector":"#sidebar-v2"}]'))
      .toEqual([{ part: 'sidebar', matchedCount: 1, matchedSelector: '#sidebar-v2' }]);
  });

  it('accepts a valid zero-match entry', () => {
    expect(parseSelectorDiagnostics('[{"part":"opportunityCard","matchedCount":0,"matchedSelector":"(none)"}]'))
      .toEqual([{ part: 'opportunityCard', matchedCount: 0, matchedSelector: '(none)' }]);
  });

  it('preserves multiple report entries and match counts', () => {
    expect(parseSelectorDiagnostics('[{"part":"sidebar","matchedCount":2,"matchedSelector":"#sidebar-v2"},{"part":"loginRoot","matchedCount":0,"matchedSelector":"(none)"}]'))
      .toEqual([
        { part: 'sidebar', matchedCount: 2, matchedSelector: '#sidebar-v2' },
        { part: 'loginRoot', matchedCount: 0, matchedSelector: '(none)' },
      ]);
  });

  it.each([
    ['', 'Paste the JSON report'],
    ['not json', 'not valid JSON'],
    ['{}', 'Expected a JSON array'],
    ['[null]', 'must be an object'],
    ['[{"part":"sidebar","matchedCount":-1,"matchedSelector":"#sidebar-v2"}]', 'missing valid'],
  ])('rejects malformed input %j', (input, message) => {
    expect(() => parseSelectorDiagnostics(input)).toThrow(message);
  });
});
