import { useState, useRef, useEffect } from 'react';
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

const STEP_STYLES = {
  auth:    { bg: '#EEF4FF', border: '#4A90D9', icon: '🔑' },
  mfa:     { bg: '#F0FFF4', border: '#28a745', icon: '🛡️' },
  llm:     { bg: '#FFF8E6', border: BB.orange, icon: '🤖' },
  tool:    { bg: '#F8F0FF', border: '#9B59B6', icon: '🔧' },
  api:     { bg: '#F0F8FF', border: '#17a2b8', icon: '⚡' },
  success: { bg: '#F0FFF4', border: BB.green, icon: '✅' },
  guardian:{ bg: '#FFF3E0', border: BB.orange, icon: '📲' },
  policy:  { bg: '#FFF8E6', border: BB.tan, icon: '🔐' },
  error:   { bg: '#FFF0F0', border: BB.red, icon: '❌' },
  default: { bg: '#F8F9FA', border: '#CCC', icon: '•' },
};

const SUGGESTED_PROMPTS = [
  '¿Cuál es mi posición actual en USD?',
  'Realiza un pago de USD 5,000 a Proveedor ABC por concepto de logística',
  'Programa un pago de USD 150,000 a Servicios Industriales XYZ',
  'Necesito hacer un pago de USD 2,000,000 a Proveedor Global Corp',
];

