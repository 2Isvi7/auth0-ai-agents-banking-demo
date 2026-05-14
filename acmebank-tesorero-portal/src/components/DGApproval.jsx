import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth0 } from '@auth0/auth0-react';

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

export default function DGApproval() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, user, loginWithRedirect, getAccessTokenSilently } = useAuth0();

  const paymentId = params.get('id');
  const [pago, setPago] = useState(null);
  const [loadingPago, setLoadingPago] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [hasScope, setHasScope] = useState(false);

  // Force MFA login for DG
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      loginWithRedirect({
        authorizationParams: {
          acr_values: 'http://schemas.openid.net/pape/policies/2007/06/multi-factor',
          scope: 'openid profile email aprobar:pago_internacional',
        },
        appState: { returnTo: `/dg-aprobacion?id=${paymentId}` },
      });
    }
  }, [isAuthenticated, isLoading]);

  // Load payment details + check scope
  useEffect(() => {
    if (!isAuthenticated || !paymentId) return;

    async function load() {
      try {
        const token = await getAccessTokenSilently({
          authorizationParams: {
            scope: 'openid profile email aprobar:pago_internacional',
          },
        });

        // Check scope
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        const scopes = (payload.scope || '').split(' ');
        setHasScope(scopes.includes('aprobar:pago_internacional'));

        const res = await fetch(`${API}/api/pagos/${paymentId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) setPago(await res.json());
        else setPago(null);
      } catch (_) {
        setHasScope(false);
      }
      setLoadingPago(false);
    }
    load();
  }, [isAuthenticated, paymentId, getAccessTokenSilently]);

  async function handleAction(action) {
    if (processing) return;
    setProcessing(true);
    try {
      const token = await getAccessTokenSilently({
        authorizationParams: {
          scope: 'openid profile email aprobar:pago_internacional',
        },
      });
      const res = await fetch(`${API}/api/pagos/${paymentId}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'rechazar' ? { motivo } : {}),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(action);
      } else {
        setResult('error');
        console.error(data);
      }
    } catch (err) {
      setResult('error');
    }
    setProcessing(false);
  }

  if (isLoading || (!isAuthenticated && !isLoading)) {
    return (
      <div style={{ minHeight: '100vh', background: BB.dark, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
        <div style={{ textAlign: 'center', color: BB.white }}>
          <div style={{ fontSize: '40px', marginBottom: '16px' }}>🔐</div>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px' }}>Iniciando autenticación con MFA...</p>
        </div>
      </div>
    );
  }

  const namespace = 'https://acmebank.demo/';
  const userRoles = user?.[`${namespace}roles`] || [];
  const isDG = userRoles.includes('director_general');

  return (
    <div style={{ minHeight: '100vh', background: BB.bg, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      {/* Header */}
      <div style={{ background: BB.dark, padding: '0 32px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <img
            src="data:,"
            alt="Acme Bank"
            style={{ height: '26px' }}
            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
          />
          <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '18px' }}>ACMEBANK</span>
          <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px' }}>Panel de Autorización — Director General</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img src={user?.picture || `https://ui-avatars.com/api/?name=${user?.name}&background=F5A800&color=1A1A2E`} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%', border: `2px solid ${BB.orange}` }} />
          <span style={{ color: BB.white, fontSize: '13px' }}>{user?.name}</span>
        </div>
      </div>

      <div style={{ maxWidth: '600px', margin: '48px auto', padding: '0 24px' }}>

        {/* Scope check */}
        {!loadingPago && !hasScope && (
          <div style={{ background: '#FFF0F0', border: `1px solid ${BB.red}33`, borderRadius: '8px', padding: '20px', textAlign: 'center' }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>🚫</div>
            <h2 style={{ color: BB.red, fontSize: '18px', fontWeight: '700', margin: '0 0 8px' }}>Acceso Denegado</h2>
            <p style={{ color: BB.gray, fontSize: '14px' }}>Tu cuenta no tiene el scope <code>aprobar:pago_internacional</code>. Solo el Director General puede autorizar esta operación.</p>
          </div>
        )}

        {/* Loading */}
        {loadingPago && hasScope === false && (
          <div style={{ textAlign: 'center', padding: '48px', color: BB.gray }}>Cargando operación...</div>
        )}

        {/* Payment not found */}
        {!loadingPago && hasScope && !pago && (
          <div style={{ background: BB.white, borderRadius: '8px', padding: '32px', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>🔍</div>
            <p style={{ color: BB.gray, fontSize: '14px' }}>Operación no encontrada o ya fue procesada.</p>
          </div>
        )}

        {/* Already processed */}
        {!loadingPago && pago && pago.estado !== 'pendiente_dg' && !result && (
          <div style={{ background: BB.white, borderRadius: '8px', padding: '32px', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', borderTop: `4px solid ${pago.estado === 'aprobado' ? BB.green : BB.red}` }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>{pago.estado === 'aprobado' ? '✅' : '❌'}</div>
            <h2 style={{ color: pago.estado === 'aprobado' ? BB.green : BB.red, fontSize: '18px', fontWeight: '700', margin: '0 0 8px' }}>
              {pago.estado === 'aprobado' ? 'Pago ya fue aprobado' : 'Pago ya fue rechazado'}
            </h2>
            <p style={{ color: BB.gray, fontSize: '14px' }}>Esta operación ya fue procesada anteriormente.</p>
          </div>
        )}

        {/* Approval card */}
        {!loadingPago && hasScope && pago && pago.estado === 'pendiente_dg' && !result && (
          <div style={{ background: BB.white, borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', borderTop: `4px solid ${BB.orange}` }}>
            <div style={{ padding: '28px 28px 20px', borderBottom: '1px solid #F0F0F0' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FFF8E6', border: `1px solid ${BB.orange}33`, borderRadius: '20px', padding: '4px 12px', fontSize: '12px', color: '#856404', marginBottom: '16px' }}>
                <span>⏳</span><span>Requiere tu autorización</span>
              </div>
              <h1 style={{ fontSize: '22px', fontWeight: '700', color: BB.dark, margin: '0 0 6px' }}>
                Solicitud de Pago Internacional
              </h1>
              <p style={{ color: BB.gray, fontSize: '13px', margin: 0 }}>
                El Agente de Tesorería solicita tu aprobación para la siguiente operación
              </p>
            </div>

            <div style={{ padding: '24px 28px' }}>
              {/* Amount highlight */}
              <div style={{ background: BB.bg, borderRadius: '8px', padding: '20px', marginBottom: '20px', textAlign: 'center' }}>
                <div style={{ color: BB.gray, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>Monto</div>
                <div style={{ fontSize: '36px', fontWeight: '700', color: BB.dark }}>{fmt(pago.monto, pago.moneda)}</div>
                <div style={{ color: BB.orange, fontSize: '13px', marginTop: '4px', fontWeight: '600' }}>Tier 3 — Requiere aprobación DG</div>
              </div>

              {/* Details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {[
                  { label: 'Beneficiario', value: pago.beneficiario, bold: true },
                  { label: 'Concepto', value: pago.concepto },
                  { label: 'Moneda', value: pago.moneda },
                  { label: 'Cuenta destino', value: pago.cuentaDestino || 'No especificada' },
                  { label: 'Referencia', value: pago.id, mono: true },
                  { label: 'Solicitado', value: new Date(pago.creadoEn).toLocaleString('es-MX') },
                ].map(({ label, value, bold, mono }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px', paddingBottom: '10px', borderBottom: '1px solid #F5F5F5' }}>
                    <span style={{ color: BB.gray }}>{label}</span>
                    <span style={{ color: BB.dark, fontWeight: bold ? '700' : '400', fontFamily: mono ? 'monospace' : 'inherit', fontSize: mono ? '12px' : '14px' }}>{value}</span>
                  </div>
                ))}
              </div>

              {/* Auth info */}
              <div style={{ background: '#F0F8F0', border: '1px solid #28a74533', borderRadius: '6px', padding: '10px 14px', marginTop: '16px', fontSize: '12px', color: '#1a6b2d', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🛡️</span>
                <span>Autenticado como <strong>{user?.name}</strong> con MFA verificado por Auth0 Guardian</span>
              </div>
            </div>

            {/* Reject form */}
            {showRejectForm && (
              <div style={{ padding: '0 28px 16px', borderTop: '1px solid #F0F0F0' }}>
                <textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Motivo del rechazo (opcional)..."
                  rows={2}
                  style={{ width: '100%', border: `1px solid ${BB.red}33`, borderRadius: '6px', padding: '10px', fontSize: '13px', fontFamily: 'inherit', boxSizing: 'border-box', marginTop: '16px', resize: 'none', outline: 'none', color: BB.dark }}
                />
              </div>
            )}

            {/* Action buttons */}
            <div style={{ padding: '20px 28px', borderTop: '1px solid #F0F0F0', display: 'flex', gap: '12px' }}>
              {!showRejectForm ? (
                <>
                  <button
                    onClick={() => handleAction('aprobar')}
                    disabled={processing}
                    style={{ flex: 1, background: BB.green, color: BB.white, border: 'none', padding: '14px', borderRadius: '6px', fontWeight: '700', fontSize: '15px', cursor: processing ? 'not-allowed' : 'pointer', opacity: processing ? 0.7 : 1 }}
                  >
                    {processing ? 'Procesando...' : '✅ Autorizar Pago'}
                  </button>
                  <button
                    onClick={() => setShowRejectForm(true)}
                    style={{ flex: 1, background: BB.white, color: BB.red, border: `1px solid ${BB.red}44`, padding: '14px', borderRadius: '6px', fontWeight: '700', fontSize: '15px', cursor: 'pointer' }}
                  >
                    ❌ Rechazar
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => handleAction('rechazar')}
                    disabled={processing}
                    style={{ flex: 1, background: BB.red, color: BB.white, border: 'none', padding: '14px', borderRadius: '6px', fontWeight: '700', fontSize: '15px', cursor: processing ? 'not-allowed' : 'pointer', opacity: processing ? 0.7 : 1 }}
                  >
                    {processing ? 'Procesando...' : 'Confirmar Rechazo'}
                  </button>
                  <button
                    onClick={() => setShowRejectForm(false)}
                    style={{ background: 'none', border: `1px solid #E5E5E5`, color: BB.gray, padding: '14px 20px', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Cancelar
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Result */}
        {result && (
          <div style={{ background: BB.white, borderRadius: '12px', padding: '40px', textAlign: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', borderTop: `4px solid ${result === 'aprobar' ? BB.green : BB.red}` }}>
            <div style={{ fontSize: '56px', marginBottom: '16px' }}>{result === 'aprobar' ? '✅' : '❌'}</div>
            <h2 style={{ color: result === 'aprobar' ? BB.green : BB.red, fontWeight: '700', fontSize: '20px', margin: '0 0 8px' }}>
              {result === 'aprobar' ? '¡Pago Autorizado!' : 'Pago Rechazado'}
            </h2>
            <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', margin: '0 0 24px' }}>
              {result === 'aprobar'
                ? 'Tu autorización ha sido registrada. El Agente de Tesorería ha sido notificado y la operación procederá.'
                : 'El rechazo ha sido registrado. El Tesorero será notificado en tiempo real.'}
            </p>
            <button
              onClick={() => navigate('/')}
              style={{ background: BB.orange, color: BB.dark, border: 'none', padding: '12px 28px', borderRadius: '6px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
            >
              Cerrar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
