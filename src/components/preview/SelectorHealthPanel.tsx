import { useState } from 'react';
import { Check, Clipboard, SearchCheck } from 'lucide-react';
import { parseSelectorDiagnostics, type SelectorDiagnostic } from './selectorDiagnostics';

const DIAGNOSTIC_COMMAND = 'JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())';

export function SelectorHealthPanel() {
  const [input, setInput] = useState('');
  const [report, setReport] = useState<SelectorDiagnostic[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function importReport() {
    try {
      setReport(parseSelectorDiagnostics(input));
      setError(null);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : 'Could not read this diagnostic report.');
    }
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(DIAGNOSTIC_COMMAND);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setError('Clipboard access is unavailable. Select and copy the command below.');
    }
  }

  return (
    <section aria-labelledby="selector-health-heading" className="border-b border-slate-200 bg-white px-4 py-3">
      <div className="mx-auto max-w-5xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="selector-health-heading" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <SearchCheck className="h-4 w-4 text-blue-600" /> Selector Health
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Run this in the GHL tab’s DevTools console, then paste the returned JSON here.
            </p>
          </div>
          <button
            type="button"
            onClick={copyCommand}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy GHL command'}
          </button>
        </div>

        <code className="block overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 text-xs text-slate-100">
          {DIAGNOSTIC_COMMAND}
        </code>

        <label htmlFor="selector-health-json" className="block text-xs font-medium text-slate-700">
          Diagnostic JSON
        </label>
        <textarea
          id="selector-health-json"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={'[{"part":"sidebar","matchedCount":1,"matchedSelector":"#sidebar-v2"}]'}
          rows={4}
          spellCheck={false}
          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={importReport}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Import report
          </button>
          {report && (
            <p role="status" className="text-xs text-slate-600">
              {report.length} selector groups · {report.filter((item) => item.matchedCount > 0).length} with matches · {report.filter((item) => item.matchedCount === 0).length} with no matches
            </p>
          )}
        </div>

        {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}

        {report && report.length === 0 && (
          <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            The report is valid but contains no selector groups.
          </p>
        )}
        {report && report.length > 0 && (
          <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Selector group</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Matches</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Matched selector</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.map((item, index) => (
                  <tr key={`${item.part}-${index}`} className={item.matchedCount === 0 ? 'bg-amber-50/60' : 'bg-white'}>
                    <th scope="row" className="px-3 py-2 font-medium text-slate-800">{item.part}</th>
                    <td className={`px-3 py-2 tabular-nums ${item.matchedCount === 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                      {item.matchedCount}
                    </td>
                    <td className="break-all px-3 py-2 font-mono text-slate-600">{item.matchedSelector}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
