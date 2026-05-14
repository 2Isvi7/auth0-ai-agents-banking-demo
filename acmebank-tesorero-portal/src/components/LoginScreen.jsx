import { useAuth0 } from '@auth0/auth0-react';

const BB = {
  dark: '#1A1A2E',
  orange: '#F5A800',
  gray: '#6F7271',
  tan: '#B4A269',
  bg: '#F5F5F5',
  white: '#FFFFFF',
};

export default function LoginScreen() {
  const { loginWithRedirect } = useAuth0();

  return (
    <div style={{ fontFamily: "'Segoe UI', system-ui, sans-serif", background: BB.bg, minHeight: '100vh' }}>
      {/* Header */}
      <header style={{ background: BB.dark, padding: '0 48px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '70px' }}>
        <img
          src="data:,"
          alt="Acme Bank"
          style={{ height: '32px' }}
          onError={(e) => {
            e.target.style.display = 'none';
            e.target.nextSibling.style.display = 'block';
          }}
        />
        <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '22px', letterSpacing: '1px' }}>ACMEBANK</span>
        <nav style={{ display: 'flex', gap: '32px' }}>
          {['Divisas', 'Cuenta Empresarial', 'Créditos', 'Contacto'].map((item) => (
            <span key={item} style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px', cursor: 'pointer', letterSpacing: '0.5px' }}>
              {item}
            </span>
          ))}
        </nav>
      </header>

      {/* Hero */}
      <div
        style={{
          background: `linear-gradient(135deg, rgba(26,26,46,0.93) 0%, rgba(45,27,0,0.88) 60%, rgba(26,26,46,0.80) 100%), url('https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1920&q=80') center/cover no-repeat`,
          minHeight: '560px',
          display: 'flex',
          alignItems: 'center',
          padding: '0 48px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Decorative circles */}
        <div style={{ position: 'absolute', right: '80px', top: '50%', transform: 'translateY(-50%)', width: '380px', height: '380px', borderRadius: '50%', border: `2px solid ${BB.orange}22`, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', right: '40px', top: '50%', transform: 'translateY(-50%)', width: '460px', height: '460px', borderRadius: '50%', border: `1px solid ${BB.orange}11`, pointerEvents: 'none' }} />

        <div style={{ maxWidth: '600px', color: BB.white }}>
          <div style={{ display: 'inline-block', background: BB.orange, color: BB.dark, padding: '4px 14px', borderRadius: '2px', fontSize: '12px', fontWeight: '700', letterSpacing: '2px', marginBottom: '24px', textTransform: 'uppercase' }}>
            AI-Powered Treasury
          </div>
          <h1 style={{ fontSize: '52px', fontWeight: '700', lineHeight: '1.1', margin: '0 0 20px', letterSpacing: '-1px' }}>
            Portal de <span style={{ color: BB.orange }}>Tesorería</span>
            <br />Inteligente
          </h1>
          <p style={{ fontSize: '18px', color: 'rgba(255,255,255,0.7)', lineHeight: '1.6', marginBottom: '40px', maxWidth: '480px' }}>
            Gestiona pagos internacionales con el respaldo de Auth0 — autorización inteligente, verificación de doble factor y aprobaciones en tiempo real.
          </p>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => loginWithRedirect()}
              style={{
                background: BB.orange,
                color: BB.dark,
                border: 'none',
                padding: '14px 36px',
                fontWeight: '700',
                fontSize: '15px',
                borderRadius: '4px',
                cursor: 'pointer',
                letterSpacing: '0.5px',
                transition: 'opacity 0.2s',
              }}
              onMouseOver={(e) => (e.target.style.opacity = '0.9')}
              onMouseOut={(e) => (e.target.style.opacity = '1')}
            >
              Acceder al Portal
            </button>
            <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '13px' }}>Protegido por Auth0 Identity</span>
          </div>
        </div>
      </div>

      {/* Feature cards */}
      <div style={{ padding: '60px 48px', background: BB.white }}>
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <h2 style={{ fontSize: '28px', color: BB.dark, fontWeight: '700', margin: '0 0 12px' }}>
            Autorización Inteligente con Auth0
          </h2>
          <p style={{ color: BB.gray, fontSize: '16px', maxWidth: '560px', margin: '0 auto', lineHeight: '1.6' }}>
            Cada pago se evalúa en tiempo real contra las políticas de seguridad de tu organización.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px', maxWidth: '960px', margin: '0 auto' }}>
          {[
            { icon: '🤖', title: 'Agente de Tesorería', desc: 'IA que gestiona pagos internacionales usando tu identidad Auth0 como contexto de autorización.' },
            { icon: '🛡️', title: 'Human in the Loop', desc: 'Pagos grandes pausan el flujo del agente y esperan aprobación del Director General vía Guardian.' },
            { icon: '⚡', title: 'Tiempo Real', desc: 'Notificaciones SSE instantáneas cuando el Director General aprueba o rechaza desde su dispositivo.' },
          ].map(({ icon, title, desc }) => (
            <div
              key={title}
              style={{ background: BB.bg, border: `1px solid #E5E5E5`, borderRadius: '8px', padding: '28px', borderTop: `3px solid ${BB.orange}` }}
            >
              <div style={{ fontSize: '32px', marginBottom: '16px' }}>{icon}</div>
              <h3 style={{ color: BB.dark, fontWeight: '700', fontSize: '16px', margin: '0 0 10px' }}>{title}</h3>
              <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', margin: 0 }}>{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer style={{ background: BB.dark, padding: '24px 48px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '13px' }}>© 2026 Acme Bank S.A. de C.V.</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '12px' }}>Powered by</span>
          <span style={{ color: BB.orange, fontWeight: '700', fontSize: '13px' }}>Auth0</span>
        </div>
      </footer>
    </div>
  );
}
