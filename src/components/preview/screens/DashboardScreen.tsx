import { useEffect, useState } from 'react';
import { Calendar, Kanban, MessageSquare, Plus, TrendingUp, Users } from 'lucide-react';
import type { ThemeConfig, ThemeTokens } from '../../../engine';
import type { PreviewRoute } from '../../../state/themeStore';

interface DashboardScreenProps {
  config: ThemeConfig;
  tokens: ThemeTokens;
  onNavigate: (route: PreviewRoute) => void;
}

export function DashboardScreen({ config, tokens, onNavigate }: DashboardScreenProps) {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const banner = config.welcomeBanner;
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const subtitle = (banner.subtitle || '')
    .replace(/\{agency\}/g, config.brand.name || 'AD-IOS Digital')
    .replace(/\{user\}/g, 'Olivia');

  const bannerPadding =
    banner.height === 'compact'
      ? '14px 18px'
      : banner.height === 'tall'
        ? '34px 26px'
        : '22px 24px';

  const bannerBg =
    banner.design === 'photo' && banner.photoUrl
      ? `linear-gradient(135deg, rgba(15,23,42,0.72), rgba(15,23,42,0.45)), url("${banner.photoUrl}") center/cover`
      : tokens.bannerGradient;

  const isLightTint = banner.design === 'soft-tint';
  const bannerFg = isLightTint ? '#0F172A' : tokens.onBanner;
  const pillBg = isLightTint ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.16)';

  const quickLinks: { label: string; route: PreviewRoute; icon: typeof Users }[] = [
    { label: 'Contacts', route: 'contacts', icon: Users },
    { label: 'Inbox', route: 'conversations', icon: MessageSquare },
    { label: 'Calendar', route: 'calendars', icon: Calendar },
    { label: 'Pipeline', route: 'opportunities', icon: Kanban },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>Executive Overview</span>
          <span style={{ fontSize: 11, color: tokens.textSecondary }}>Last 30 days</span>
        </div>
        <button
          type="button"
          data-ghl-part="btn-primary"
          className="sim-btn-primary"
          onClick={() => onNavigate('opportunities')}
        >
          <Plus size={14} />
          New Opportunity
        </button>
      </div>

      {/* Welcome Banner */}
      {banner.enabled && (
        <div
          data-ghl-part="welcome-banner"
          style={{
            background: bannerBg,
            color: bannerFg,
            padding: bannerPadding,
            borderRadius: tokens.radiusCard,
            boxShadow: '0 14px 32px -14px rgba(15, 23, 42, 0.34)',
            display: 'flex',
            flexDirection: banner.layout === 'centered' ? 'column' : 'row',
            alignItems: banner.layout === 'centered' ? 'center' : 'center',
            justifyContent: banner.layout === 'centered' ? 'center' : 'space-between',
            textAlign: banner.layout === 'centered' ? 'center' : 'left',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          {banner.layout === 'spotlight' && banner.showClock && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                background: pillBg,
                backdropFilter: 'blur(8px)',
                fontWeight: 800,
                fontSize: 18,
              }}
            >
              {clock}
            </div>
          )}

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.09em', opacity: 0.78, textTransform: 'uppercase' }}>
              {dateLabel}
            </div>
            <div style={{ fontSize: banner.height === 'compact' ? 17 : 21, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 2 }}>
              Good evening, Olivia
            </div>
            <div style={{ fontSize: 12, opacity: 0.88, marginTop: 3 }}>{subtitle}</div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              justifyContent: banner.layout === 'centered' ? 'center' : 'flex-end',
              padding: banner.layout === 'dock' ? '6px 8px' : 0,
              borderRadius: banner.layout === 'dock' ? 999 : 0,
              background: banner.layout === 'dock' ? pillBg : 'transparent',
            }}
          >
            {banner.showClock && banner.layout !== 'spotlight' && (
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '5px 10px',
                  borderRadius: 999,
                  background: pillBg,
                  backdropFilter: 'blur(6px)',
                }}
              >
                {clock}
              </span>
            )}
            {quickLinks.map(({ label, route, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => onNavigate(route)}
                title={label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  border: 0,
                  padding: banner.iconOnlyLinks ? '7px' : '6px 10px',
                  borderRadius: 999,
                  background: pillBg,
                  color: bannerFg,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <Icon size={13} />
                {!banner.iconOnlyLinks && <span>{label}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="sim-grid-3">
        {/* Card 1: Donut */}
        <div data-ghl-part="card" className="sim-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 12 }}>Opportunity Status</span>
            <span style={{ fontSize: 10.5, color: tokens.textSecondary }}>All pipelines</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                background: `conic-gradient(${tokens.primary} 0 54%, ${tokens.accent} 54% 82%, #94A3B8 82% 100%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  background: tokens.surfaceBg,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <strong style={{ fontSize: 15, lineHeight: 1 }}>74</strong>
                <span style={{ fontSize: 8.5, color: tokens.textSecondary }}>Deals</span>
              </div>
            </div>
            <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div><span style={{ color: tokens.primary, fontWeight: 700 }}>●</span> Open: <strong>40</strong></div>
              <div><span style={{ color: tokens.accent, fontWeight: 700 }}>●</span> Won: <strong>21</strong></div>
              <div><span style={{ color: '#94A3B8', fontWeight: 700 }}>●</span> Lost: <strong>13</strong></div>
            </div>
          </div>
        </div>

        {/* Card 2: Value Bars */}
        <div data-ghl-part="card" className="sim-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 12 }}>Opportunity Value</span>
            <TrendingUp size={14} style={{ color: tokens.primary }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Open', val: '$24,800', pct: '82%', color: tokens.primary },
              { label: 'Won', val: '$18,450', pct: '64%', color: tokens.accent },
              { label: 'Lost', val: '$4,200', pct: '22%', color: '#94A3B8' },
            ].map((row) => (
              <div key={row.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span style={{ color: tokens.textSecondary }}>{row.label}</span>
                  <strong data-ghl-pii="true">{row.val}</strong>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: tokens.primarySoft }}>
                  <div style={{ width: row.pct, height: '100%', borderRadius: 99, background: row.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 3: Conversion Rate */}
        <div data-ghl-part="card" className="sim-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 12 }}>Conversion Rate</span>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#059669',
              }}
            >
              +6.4%
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <div>
              <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', color: tokens.primary }}>
                28.4%
              </div>
              <div style={{ fontSize: 11, color: tokens.textSecondary, marginTop: 2 }}>
                Won revenue: <strong data-ghl-pii="true" style={{ color: tokens.textPrimary }}>$18,450</strong>
              </div>
            </div>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: `conic-gradient(${tokens.primary} 0 28.4%, ${tokens.primarySoft} 28.4% 100%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ width: 32, height: 32, borderRadius: '50%', background: tokens.surfaceBg }} />
            </div>
          </div>
        </div>
      </div>

      {/* Funnel & Stage Distribution */}
      <div className="sim-grid-2">
        <div data-ghl-part="card" className="sim-card">
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10 }}>Sales Funnel</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { stage: 'New Leads', count: 148, pct: '100%' },
              { stage: 'Qualified Call', count: 96, pct: '68%' },
              { stage: 'Proposal Sent', count: 52, pct: '42%' },
              { stage: 'Closed Won', count: 21, pct: '21%' },
            ].map((item, i) => (
              <div key={item.stage} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 92, fontSize: 11, color: tokens.textSecondary }}>{item.stage}</span>
                <div style={{ flex: 1, height: 14, borderRadius: 6, background: tokens.primarySoft, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: item.pct,
                      height: '100%',
                      borderRadius: 6,
                      background: tokens.stageColors[i] ?? tokens.primary,
                    }}
                  />
                </div>
                <strong style={{ width: 26, textAlign: 'right', fontSize: 11 }}>{item.count}</strong>
              </div>
            ))}
          </div>
        </div>

        <div data-ghl-part="card" className="sim-card">
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10 }}>Recent Activity</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {[
              { name: 'Elena Rostova', action: 'Booked Discovery Call', amount: '$3,500' },
              { name: 'Marcus Vance', action: 'Signed Retainer Proposal', amount: '$6,000' },
              { name: 'Priya Nair', action: 'Replied via SMS Inbox', amount: '$2,400' },
            ].map((item) => (
              <div
                key={item.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: 8,
                  borderBottom: `1px solid ${tokens.surfaceBorder}`,
                }}
              >
                <div>
                  <div data-ghl-pii="true" style={{ fontWeight: 600, fontSize: 12 }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: tokens.textSecondary }}>{item.action}</div>
                </div>
                <strong data-ghl-pii="true" style={{ fontSize: 12, color: tokens.primary }}>
                  {item.amount}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
