import { Send } from 'lucide-react';
import type { ThemeTokens } from '../../../engine';

export function ConversationsScreen({ tokens }: { tokens: ThemeTokens }) {
  return (
    <div className="sim-inbox">
      {/* Left Thread List */}
      <div data-ghl-part="card" className="sim-card sim-inbox-left" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontWeight: 700, fontSize: 12, padding: '2px 4px 6px' }}>All Conversations</div>
        {[
          { name: 'Elena Rostova', msg: 'Can we launch next Tuesday?', time: '2m', active: true },
          { name: 'Marcus Vance', msg: 'Thanks, invoice is paid!', time: '18m', active: false },
          { name: 'Priya Nair', msg: 'Love the new portal look', time: '1h', active: false },
        ].map((t) => (
          <div
            key={t.name}
            style={{
              padding: '8px 9px',
              borderRadius: 10,
              background: t.active ? tokens.primarySoft : 'transparent',
              border: `1px solid ${t.active ? `${tokens.primary}33` : 'transparent'}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700 }}>
              <span data-ghl-pii="true">{t.name}</span>
              <span style={{ fontSize: 10, color: tokens.textSecondary }}>{t.time}</span>
            </div>
            <div style={{ fontSize: 10.5, color: tokens.textSecondary, marginTop: 2 }}>{t.msg}</div>
          </div>
        ))}
      </div>

      {/* Center Message Thread */}
      <div data-ghl-part="card" className="sim-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <div style={{ borderBottom: `1px solid ${tokens.surfaceBorder}`, paddingBottom: 8, marginBottom: 12 }}>
            <div data-ghl-pii="true" style={{ fontWeight: 700, fontSize: 13 }}>Elena Rostova</div>
            <div data-ghl-pii="true" style={{ fontSize: 10.5, color: tokens.textSecondary }}>
              +1 (512) 555-0194 · elena@vanguardmedspa.com
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              style={{
                alignSelf: 'flex-start',
                maxWidth: '78%',
                padding: '9px 12px',
                borderRadius: 12,
                background: tokens.canvasBg,
                border: `1px solid ${tokens.surfaceBorder}`,
                fontSize: 12,
              }}
            >
              Hey! Just saw the white-labeled dashboard mockup—looks super clean. Can we launch next Tuesday?
            </div>

            <div
              data-ghl-part="msg-outbound"
              style={{
                alignSelf: 'flex-end',
                maxWidth: '78%',
                padding: '9px 12px',
                fontSize: 12,
              }}
            >
              Absolutely! Your sub-account theme and automations are staged and ready to go live Tuesday at 9 AM.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: `1px solid ${tokens.surfaceBorder}` }}>
          <input
            type="text"
            readOnly
            value="Type an SMS or email reply..."
            style={{
              flex: 1,
              borderRadius: tokens.radiusControl,
              border: `1px solid ${tokens.surfaceBorder}`,
              padding: '7px 10px',
              fontSize: 11.5,
              background: tokens.canvasBg,
              color: tokens.textSecondary,
            }}
          />
          <button type="button" data-ghl-part="btn-primary" className="sim-btn-primary">
            <Send size={13} /> Send
          </button>
        </div>
      </div>

      {/* Right Contact Details */}
      <div data-ghl-part="card" className="sim-card sim-inbox-right" style={{ padding: 12 }}>
        <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10 }}>Contact Details</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11 }}>
          <div>
            <div style={{ color: tokens.textSecondary }}>Email</div>
            <div data-ghl-pii="true" style={{ fontWeight: 600 }}>elena@vanguardmedspa.com</div>
          </div>
          <div>
            <div style={{ color: tokens.textSecondary }}>Phone</div>
            <div data-ghl-pii="true" style={{ fontWeight: 600 }}>+1 (512) 555-0194</div>
          </div>
          <div>
            <div style={{ color: tokens.textSecondary }}>Pipeline Value</div>
            <div data-ghl-pii="true" style={{ fontWeight: 700, color: tokens.primary }}>$4,200</div>
          </div>
        </div>
      </div>
    </div>
  );
}
