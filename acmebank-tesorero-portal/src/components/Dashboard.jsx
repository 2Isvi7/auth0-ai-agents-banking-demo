import { useState, useEffect } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate } from 'react-router-dom';

const BB = {
  dark: '#1A1A2E',
  orange: '#F5A800',
  gray: '#6F7271',
  tan: '#B4A269',
  bg: '#F0F2F5',
  white: '#FFFFFF',
};

const API = 'http://localhost:3001';

function fmt(monto, moneda) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, minimumFractionDigits: 0 }).format(monto);
}

export default function Dashboard() {
  const { user, logout, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const [posicion, setPosicion] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [loadingPos, setLoadingPos] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const token = await getAccessTokenSilently();
        const [posRes, histRes] = await Promise.all([
          fetch(`${API}/api/posicion`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${API}/api/historial`, { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        if (posRes.ok) setPosicion(await posRes.json());
        if (histRes.ok) setHistorial(await histRes.json());
      } catch (_) {}
      setLoadingPos(false);
    }
    loadData();
  }, [getAccessTokenSilently]);

  const namespace = 'https://acmebank.demo/';
  const userRoles = user?.[`${namespace}roles`] || [];
  const rolLabel = userRoles.includes('director_general') ? 'Director General' : userRoles.includes('tesorero') ? 'Tesorero' : 'Usuario';

  const TIPO_LABEL = {
    PAGO_PROCESADO: { label: 'Pago Procesado', color: '#28a745', icon: '✅' },
    PAGO_APROBADO: { label: 'Pago Aprobado', color: '#28a745', icon: '✅' },
    PAGO_RECHAZADO: { label: 'Pago Rechazado', color: '#dc3545', icon: '❌' },
    PAGO_PENDIENTE_DG: { label: 'Pendiente DG', color: BB.orange, icon: '⏳' },
  };

  return (
    <div style={{ minHeight: '100vh', background: BB.bg, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      {/* Top bar */}
      <div style={{ background: BB.dark, padding: '0 32px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <img
            src="data:,"
            alt="Acme Bank"
            style={{ height: '26px' }}
            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
          />
          <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '18px' }}>ACMEBANK</span>
          <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '18px' }}>|</span>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px' }}>Portal de Tesorería</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ color: BB.white, fontSize: '14px', fontWeight: '600' }}>{user?.name}</div>
            <div style={{ color: BB.orange, fontSize: '12px' }}>{rolLabel}</div>
          </div>
          <img src={user?.picture || `https://ui-avatars.com/api/?name=${user?.name}&background=F5A800&color=1A1A2E`} alt="Avatar" style={{ width: '36px', height: '36px', borderRadius: '50%', border: `2px solid ${BB.orange}` }} />
          <button
            onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}
            style={{ background: 'none', border: `1px solid rgba(255,255,255,0.2)`, color: 'rgba(255,255,255,0.7)', padding: '6px 14px', borderRadius: '4px', cursor: 'pointer', fontSize: '13px' }}
          >
            Salir
          </button>
        </div>
      </div>

      <div style={{ padding: '32px' }}>
        {/* Welcome + CTA */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '28px' }}>
          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: '24px', color: BB.dark, fontWeight: '700' }}>
              Bienvenido, {user?.given_name || user?.name?.split(' ')[0]}
            </h1>
            <p style={{ margin: 0, color: BB.gray, fontSize: '14px' }}>Panel de Tesorería — {new Date().toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>
          <button
            onClick={() => navigate('/agente')}
            style={{ background: BB.orange, color: BB.dark, border: 'none', padding: '12px 28px', borderRadius: '4px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span>🤖</span> Abrir Agente de Pagos
          </button>
        </div>

        {/* Accounts */}
        {loadingPos ? (
          <div style={{ textAlign: 'center', padding: '40px', color: BB.gray }}>Cargando posición...</div>
        ) : posicion ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
              {posicion.cuentas.map((cuenta) => (
                <div key={cuenta.moneda} style={{ background: BB.white, borderRadius: '8px', padding: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', borderTop: `3px solid ${BB.orange}` }}>
                  <div style={{ color: BB.gray, fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>{cuenta.nombre}</div>
                  <div style={{ fontSize: '26px', fontWeight: '700', color: BB.dark, marginBottom: '4px' }}>{fmt(cuenta.saldo, cuenta.moneda)}</div>
                  <div style={{ fontSize: '13px', color: BB.gray }}>Disponible: <strong style={{ color: '#28a745' }}>{fmt(cuenta.disponible, cuenta.moneda)}</strong></div>
                </div>
              ))}
            </div>

            {/* FX Rates */}
            <div style={{ background: BB.white, borderRadius: '8px', padding: '16px 20px', marginBottom: '24px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)', display: 'flex', gap: '32px', alignItems: 'center' }}>
              <span style={{ color: BB.gray, fontSize: '13px', fontWeight: '600' }}>Tipos de cambio:</span>
              {[
                { label: 'USD/MXN', value: posicion.tiposCambio.USDMXN },
                { label: 'EUR/MXN', value: posicion.tiposCambio.EURMXN },
                { label: 'GBP/MXN', value: posicion.tiposCambio.GBPMXN },
              ].map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ color: BB.gray, fontSize: '13px' }}>{label}</span>
                  <span style={{ color: BB.dark, fontSize: '15px', fontWeight: '700' }}>{value.toFixed(2)}</span>
                </div>
              ))}
              <span style={{ color: BB.gray, fontSize: '12px', marginLeft: 'auto' }}>Actualizado: {new Date().toLocaleTimeString('es-MX')}</span>
            </div>
          </>
        ) : (
          <div style={{ background: '#fff3cd', color: '#856404', padding: '12px 16px', borderRadius: '6px', marginBottom: '24px', fontSize: '14px' }}>
            ⚠️ No se pudo cargar la posición. Verifica que la API esté corriendo.
          </div>
        )}

        {/* Audit trail */}
        <div style={{ background: BB.white, borderRadius: '8px', padding: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '16px', color: BB.dark, fontWeight: '700' }}>Actividad Reciente</h2>
            <button onClick={() => navigate('/historial')} style={{ background: 'none', border: 'none', color: BB.orange, fontSize: '13px', cursor: 'pointer', fontWeight: '600' }}>Ver todo →</button>
          </div>
          {historial.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: BB.gray, border: '2px dashed #E5E5E5', borderRadius: '6px', fontSize: '14px' }}>
              Sin actividad reciente. Usa el Agente de Pagos para iniciar operaciones.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {historial.slice(0, 5).map((item, i) => {
                const meta = TIPO_LABEL[item.tipo] || { label: item.tipo, color: BB.gray, icon: '•' };
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', background: BB.bg, borderRadius: '6px', borderLeft: `3px solid ${meta.color}` }}>
                    <span style={{ fontSize: '16px' }}>{meta.icon}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: BB.dark }}>{item.beneficiario || 'Sistema'}</div>
                      <div style={{ fontSize: '12px', color: BB.gray }}>{meta.label} — Tier {item.tier || '-'}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: BB.dark }}>{item.moneda && item.monto ? fmt(item.monto, item.moneda) : ''}</div>
                      <div style={{ fontSize: '11px', color: BB.gray }}>{new Date(item.timestamp).toLocaleTimeString('es-MX')}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
