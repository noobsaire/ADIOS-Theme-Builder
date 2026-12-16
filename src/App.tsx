import { AGENCY_BRAND } from './config/agencyBrand';

export default function App() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm px-6 py-5 text-center">
        <h1 className="text-lg font-semibold text-slate-900">{AGENCY_BRAND.appName}</h1>
        <p className="text-sm text-slate-500 mt-1">Initializing workspace...</p>
      </div>
    </div>
  );
}
