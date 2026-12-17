export interface SelectorDiagnostic {
  part: string;
  matchedCount: number;
  matchedSelector: string;
}

const MAX_REPORT_LENGTH = 100_000;
const MAX_REPORT_ENTRIES = 100;

export function parseSelectorDiagnostics(input: string): SelectorDiagnostic[] {
  if (!input.trim()) throw new Error('Paste the JSON report from GHL diagnostics.');
  if (input.length > MAX_REPORT_LENGTH) {
    throw new Error('The report is too large. Paste the direct diagnose() JSON output.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('That is not valid JSON. Copy the JSON.stringify(...) result from GHL.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Expected a JSON array returned by diagnose().');
  }
  if (parsed.length > MAX_REPORT_ENTRIES) {
    throw new Error('The report contains too many entries to display.');
  }

  return parsed.map((entry: unknown, index: number) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`Entry ${index + 1} must be an object.`);
    }
    const candidate = entry as Record<string, unknown>;
    if (
      typeof candidate.part !== 'string' ||
      !candidate.part.trim() ||
      typeof candidate.matchedCount !== 'number' ||
      !Number.isInteger(candidate.matchedCount) ||
      candidate.matchedCount < 0 ||
      typeof candidate.matchedSelector !== 'string'
    ) {
      throw new Error(`Entry ${index + 1} is missing valid part, matchedCount, or matchedSelector fields.`);
    }
    return {
      part: candidate.part,
      matchedCount: candidate.matchedCount,
      matchedSelector: candidate.matchedSelector,
    };
  });
}
