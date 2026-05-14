import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate } from 'react-router-dom';

const BB = {
  dark: '#1A1A2E',
  orange: '#F5A800',
  gray: '#6F7271',
  bg: '#F0F2F5',
  white: '#FFFFFF',
  green: '#28a745',
  red: '#dc3545',
};

const API = 'http://localhost:3001';

function fmt(monto, moneda) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda }).format(monto);
}

const TIPO_META = {
  PAGO_PROCESADO:    { label: 'Pago Procesado',      color: BB.green,  icon: '✅', bg: '#F0FFF4' },
  PAGO_APROBADO:     { label: 'Aprobado por DG',      color: BB.green,  icon: '✅', bg: '#F0FFF4' },
  PAGO_RECHAZADO:    { label: 'Rechazado por DG',     color: BB.red,    icon: '❌', bg: '#FFF0F0' },
  PAGO_PENDIENTE_DG: { label: 'Pendiente Director',   color: BB.orange, icon: '⏳', bg: '#FFF8E6' },
};

const TIER_META = {
  1: { label: 'Tier 1', desc: 'Directo (<USD 25K)',         color: '#17a2b8' },
  2: { label: 'Tier 2', desc: 'MFA Tesorero (USD 25K–500K)', color: BB.orange },
  3: { label: 'Tier 3', desc: 'MFA + Director General (>USD 500K)', color: BB.red },
};

export default function AuditTrail() {
  const { getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const [historial, setHistorial] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const token = await getAccessTokenSilently();
        const res = await fetch(`${API}/api/historial`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) setHistorial(await res.json());
      } catch (_) {}
      setLoading(false);
    }
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, [getAccessTokenSilently]);

  return (
    <div style={{ minHeight: '100vh', background: BB.bg, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      {/* Top bar */}
      <div style={{ background: BB.dark, padding: '0 32px', height: '60px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <button onClick={() => navigate('/')} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: '18px', padding: 0 }}>←</button>
        <img
          src="data:,"
          alt="Acme Bank"
          style={{ height: '26px' }}
          onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
        />
        <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '18px' }}>ACMEBANK</span>
        <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
        <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px' }}>Bitácora de Operaciones</span>
      </div>

      <div style={{ padding: '32px', maxWidth: '900px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: '22px', color: BB.dark, fontWeight: '700' }}>Bitácora de Operaciones</h1>
            <p style={{ margin: 0, color: BB.gray, fontSize: '13px' }}>Registro de auditoría Auth0 — actualización automática cada 10s</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {Object.entries(TIER_META).map(([tier, meta]) => (
              <div key={tier} style={{ display: 'flex', alignItems: 'center', gap: '6px', background: BB.white, padding: '6px 12px', borderRadius: '20px', border: `1px solid ${meta.color}33`, fontSize: '12px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: meta.color }} />
                <span style={{ color: BB.gray }}>{meta.label}</span>
              </div>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: BB.gray }}>Cargando bitácora...</div>
        ) : historial.length === 0 ? (
          <div style={{ background: BB.white, borderRadius: '8px', padding: '48px', textAlign: 'center', color: BB.gray, border: '2px dashed #E5E5E5' }}>
            <div style={{ fontSize: '32px', marginBottom: '12px' }}>📋</div>
            <p style={{ fontSize: '14px' }}>Sin operaciones registradas. Usa el Agente de Pagos para iniciar transacciones.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {historial.map((item, i) => {
              const meta = TIPO_META[item.tipo] || { label: item.tipo, color: BB.gray, icon: '•', bg: BB.bg };
              const tier = TIER_META[item.tier];
              return (
                <div
                  key={i}
                  style={{
                    background: BB.white,
                    borderRadius: '8px',
                    padding: '16px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    borderLeft: `4px solid ${meta.color}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                  }}
                >
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                    {meta.icon}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: BB.dark }}>{item.beneficiario || 'Sistema'}</span>
                      <span style={{ fontSize: '11px', background: meta.bg, color: meta.color, padding: '2px 8px', borderRadius: '10px', fontWeight: '600' }}>{meta.label}</span>
                      {tier && (
                        <span style={{ fontSize: '11px', background: '#F5F5F5', color: tier.color, padding: '2px 8px', borderRadius: '10px', border: `1px solid ${tier.color}33` }}>
                          {tier.label}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: BB.gray }}>
                      {item.concepto && <span>💬 {item.concepto}</span>}
                      {item.mfaVerificado && <span style={{ color: BB.green }}>🛡️ MFA verificado</span>}
                      {item.aprobadoPor && <span style={{ color: BB.green }}>✅ Aprobado por DG</span>}
                      {item.rechazadoPor && <span style={{ color: BB.red }}>❌ Rechazado: {item.motivo}</span>}
                      <span style={{ marginLeft: 'auto', color: BB.gray }}>
                        ID: <code style={{ background: '#F5F5F5', padding: '1px 5px', borderRadius: '3px', fontSize: '11px' }}>{item.pagoId}</code>
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    {item.monto && (
                      <div style={{ fontSize: '15px', fontWeight: '700', color: BB.dark }}>
                        {fmt(item.monto, item.moneda)}
                      </div>
                    )}
                    <div style={{ fontSize: '11px', color: BB.gray }}>
                      {new Date(item.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </div>
                    <div style={{ fontSize: '10px', color: '#BBB' }}>
                      {new Date(item.timestamp).toLocaleDateString('es-MX')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
