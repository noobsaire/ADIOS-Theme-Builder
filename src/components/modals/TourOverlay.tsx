import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ModalDialog } from '../ui/ModalDialog';

interface TourOverlayProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    title: '1. Start from 18 Original AD-IOS Templates',
    body: 'Build reusable Sub-Account Themes from the Template Gallery across Clean Classic, Top-Bar Executive, and Signature Gradient & Dark presets. Your Brand Name and Logo always stay preserved.',
  },
  {
    title: '2. Perceptual Color & Gradient Studio',
    body: 'Pick your Primary, Accent, and Sidebar colors—AD-IOS automatically flips dark/light sidebar text, checks WCAG contrast across every gradient stop, and builds neutral-safe OKLAB Aurora meshes.',
  },
  {
    title: '3. Full Menu Editor & Layout Effects',
    body: 'Switch between Left Sidebar and Top Navigation Bar, enable Hover Flyout sub-menus, or rename, reorder, hide, and badge any of the 15 GHL navigation items.',
  },
  {
    title: '4. Live Preview & Agency & Login Studio',
    body: 'Preview Dashboard, Conversations, Contacts, Opportunities, and Calendars in Sub-Account Themes, or switch to Agency & Login Studio to style your white-label portal (app.ad-ios.com) while app.gohighlevel.com stays native via the safety escape hatch.',
  },
  {
    title: '5. Live Privacy Eye & Section Inspector',
    body: 'Click the Eye icon inside the preview header to blur client PII live, or toggle the Inspector button in the toolbar to hover any GHL region and see its exact shell and surface selector chain.',
  },
  {
    title: '6. 1 Permanent Agency Script & Generate JS',
    body: 'Save Sub-Account Themes in the Themes Library, click Generate JS to assign them to GHL locations (or reset to native GHL), and deploy through 1 Permanent Agency Script (/scripts/ad-ios.js) with ?adios_debug=1 diagnostics.',
  },
];

export function TourOverlay({ open, onClose }: TourOverlayProps) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Quick Tour — AD-IOS Theme Builder"
      subtitle={`Step ${step + 1} of ${STEPS.length}`}
      maxWidthClass="w-[min(92vw,520px)]"
    >
      <div className="space-y-5">
        <div className="flex gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i <= step ? 'bg-blue-600' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="space-y-2">
          <h2 className="text-[15px] font-bold text-slate-900">{current.title}</h2>
          <p className="text-[13px] text-slate-600 leading-relaxed">{current.body}</p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStep(0);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
            >
              Start Building
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
