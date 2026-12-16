import { Plus } from 'lucide-react';
import type { ThemeTokens } from '../../../engine';

const CONTACTS = [
  { name: 'Elena Rostova', email: 'elena@vanguardmedspa.com', phone: '+1 (512) 555-0194', tag: 'VIP Lead' },
  { name: 'Marcus Vance', email: 'marcus@riveradental.io', phone: '+1 (310) 555-0142', tag: 'Active Client' },
  { name: 'Priya Nair', email: 'priya@brightsmile.co', phone: '+1 (415) 555-0188', tag: 'Proposal' },
  { name: 'Liam Chen', email: 'liam@northstarsolar.com', phone: '+1 (602) 555-0117', tag: 'Qualified' },
  { name: 'Sofia Morales', email: 'sofia@atlasfitness.co', phone: '+1 (305) 555-0163', tag: 'Retainer' },
];

export function ContactsScreen({ tokens }: { tokens: ThemeTokens }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Smart List · All Contacts</div>
          <div style={{ fontSize: 11, color: tokens.textSecondary }}>
            Click the Privacy Eye icon in the top bar to test live PII blurring
          </div>
        </div>
        <button type="button" data-ghl-part="btn-primary" className="sim-btn-primary">
          <Plus size={14} /> Add Contact
        </button>
      </div>

      <div data-ghl-part="card" className="sim-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: `1px solid ${tokens.surfaceBorder}`, background: tokens.canvasBg }}>
              <th style={{ padding: '10px 12px', fontSize: 11, color: tokens.textSecondary }}>Name</th>
              <th style={{ padding: '10px 12px', fontSize: 11, color: tokens.textSecondary }}>Email</th>
              <th style={{ padding: '10px 12px', fontSize: 11, color: tokens.textSecondary }}>Phone</th>
              <th style={{ padding: '10px 12px', fontSize: 11, color: tokens.textSecondary }}>Tag</th>
            </tr>
          </thead>
          <tbody>
            {CONTACTS.map((c) => (
              <tr key={c.email} style={{ borderBottom: `1px solid ${tokens.surfaceBorder}` }}>
                <td data-ghl-pii="true" style={{ padding: '10px 12px', fontWeight: 600 }}>{c.name}</td>
                <td data-ghl-pii="true" style={{ padding: '10px 12px', color: tokens.textSecondary }}>{c.email}</td>
                <td data-ghl-pii="true" style={{ padding: '10px 12px', color: tokens.textSecondary }}>{c.phone}</td>
                <td style={{ padding: '10px 12px' }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: tokens.primarySoft,
                      color: tokens.primary,
                    }}
                  >
                    {c.tag}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
