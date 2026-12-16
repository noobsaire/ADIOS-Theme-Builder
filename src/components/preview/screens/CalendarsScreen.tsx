import { Plus } from 'lucide-react';
import type { ThemeTokens } from '../../../engine';

export function CalendarsScreen({ tokens }: { tokens: ThemeTokens }) {
  const slots = [
    { time: '09:30 AM', title: 'Onboarding Kickoff — Rivera Dental', status: 'Confirmed', color: tokens.primary },
    { time: '11:00 AM', title: 'Pipeline Review — Northstar Solar', status: 'Confirmed', color: tokens.accent },
    { time: '02:15 PM', title: 'Discovery Demo — Vanguard MedSpa', status: 'Pending', color: tokens.stageColors[2] },
    { time: '04:00 PM', title: 'Monthly Strategy Sync — Atlas Fitness', status: 'Confirmed', color: tokens.stageColors[3] },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Team Appointments</div>
          <div style={{ fontSize: 11, color: tokens.textSecondary }}>4 bookings scheduled today</div>
        </div>
        <button type="button" data-ghl-part="btn-primary" className="sim-btn-primary">
          <Plus size={14} /> Book Appointment
        </button>
      </div>

      <div data-ghl-part="card" className="sim-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {slots.map((slot) => (
          <div
            key={slot.time}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 12px',
              borderRadius: tokens.radiusControl,
              borderLeft: `3.5px solid ${slot.color}`,
              background: tokens.canvasBg,
            }}
          >
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: slot.color }}>{slot.time}</div>
              <div data-ghl-pii="true" style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>
                {slot.title}
              </div>
            </div>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: 999,
                background: tokens.primarySoft,
                color: tokens.primary,
              }}
            >
              {slot.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
