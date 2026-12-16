import { Plus } from 'lucide-react';
import type { ThemeConfig, ThemeTokens } from '../../../engine';

interface OpportunitiesScreenProps {
  config: ThemeConfig;
  tokens: ThemeTokens;
}

const STAGES = [
  {
    name: 'New Lead',
    total: '$9,200',
    deals: [
      { title: 'Elena Rostova', company: 'Vanguard MedSpa', value: '$4,200', tag: 'Meta Ads' },
      { title: 'Devon Brooks', company: 'Peak Roofing', value: '$5,000', tag: 'Referral' },
    ],
  },
  {
    name: 'Qualified',
    total: '$14,500',
    deals: [
      { title: 'Priya Nair', company: 'BrightSmile Dental', value: '$6,500', tag: 'SEO Inbound' },
      { title: 'Liam Chen', company: 'Northstar Solar', value: '$8,000', tag: 'Webinar' },
    ],
  },
  {
    name: 'Proposal Sent',
    total: '$11,800',
    deals: [
      { title: 'Sofia Morales', company: 'Atlas Fitness', value: '$5,800', tag: 'Retainer' },
      { title: 'Jordan Taylor', company: 'Summit Legal', value: '$6,000', tag: 'SaaS Pro' },
    ],
  },
  {
    name: 'Closed Won',
    total: '$18,450',
    deals: [
      { title: 'Marcus Vance', company: 'Rivera Dental', value: '$12,450', tag: 'Annual' },
      { title: 'Hannah Kim', company: 'Clarity Clinics', value: '$6,000', tag: 'Growth' },
    ],
  },
];

export function OpportunitiesScreen({ config, tokens }: OpportunitiesScreenProps) {
  const progressive = config.opportunities.enabled && config.opportunities.progressiveStageColors;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Agency Growth Pipeline</div>
          <div style={{ fontSize: 11, color: tokens.textSecondary }}>
            8 active opportunities · Total value <strong data-ghl-pii="true">$53,950</strong>
          </div>
        </div>
        <button type="button" data-ghl-part="btn-primary" className="sim-btn-primary">
          <Plus size={14} /> Add Opportunity
        </button>
      </div>

      <div data-ghl-part="opp-board" className="sim-kanban">
        {STAGES.map((stage, idx) => {
          const stageColor = progressive
            ? tokens.stageColors[idx] ?? tokens.primary
            : tokens.primary;

          return (
            <div key={stage.name} className="sim-kanban-col">
              <div
                data-ghl-part="opp-stage-header"
                className="sim-stage-head"
                style={
                  progressive
                    ? {
                        borderTopColor:
                          config.opportunities.stageHeaderStyle === 'top-line'
                            ? stageColor
                            : undefined,
                        borderColor:
                          config.opportunities.stageHeaderStyle !== 'top-line'
                            ? `${stageColor}40`
                            : undefined,
                      }
                    : undefined
                }
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: stageColor,
                    }}
                  />
                  {stage.name}
                </span>
                <span data-ghl-pii="true" style={{ fontSize: 10.5, color: tokens.textSecondary }}>
                  {stage.total}
                </span>
              </div>

              {stage.deals.map((deal) => (
                <div
                  key={deal.title}
                  data-ghl-part="opp-card"
                  className="sim-deal-card"
                  style={
                    progressive && config.opportunities.dealCardStyle === 'accent-edge'
                      ? { borderLeftColor: stageColor }
                      : undefined
                  }
                >
                  <div data-ghl-pii="true" style={{ fontWeight: 700, fontSize: 12 }}>
                    {deal.title}
                  </div>
                  <div style={{ fontSize: 11, color: tokens.textSecondary, marginTop: 2 }}>
                    {deal.company}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 8,
                    }}
                  >
                    <strong data-ghl-pii="true" style={{ fontSize: 12, color: stageColor }}>
                      {deal.value}
                    </strong>
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 600,
                        padding: '2px 6px',
                        borderRadius: 999,
                        background: tokens.primarySoft,
                        color: tokens.primary,
                      }}
                    >
                      {deal.tag}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
