import { useSearchParams, useNavigate } from 'react-router-dom';
import { usePaymentStatus } from '../hooks/usePaymentStatus';

const BB = {
  dark: '#1A1A2E',
  orange: '#F5A800',
  gray: '#6F7271',
  bg: '#F0F2F5',
  white: '#FFFFFF',
  green: '#28a745',
  red: '#dc3545',
};

function fmt(monto, moneda) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda }).format(monto);
}

export default function PaymentApproval() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const paymentId = params.get('id');
  const { estado, pago } = usePaymentStatus(paymentId);

  const isApproved = estado === 'aprobado';
  const isRejected = estado === 'rechazado';
  const isPending = !isApproved && !isRejected;

  return (
    <div style={{ minHeight: '100vh', background: BB.bg, fontFamily: "'Segoe UI', system-ui, sans-serif", display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{ background: BB.dark, padding: '0 32px', height: '60px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <img
          src="data:,"
          alt="Acme Bank"
          style={{ height: '26px' }}
          onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
        />
        <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '18px' }}>ACMEBANK</span>
        <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>
        <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '14px' }}>Autorización en Progreso</span>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px' }}>
        <div style={{ maxWidth: '560px', width: '100%' }}>

          {/* Status card */}
          <div style={{
            background: BB.white,
            borderRadius: '12px',
            overflow: 'hidden',
            boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
            borderTop: `4px solid ${isApproved ? BB.green : isRejected ? BB.red : BB.orange}`,
          }}>
            <div style={{ padding: '32px', textAlign: 'center' }}>
              {isPending && (
                <>
                  <div style={{ position: 'relative', width: '80px', height: '80px', margin: '0 auto 20px' }}>
                    <div style={{
                      width: '80px', height: '80px', borderRadius: '50%',
                      border: `3px solid ${BB.orange}22`,
                      borderTop: `3px solid ${BB.orange}`,
                      animation: 'spin 1.2s linear infinite',
                      position: 'absolute',
                    }} />
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px' }}>📲</div>
                  </div>
                  <h2 style={{ color: BB.dark, fontWeight: '700', fontSize: '20px', margin: '0 0 8px' }}>
                    Esperando aprobación del Director General
                  </h2>
                  <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', margin: '0 0 24px' }}>
                    Se ha enviado una notificación Auth0 Guardian al Director General. El flujo del agente está pausado hasta recibir una respuesta.
                  </p>
                  <div style={{ background: '#FFF8E6', border: `1px solid ${BB.orange}33`, borderRadius: '8px', padding: '12px 16px', fontSize: '13px', color: '#856404', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>🔐</span>
                    <span><strong>Human in the Loop activo</strong> — Auth0 garantiza que solo el Director General puede autorizar</span>
                  </div>
                </>
              )}

              {isApproved && (
                <>
                  <div style={{ fontSize: '64px', marginBottom: '16px' }}>✅</div>
                  <h2 style={{ color: BB.green, fontWeight: '700', fontSize: '22px', margin: '0 0 8px' }}>¡Pago Autorizado!</h2>
                  <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', margin: '0 0 24px' }}>
                    El Director General autorizó el pago mediante Auth0 Guardian. La operación ha sido procesada.
                  </p>
                </>
              )}

              {isRejected && (
                <>
                  <div style={{ fontSize: '64px', marginBottom: '16px' }}>❌</div>
                  <h2 style={{ color: BB.red, fontWeight: '700', fontSize: '22px', margin: '0 0 8px' }}>Pago Rechazado</h2>
                  <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', margin: '0 0 8px' }}>
                    El Director General rechazó la operación.
                  </p>
                  {pago?.motivoRechazo && (
                    <div style={{ background: '#FFF0F0', border: `1px solid ${BB.red}33`, borderRadius: '6px', padding: '10px 14px', fontSize: '13px', color: BB.red, marginBottom: '20px' }}>
                      Motivo: {pago.motivoRechazo}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Payment details */}
            {pago && (
              <div style={{ borderTop: '1px solid #F0F0F0', padding: '24px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: BB.gray, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '14px' }}>
                  Detalles de la Operación
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {[
                    { label: 'Referencia', value: pago.id, mono: true },
                    { label: 'Beneficiario', value: pago.beneficiario },
                    { label: 'Monto', value: fmt(pago.monto, pago.moneda), bold: true },
                    { label: 'Concepto', value: pago.concepto },
                    { label: 'Tier de autorización', value: `Tier ${pago.tier} — ${pago.tier === 3 ? 'MFA + Director General' : 'MFA Tesorero'}` },
                    ...(isApproved && pago.aprobadoEn ? [{ label: 'Aprobado', value: new Date(pago.aprobadoEn).toLocaleString('es-MX') }] : []),
                    ...(isRejected && pago.rechazadoEn ? [{ label: 'Rechazado', value: new Date(pago.rechazadoEn).toLocaleString('es-MX') }] : []),
                  ].map(({ label, value, mono, bold }) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                      <span style={{ color: BB.gray }}>{label}</span>
                      <span style={{
                        color: BB.dark,
                        fontWeight: bold ? '700' : '400',
                        fontFamily: mono ? 'monospace' : 'inherit',
                        fontSize: mono ? '12px' : '13px',
                        background: mono ? '#F5F5F5' : 'none',
                        padding: mono ? '2px 6px' : 0,
                        borderRadius: mono ? '3px' : 0,
                      }}>
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ padding: '20px 24px', borderTop: '1px solid #F0F0F0', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              {(isApproved || isRejected) && (
                <button
                  onClick={() => navigate('/agente')}
                  style={{ background: BB.orange, color: BB.dark, border: 'none', padding: '10px 24px', borderRadius: '6px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                >
                  Volver al Agente
                </button>
              )}
              <button
                onClick={() => navigate('/')}
                style={{ background: 'none', border: `1px solid #E5E5E5`, color: BB.gray, padding: '10px 20px', borderRadius: '6px', fontSize: '14px', cursor: 'pointer' }}
              >
                Ir al Dashboard
              </button>
            </div>
          </div>

          {/* QR code for DG */}
          {isPending && paymentId && (
            <div style={{ marginTop: '20px', background: BB.white, borderRadius: '12px', boxShadow: '0 4px 24px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
              <div style={{ background: BB.dark, padding: '12px 20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '16px' }}>📱</span>
                <span style={{ color: BB.white, fontSize: '13px', fontWeight: '600' }}>Director General — Escanea para autorizar</span>
              </div>
              <div style={{ padding: '24px', display: 'flex', gap: '24px', alignItems: 'center' }}>
                <div style={{ flexShrink: 0, background: BB.white, padding: '8px', borderRadius: '8px', border: `2px solid ${BB.orange}33` }}>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`${window.location.origin}/dg-aprobacion?id=${paymentId}`)}&color=1A1A2E&bgcolor=ffffff`}
                    alt="QR aprobación DG"
                    width={160}
                    height={160}
                    style={{ display: 'block', borderRadius: '4px' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ color: BB.dark, fontSize: '14px', fontWeight: '600', margin: '0 0 6px' }}>
                    Apunta la cámara de tu iPhone al código
                  </p>
                  <p style={{ color: BB.gray, fontSize: '13px', lineHeight: '1.5', margin: '0 0 14px' }}>
                    Auth0 Guardian solicitará verificación biométrica antes de mostrar los detalles del pago.
                  </p>
                  <a
                    href={`/dg-aprobacion?id=${paymentId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: BB.orange, fontSize: '11px', fontFamily: 'monospace', wordBreak: 'break-all', textDecoration: 'none' }}
                  >
                    {window.location.origin}/dg-aprobacion?id={paymentId}
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
