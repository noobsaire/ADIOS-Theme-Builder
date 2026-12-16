import type { ThemeConfig, ThemeTokens } from '../../../engine';

interface LoginScreenProps {
  config: ThemeConfig;
  tokens: ThemeTokens;
  initials: string;
}

export function LoginScreen({ config, tokens, initials }: LoginScreenProps) {
  const { login, brand } = config;
  const isSplit = login.layout === 'split-brand' || login.layout === 'photo-split';
  const isDark = login.layout === 'obsidian-dark';
  const isMinimal = login.layout === 'minimal-horizon';
  const isStacked = login.layout === 'stacked-showcase';

  const heroBg =
    login.photoUrl && (login.layout === 'photo-split' || login.layout === 'glass-card' || login.layout === 'stacked-showcase')
      ? `linear-gradient(135deg, rgba(15,23,42,0.7), rgba(15,23,42,0.45)), url("${login.photoUrl}") center/cover`
      : tokens.loginGradient;

  const formCard = (
    <div
      data-ghl-part="login-card"
      style={{
        width: '100%',
        maxWidth: 360,
        background: isDark ? '#111827' : '#FFFFFF',
        color: isDark ? '#F8FAFC' : '#0F172A',
        border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0'}`,
        padding: '26px 24px',
        borderRadius: tokens.radiusCard,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div className="sim-brand-logo" style={{ width: 34, height: 34, fontSize: 13 }}>
          {brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} /> : initials}
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{brand.name || 'AD-IOS Digital'}</div>
          <div style={{ fontSize: 10.5, opacity: 0.65 }}>{brand.domain || 'app.ad-ios.io'}</div>
        </div>
      </div>

      <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.02em', lineHeight: 1.25 }}>
        {login.headline || 'Sign in to your account'}
      </div>
      <p style={{ fontSize: 12, opacity: 0.72, margin: '6px 0 18px' }}>
        {login.subheadline}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 4 }}>
            Email address
          </label>
          <input
            type="email"
            readOnly
            value="olivia@ad-ios.io"
            style={{
              width: '100%',
              padding: '9px 11px',
              borderRadius: tokens.radiusControl,
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.16)' : '#CBD5E1'}`,
              background: isDark ? '#0B1120' : '#F8FAFC',
              color: 'inherit',
              fontSize: 12.5,
            }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 4 }}>
            Password
          </label>
          <input
            type="password"
            readOnly
            value="••••••••••••"
            style={{
              width: '100%',
              padding: '9px 11px',
              borderRadius: tokens.radiusControl,
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.16)' : '#CBD5E1'}`,
              background: isDark ? '#0B1120' : '#F8FAFC',
              color: 'inherit',
              fontSize: 12.5,
            }}
          />
        </div>
        <button
          type="button"
          data-ghl-part="btn-primary"
          className="sim-btn-primary"
          style={{ width: '100%', padding: '10px 14px', marginTop: 4 }}
        >
          Sign in to {brand.name || 'Portal'}
        </button>
      </div>

      {!login.hideFooter && (
        <div
          data-ghl-part="login-footer"
          style={{ marginTop: 16, textAlign: 'center', fontSize: 10.5, opacity: 0.55 }}
        >
          Powered by LeadConnector · Terms & Privacy
        </div>
      )}
    </div>
  );

  if (isSplit) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1.05fr 1fr', minHeight: '100vh' }}>
        <div
          data-ghl-part="login-root"
          style={{
            background: heroBg,
            color: tokens.onBanner,
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: 15 }}>{brand.name || 'AD-IOS Digital'}</div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.02em' }}>
              {login.headline}
            </div>
            <p style={{ fontSize: 13, opacity: 0.86, marginTop: 8 }}>{login.subheadline}</p>
          </div>
          <div style={{ fontSize: 11, opacity: 0.72 }}>
            © {new Date().getFullYear()} {brand.name || 'AD-IOS Digital'} · White-Label CRM
          </div>
        </div>
        <div
          style={{
            background: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          {formCard}
        </div>
      </div>
    );
  }

  if (isStacked) {
    return (
      <div style={{ minHeight: '100vh', background: '#F1F5F9', display: 'flex', flexDirection: 'column' }}>
        <div
          data-ghl-part="login-root"
          style={{ height: 180, background: heroBg, color: tokens.onBanner, padding: 28, textAlign: 'center' }}
        >
          <div style={{ fontWeight: 800, fontSize: 20 }}>{brand.name || 'AD-IOS Digital'}</div>
          <div style={{ fontSize: 12, opacity: 0.85, marginTop: 4 }}>{login.subheadline}</div>
        </div>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '0 20px 32px', marginTop: -64 }}>
          {formCard}
        </div>
      </div>
    );
  }

  return (
    <div
      data-ghl-part="login-root"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: isMinimal ? '#F8FAFC' : heroBg,
      }}
    >
      {formCard}
    </div>
  );
}
