import { Building2, TrendingUp, Users } from 'lucide-react';
import type { ThemeConfig, ThemeTokens } from '../../../engine';

export function AgencyScreen({ config, tokens }: { config: ThemeConfig; tokens: ThemeTokens }) {
  const accounts = [
    { name: 'Rivera Dental Studio', id: 've9EPM428h8vShlRW1KT', plan: 'SaaS Pro', mrr: '$497/mo' },
    { name: 'Northstar Solar Co', id: 'ns7KQA914m2xPlmZQ8AB', plan: 'Growth Suite', mrr: '$297/mo' },
    { name: 'Vanguard MedSpa', id: 'vm3RTB602p9wKjnCD4EF', plan: 'SaaS Pro', mrr: '$497/mo' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 15 }}>
            {config.brand.name || 'AD-IOS Digital'} — Agency Command
          </div>
          <div style={{ fontSize: 11, color: tokens.textSecondary }}>
            SaaS Mode & White-Label Sub-Account Overview
          </div>
        </div>
        <button type="button" data-ghl-part="btn-primary" className="sim-btn-primary">
          + Create Sub-Account
        </button>
      </div>

      <div className="sim-grid-3">
        {[
          { label: 'Active Sub-Accounts', val: '42', sub: '+5 this month', icon: Building2 },
          { label: 'SaaS Monthly MRR', val: '$18,940', sub: '+14.2% MoM', icon: TrendingUp },
          { label: 'Active Agency Seats', val: '128', sub: '98.4% uptime', icon: Users },
        ].map(({ label, val, sub, icon: Icon }) => (
          <div key={label} data-ghl-part="card" className="sim-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: tokens.textSecondary }}>{label}</span>
              <Icon size={15} style={{ color: tokens.primary }} />
            </div>
            <div data-ghl-pii="true" style={{ fontSize: 22, fontWeight: 800, marginTop: 6 }}>
              {val}
            </div>
            <div style={{ fontSize: 10.5, color: '#059669', fontWeight: 600, marginTop: 2 }}>{sub}</div>
          </div>
        ))}
      </div>

      <div data-ghl-part="card" className="sim-card">
        <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 10 }}>Connected Sub-Accounts</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: `1px solid ${tokens.surfaceBorder}` }}>
              <th style={{ padding: '7px 8px', fontSize: 11, color: tokens.textSecondary }}>Sub-Account</th>
              <th style={{ padding: '7px 8px', fontSize: 11, color: tokens.textSecondary }}>Location ID</th>
              <th style={{ padding: '7px 8px', fontSize: 11, color: tokens.textSecondary }}>Plan</th>
              <th style={{ padding: '7px 8px', fontSize: 11, color: tokens.textSecondary }}>MRR</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc) => (
              <tr key={acc.id} style={{ borderBottom: `1px solid ${tokens.surfaceBorder}` }}>
                <td data-ghl-pii="true" style={{ padding: '9px 8px', fontWeight: 600 }}>{acc.name}</td>
                <td style={{ padding: '9px 8px', fontFamily: 'monospace', fontSize: 11, color: tokens.textSecondary }}>
                  {acc.id}
                </td>
                <td style={{ padding: '9px 8px' }}>
                  <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999, background: tokens.primarySoft, color: tokens.primary }}>
                    {acc.plan}
                  </span>
                </td>
                <td data-ghl-pii="true" style={{ padding: '9px 8px', fontWeight: 700 }}>{acc.mrr}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