export default function ChatAgent() {
  const { user, getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusSteps, setStatusSteps] = useState([]);
  const [showPipeline, setShowPipeline] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusSteps]);

  const conversationHistory = messages
    .filter((m) => m.role !== 'status')
    .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));

  async function sendMessage(overrideText) {
    const text = (overrideText || input).trim();
    if (!text || loading) return;

    setInput('');
    setLoading(true);
    setStatusSteps([]);

    setMessages((prev) => [...prev, { role: 'user', content: text }]);

    try {
      const token = await getAccessTokenSilently();

      const response = await fetch(`${API}/api/agente/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ prompt: text, conversationHistory }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: response.statusText }));
        setMessages((prev) => [...prev, { role: 'assistant', content: `❌ Error: ${err.error || response.statusText}` }]);
        setLoading(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assistantText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === 'status') {
              const style = STEP_STYLES[event.step] || STEP_STYLES.default;
              setStatusSteps((prev) => [...prev, { ...event, style }]);
            } else if (event.type === 'chunk') {
              assistantText += event.content;
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === 'assistant' && last.streaming) {
                  copy[copy.length - 1] = { ...last, content: assistantText };
                } else {
                  copy.push({ role: 'assistant', content: assistantText, streaming: true });
                }
                return copy;
              });
            } else if (event.type === 'requires_dg_approval') {
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.streaming) copy[copy.length - 1] = { ...last, streaming: false };
                return copy;
              });
              setTimeout(() => navigate(`/pago-pendiente?id=${event.paymentId}`), 1200);
            } else if (event.type === 'done') {
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.streaming) copy[copy.length - 1] = { ...last, streaming: false };
                return copy;
              });
            }
          } catch (_) {}
        }
      }
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `❌ Error de conexión: ${err.message}` }]);
    }

    setLoading(false);
  }

  const namespace = 'https://acmebank.demo/';
  const userRoles = user?.[`${namespace}roles`] || [];
  const rolLabel = userRoles.includes('director_general') ? 'Director General' : 'Tesorero';

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: "'Segoe UI', system-ui, sans-serif", background: BB.bg }}>
      {/* Sidebar */}
      <div style={{ width: '240px', background: BB.dark, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <img
            src="data:,"
            alt="Acme Bank"
            style={{ height: '24px', display: 'block' }}
            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
          />
          <span style={{ display: 'none', color: BB.orange, fontWeight: '700', fontSize: '16px' }}>ACMEBANK</span>
        </div>
        <nav style={{ flex: 1, padding: '16px 0' }}>
          {[
            { icon: '📊', label: 'Dashboard', path: '/' },
            { icon: '🤖', label: 'Agente IA', path: '/agente', active: true },
            { icon: '📋', label: 'Historial', path: '/historial' },
          ].map(({ icon, label, path, active }) => (
            <div
              key={path}
              onClick={() => navigate(path)}
              style={{ padding: '11px 20px', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', background: active ? `rgba(245,168,0,0.12)` : 'none', borderLeft: active ? `3px solid ${BB.orange}` : '3px solid transparent', color: active ? BB.orange : 'rgba(255,255,255,0.6)', fontSize: '14px', fontWeight: active ? '600' : '400' }}
            >
              <span>{icon}</span><span>{label}</span>
            </div>
          ))}
        </nav>
        <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img src={user?.picture || `https://ui-avatars.com/api/?name=${user?.name}&background=F5A800&color=1A1A2E`} alt="" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
            <div>
              <div style={{ color: BB.white, fontSize: '12px', fontWeight: '600' }}>{user?.name}</div>
              <div style={{ color: BB.orange, fontSize: '11px' }}>{rolLabel}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main chat area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ background: BB.white, padding: '14px 24px', borderBottom: '1px solid #E5E5E5', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: BB.dark }}>Agente de Tesorería</h1>
            <p style={{ margin: 0, fontSize: '12px', color: BB.gray }}>Pagos internacionales · Protegido por Auth0</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={() => setShowPipeline((v) => !v)}
              style={{ background: 'none', border: `1px solid #E5E5E5`, color: BB.gray, padding: '6px 14px', borderRadius: '20px', cursor: 'pointer', fontSize: '12px' }}
            >
              {showPipeline ? 'Ocultar' : 'Mostrar'} Pipeline Auth0
            </button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {messages.length === 0 && (
              <div style={{ margin: 'auto', textAlign: 'center', maxWidth: '480px' }}>
                <div style={{ fontSize: '40px', marginBottom: '16px' }}>🏦</div>
                <h2 style={{ color: BB.dark, fontWeight: '700', marginBottom: '8px', fontSize: '18px' }}>Agente de Pagos Internacionales</h2>
                <p style={{ color: BB.gray, fontSize: '14px', lineHeight: '1.6', marginBottom: '24px' }}>Puedo ayudarte a consultar tu posición, tipos de cambio y programar pagos internacionales con autorización segura.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => { setInput(p); inputRef.current?.focus(); }}
                      style={{ background: BB.white, border: `1px solid #E5E5E5`, borderRadius: '8px', padding: '10px 16px', cursor: 'pointer', fontSize: '13px', color: BB.dark, textAlign: 'left', transition: 'border-color 0.2s' }}
                      onMouseOver={(e) => (e.currentTarget.style.borderColor = BB.orange)}
                      onMouseOut={(e) => (e.currentTarget.style.borderColor = '#E5E5E5')}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                {msg.role !== 'user' && (
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: BB.orange, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0, marginRight: '10px' }}>🤖</div>
                )}
                <div style={{
                  maxWidth: '72%',
                  background: msg.role === 'user' ? BB.dark : BB.white,
                  color: msg.role === 'user' ? BB.white : BB.dark,
                  padding: '12px 16px',
                  borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}>
                  {msg.content}
                  {msg.streaming && <span style={{ display: 'inline-block', width: '8px', height: '14px', background: BB.orange, marginLeft: '4px', animation: 'blink 1s infinite', verticalAlign: 'middle' }} />}
                </div>
              </div>
            ))}

            {loading && messages[messages.length - 1]?.role !== 'assistant' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: BB.orange, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}>🤖</div>
                <div style={{ background: BB.white, padding: '12px 16px', borderRadius: '16px 16px 16px 4px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {[0, 1, 2].map((i) => (
                      <div key={i} style={{ width: '6px', height: '6px', borderRadius: '50%', background: BB.orange, animation: `bounce 1.2s ease infinite ${i * 0.2}s` }} />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Auth0 Pipeline */}
          {showPipeline && (
            <div style={{ width: '280px', background: '#0D1117', borderLeft: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#00FFCC', fontFamily: 'monospace', fontSize: '12px' }}>Auth0 Pipeline</span>
                <span style={{ color: '#555', fontSize: '11px' }}>tiempo real</span>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {statusSteps.length === 0 ? (
                  <div style={{ color: '#555', fontSize: '12px', fontFamily: 'monospace', padding: '8px' }}>Esperando solicitud...</div>
                ) : (
                  statusSteps.map((step, i) => (
                    <div key={i} style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${step.style.border}33`, borderRadius: '4px', padding: '8px 10px' }}>
                      <div style={{ color: step.style.border, fontFamily: 'monospace', fontSize: '11px', lineHeight: '1.4', wordBreak: 'break-word' }}>
                        {step.message}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Input area */}
        <div style={{ background: BB.white, borderTop: '1px solid #E5E5E5', padding: '16px 24px' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder="Escribe tu solicitud... (Enter para enviar, Shift+Enter para nueva línea)"
              disabled={loading}
              rows={1}
              style={{
                flex: 1,
                border: '1px solid #E5E5E5',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '14px',
                fontFamily: 'inherit',
                resize: 'none',
                outline: 'none',
                color: BB.dark,
                background: loading ? '#F9F9F9' : BB.white,
                overflowY: 'hidden',
              }}
              onInput={(e) => {
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              style={{
                background: loading || !input.trim() ? '#E5E5E5' : BB.orange,
                color: loading || !input.trim() ? BB.gray : BB.dark,
                border: 'none',
                padding: '10px 20px',
                borderRadius: '8px',
                fontWeight: '700',
                fontSize: '14px',
                cursor: loading || !input.trim() ? 'not-allowed' : 'pointer',
                flexShrink: 0,
                height: '40px',
              }}
            >
              {loading ? '...' : 'Enviar'}
            </button>
          </div>
          <div style={{ marginTop: '8px', fontSize: '11px', color: BB.gray, display: 'flex', gap: '16px' }}>
            <span>🔒 Autenticado como <strong>{user?.name}</strong></span>
            <span>Scope: <code style={{ background: '#F0F0F0', padding: '1px 5px', borderRadius: '3px', fontSize: '10px' }}>iniciar:pago_internacional</code></span>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
        @keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
      `}</style>
    </div>
  );
}
