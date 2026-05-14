import { useUser } from '@auth0/nextjs-auth0/client';
import { useState, useEffect, useRef } from 'react';

// --- DESIGN TOKENS ---
const c = {
  sidebar:  '#0f172a',
  bg:       '#f1f5f9',
  surface:  '#ffffff',
  primary:  '#3b82f6',
  doctor:   '#10b981',
  admin:    '#f59e0b',
  text:     '#1e293b',
  muted:    '#64748b',
  border:   '#e2e8f0',
  dark:     '#0f172a',
  panel:    '#1e293b',
};

// Auth0 RBAC: which scopes each role has
const SCOPES_BY_ROLE = {
  Doctor: ['read:patients', 'read:records', 'write:records'],
  Admin:  ['read:patients', 'read:billing'],
};

const ALL_SCOPES = [
  { key: 'read:patients',  label: 'read:patients',  roles: ['Doctor', 'Admin'] },
  { key: 'read:records',   label: 'read:records',   roles: ['Doctor'] },
  { key: 'write:records',  label: 'write:records',  roles: ['Doctor'] },
  { key: 'read:billing',   label: 'read:billing',   roles: ['Admin'] },
];

// Pre-built demo prompts — each clearly tied to a scope
const DEMO_PROMPTS = [
  {
    icon: '🩺',
    label: 'Historial crítico',
    scope: 'read:records',
    roles: ['Doctor'],
    color: '#3b82f6',
    prompt: 'Revisa el expediente clínico de la paciente EMR-789012 y dame un resumen de su condición actual, hallazgos críticos y los próximos pasos clínicos recomendados.',
  },
  {
    icon: '📝',
    label: 'Agregar nota',
    scope: 'write:records',
    roles: ['Doctor'],
    color: '#10b981',
    prompt: "Agrega una nota al expediente del paciente EMR-123456: 'Control médico 2026-04-29. Se ajusta metformina a 1500mg/día. Solicitar HbA1c de control en 3 meses. Buen apego al tratamiento.'",
  },
  {
    icon: '📊',
    label: 'Revisar todos',
    scope: 'read:patients',
    roles: ['Doctor', 'Admin'],
    color: '#8b5cf6',
    prompt: 'Lista todos los pacientes registrados e identifica cuáles tienen condiciones médicas críticas o activas que requieran atención prioritaria.',
  },
  {
    icon: '💰',
    label: 'Facturación',
    scope: 'read:billing',
    roles: ['Admin'],
    color: '#f59e0b',
    prompt: 'Revisa el estado de facturación del paciente EMR-789012 y dame los detalles completos de su balance pendiente.',
  },
];

// Execution flow step styles
const STEP_STYLE = {
  auth:    { bg: 'rgba(59,130,246,0.12)',  border: '#3b82f6', text: '#93c5fd' },
  llm:     { bg: 'rgba(139,92,246,0.12)', border: '#8b5cf6', text: '#c4b5fd' },
  mcp:     { bg: 'rgba(245,158,11,0.12)', border: '#f59e0b', text: '#fcd34d' },
  api:     { bg: 'rgba(16,185,129,0.12)', border: '#10b981', text: '#6ee7b7' },
  success: { bg: 'rgba(16,185,129,0.12)', border: '#10b981', text: '#6ee7b7' },
  error:   { bg: 'rgba(239,68,68,0.12)',  border: '#ef4444', text: '#fca5a5' },
};

function formatElapsed(ms) {
  return ms < 1000 ? `+${ms}ms` : `+${(ms / 1000).toFixed(1)}s`;
}

// ── Sub-components ──────────────────────────────────────────────────

function ScopePill({ scope, active }) {
  return (
    <span style={{
      padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 600,
      fontFamily: 'monospace', letterSpacing: '0.3px',
      background: active ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.05)',
      color: active ? '#93c5fd' : '#475569',
      border: `1px solid ${active ? '#3b82f6' : '#334155'}`,
    }}>
      {active ? '✓' : '✗'} {scope}
    </span>
  );
}

function ExecutionStep({ step, elapsed }) {
  const s = STEP_STYLE[step.type] || STEP_STYLE.llm;
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: '8px',
      padding: '8px 12px', borderRadius: '6px',
      background: s.bg, borderLeft: `2px solid ${s.border}`,
      animation: 'stepIn 0.2s ease-out',
    }}>
      <span style={{ color: s.text, fontFamily: 'monospace', fontSize: '12px', lineHeight: '1.5', flex: 1 }}>
        {step.message}
      </span>
      {elapsed !== undefined && (
        <span style={{ color: '#475569', fontFamily: 'monospace', fontSize: '11px', whiteSpace: 'nowrap', paddingTop: '1px' }}>
          {formatElapsed(elapsed)}
        </span>
      )}
    </div>
  );
}

function ChatBubble({ sender, text, streaming }) {
  const isAI = sender === 'ai';
  return (
    <div style={{
      display: 'flex', justifyContent: isAI ? 'flex-start' : 'flex-end',
      animation: 'stepIn 0.15s ease-out',
    }}>
      {isAI && (
        <div style={{
          width: 28, height: 28, borderRadius: '50%', background: '#8b5cf6',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '14px', marginRight: '8px', flexShrink: 0, marginTop: '2px',
        }}>🤖</div>
      )}
      <div style={{
        maxWidth: '80%', padding: '10px 14px', borderRadius: isAI ? '4px 12px 12px 12px' : '12px 4px 12px 12px',
        background: isAI ? '#1e293b' : c.primary,
        color: '#f1f5f9', fontSize: '14px', lineHeight: '1.6',
        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}>
        {text}{streaming && <span style={{ color: '#8b5cf6', animation: 'blink 1s infinite' }}>▊</span>}
      </div>
    </div>
  );
}

function PromptChip({ prompt: p, onClick, activeScopes, disabled }) {
  const allowed = p.roles.some(r => activeScopes.includes('read:patients')) &&
    (p.scope === 'read:patients' || activeScopes.includes(p.scope));
  return (
    <button
      onClick={() => !disabled && onClick(p.prompt)}
      title={`Requiere scope: ${p.scope}`}
      style={{
        display: 'flex', alignItems: 'center', gap: '6px',
        padding: '6px 12px', borderRadius: '6px', cursor: disabled ? 'not-allowed' : 'pointer',
        background: allowed ? `${p.color}20` : 'rgba(255,255,255,0.03)',
        border: `1px solid ${allowed ? p.color + '60' : '#334155'}`,
        color: allowed ? p.color : '#475569',
        fontSize: '12px', fontWeight: 600, transition: 'all 0.15s', opacity: disabled ? 0.6 : 1,
        whiteSpace: 'nowrap',
      }}
    >
      <span>{p.icon}</span>
      <span>{p.label}</span>
      <span style={{
        fontSize: '10px', fontFamily: 'monospace', padding: '1px 6px', borderRadius: '3px',
        background: allowed ? `${p.color}30` : 'rgba(255,255,255,0.05)',
        color: allowed ? p.color : '#334155',
        border: `1px solid ${allowed ? p.color + '40' : '#334155'}`,
      }}>{p.scope}</span>
    </button>
  );
}

// ── Main Component ──────────────────────────────────────────────────

export default function Home() {
  const { user, isLoading } = useUser();

  const namespace = 'https://securehealth.com/';
  const primaryRole = user?.[`${namespace}roles`]?.[0] || '';
  const isDoctor = primaryRole === 'Doctor';
  const activeScopes = SCOPES_BY_ROLE[primaryRole] || [];

  // Patient table state
  const [patients, setPatients] = useState([]);
  const [tableMsg, setTableMsg] = useState('');

  // AI chat state
  const [aiChat, setAiChat] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [aiLog, setAiLog] = useState([]);       // execution flow steps
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');

  const chatEndRef  = useRef(null);
  const logEndRef   = useRef(null);
  const startTimeRef = useRef(0);

  // Load patients on login
  useEffect(() => {
    if (!user) return;
    fetch('/api/gateway', {
      method: 'GET',
      headers: { 'x-target-url': '/api/patients' },
    })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(setPatients)
      .catch(() => setTableMsg('Sin acceso a la lista de pacientes.'));
  }, [user]);

  // Auto-scroll chat and log
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiChat, streamText]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiLog]);

  // Step-Up MFA redirect (for patient table)
  const solicitarStepUp = (pacienteId) => {
    sessionStorage.setItem('pendingRecordId', pacienteId);
    window.location.href = '/api/auth/stepUp';
  };

  useEffect(() => {
    const pendingId = sessionStorage.getItem('pendingRecordId');
    if (user && pendingId) {
      sessionStorage.removeItem('pendingRecordId');
    }
  }, [user]);

  // SSE streaming agent call
  const runAgent = async (prompt) => {
    if (isStreaming || !prompt.trim()) return;

    setAiInput('');
    setAiChat(prev => [...prev, { sender: 'user', text: prompt }]);
    setAiLog([]);
    setStreamText('');
    setIsStreaming(true);
    startTimeRef.current = performance.now();

    let accumulated = '';

    try {
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line for next chunk

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === 'status') {
              const elapsed = Math.round(performance.now() - startTimeRef.current);
              setAiLog(prev => [...prev, { message: event.message, type: event.step, elapsed }]);
            } else if (event.type === 'chunk') {
              accumulated += event.content;
              setStreamText(accumulated);
            } else if (event.type === 'done') {
              setIsStreaming(false);
              setAiChat(prev => [...prev, { sender: 'ai', text: accumulated }]);
              setStreamText('');
            }
          } catch (_) { /* malformed SSE line */ }
        }
      }
    } catch (e) {
      const elapsed = Math.round(performance.now() - startTimeRef.current);
      setAiLog(prev => [...prev, { message: `❌ Error: ${e.message}`, type: 'error', elapsed }]);
      setIsStreaming(false);
    }
  };

  // ── Loading / Unauthenticated States ─────────────────────────────

  if (isLoading) {
    return (
      <div style={{ display: 'flex', height: '100vh', justifyContent: 'center', alignItems: 'center', fontFamily: 'system-ui', background: c.bg }}>
        <div style={{ textAlign: 'center', color: c.muted }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>🔐</div>
          <p>Iniciando sistema seguro...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'system-ui',
        background: `linear-gradient(rgba(15,23,42,0.88), rgba(15,23,42,0.95)), url('https://images.unsplash.com/photo-1516549655169-df83a0774514?q=80&w=2000&auto=format&fit=crop')`,
        backgroundSize: 'cover', backgroundPosition: 'center', color: 'white',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '30px 50px', alignItems: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: c.primary, width: 32, height: 32, borderRadius: 8, display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: 16 }}>H</div>
            SecureHealth B2B
          </div>
          <div style={{ fontSize: 13, color: '#94a3b8' }}>For Medical Personnel Only</div>
        </div>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', textAlign: 'center', padding: '0 20px' }}>
          <div style={{ background: 'rgba(255,255,255,0.08)', padding: 24, borderRadius: '50%', marginBottom: 28, backdropFilter: 'blur(10px)' }}>
            <span style={{ fontSize: 52 }}>🔐</span>
          </div>
          <h1 style={{ fontSize: '3rem', marginBottom: 14, letterSpacing: '-1px', lineHeight: 1.2 }}>SecureHealth Clinical Portal</h1>
          <p style={{ color: '#94a3b8', marginBottom: 40, maxWidth: 520, lineHeight: 1.7, fontSize: 16 }}>
            Acceso unificado para personal médico y administración. Autenticación federada con Azure AD vía Auth0 Organizations.
          </p>
          <a href="/api/auth/login" style={{
            padding: '16px 42px', background: c.primary, color: 'white', textDecoration: 'none',
            borderRadius: 6, fontWeight: 700, fontSize: 16, boxShadow: '0 10px 30px rgba(59,130,246,0.35)',
          }}>
            LOGIN INSTITUCIONAL (SSO)
          </a>
        </div>
      </div>
    );
  }

  // ── Authenticated Dashboard ───────────────────────────────────────

  const roleColor = isDoctor ? c.doctor : c.admin;

  return (
    <>
      {/* Inline keyframes — needed for animations with React inline styles */}
      <style>{`
        @keyframes stepIn { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes blink  { 0%, 100% { opacity: 1 } 50% { opacity: 0 } }
        ::-webkit-scrollbar { width: 4px; height: 4px }
        ::-webkit-scrollbar-track { background: transparent }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 2px }
      `}</style>

      <div style={{ display: 'flex', height: '100vh', fontFamily: 'system-ui, sans-serif', background: c.bg, overflow: 'hidden' }}>

        {/* ── SIDEBAR ── */}
        <div style={{ width: 230, background: c.sidebar, color: 'white', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <div style={{ padding: '20px 18px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ background: c.primary, width: 30, height: 30, borderRadius: 7, display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 'bold' }}>H</div>
            <span style={{ fontWeight: 700, fontSize: 17 }}>SecureHealth</span>
          </div>
          <div style={{ padding: '12px 14px 4px', color: '#475569', fontSize: 11, textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Clinical Portal</div>
          <div style={{ padding: '10px 14px', background: 'rgba(139,92,246,0.12)', borderLeft: '3px solid #8b5cf6', cursor: 'pointer', color: '#c4b5fd', fontSize: 14 }}>🤖 AI Agent</div>
          <div style={{ padding: '10px 14px', cursor: 'pointer', color: '#64748b', fontSize: 14 }}>👥 Pacientes</div>
          <div style={{ padding: '10px 14px', cursor: 'pointer', color: '#64748b', fontSize: 14 }}>📅 Agenda</div>
          <div style={{ flex: 1 }} />
          <div style={{ padding: '16px 14px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={user.picture || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=3b82f6&color=fff`} alt="" style={{ width: 32, height: 32, borderRadius: '50%' }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>{user.name}</div>
                <div style={{ fontSize: 11, color: roleColor, fontWeight: 600 }}>{primaryRole.toUpperCase()}</div>
              </div>
            </div>
          </div>
        </div>

        {/* ── MAIN CONTENT ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

          {/* Top Nav */}
          <div style={{ background: c.surface, padding: '12px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${c.border}`, flexShrink: 0 }}>
            <div>
              <span style={{ color: c.muted, fontSize: 13 }}>Dashboard</span>
              <span style={{ color: c.muted, fontSize: 13 }}> / </span>
              <span style={{ color: c.text, fontSize: 13, fontWeight: 600 }}>AI Agent</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ background: roleColor + '20', color: roleColor, padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, letterSpacing: '0.5px' }}>
                {primaryRole.toUpperCase()}
              </span>
              <a href="/api/auth/logout" style={{ color: '#ef4444', textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>Cerrar sesión</a>
            </div>
          </div>

          {/* Scrollable content */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 24 }}>

            {/* ══ HERO: AI AGENT PANEL ══ */}
            <div style={{ background: '#0f172a', borderRadius: 12, overflow: 'hidden', border: '1px solid #1e293b', boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>

              {/* Panel header */}
              <div style={{ padding: '16px 22px', borderBottom: '1px solid #1e293b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 20 }}>🛡️</span>
                  <div>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: 15 }}>Zero Trust AI Agent</div>
                    <div style={{ color: '#475569', fontSize: 12 }}>Powered by Auth0 · Delegated Access via JWT</div>
                  </div>
                  <span style={{ background: 'rgba(139,92,246,0.2)', color: '#c4b5fd', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700, border: '1px solid #8b5cf6', marginLeft: 6 }}>LIVE DEMO</span>
                </div>

                {/* Scope pills for current user */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {ALL_SCOPES.map(s => (
                    <ScopePill key={s.key} scope={s.label} active={activeScopes.includes(s.key)} />
                  ))}
                </div>
              </div>

              {/* Panel body: execution flow + chat */}
              <div style={{ display: 'flex', minHeight: 480 }}>

                {/* Left: Execution Flow */}
                <div style={{ width: 310, background: '#0a1628', borderRight: '1px solid #1e293b', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
                  <div style={{ padding: '14px 16px', borderBottom: '1px solid #1e293b' }}>
                    <div style={{ color: '#8b5cf6', fontWeight: 700, fontSize: 13, fontFamily: 'monospace' }}>EXECUTION FLOW</div>
                    <div style={{ color: '#475569', fontSize: 11, marginTop: 2 }}>Auth0 · API · LLM pipeline</div>
                  </div>
                  <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {aiLog.length === 0 && (
                      <div style={{ color: '#334155', fontSize: 12, fontFamily: 'monospace', textAlign: 'center', marginTop: 40, lineHeight: 1.8 }}>
                        Aquí verás el flujo<br/>en tiempo real cuando<br/>envíes un mensaje.
                      </div>
                    )}
                    {aiLog.map((step, i) => (
                      <ExecutionStep key={i} step={step} elapsed={step.elapsed} />
                    ))}
                    {isStreaming && aiLog.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, padding: '6px 10px' }}>
                        {[0, 1, 2].map(i => (
                          <div key={i} style={{
                            width: 6, height: 6, borderRadius: '50%', background: '#8b5cf6',
                            animation: `blink 1.2s ${i * 0.2}s infinite`,
                          }} />
                        ))}
                      </div>
                    )}
                    <div ref={logEndRef} />
                  </div>
                </div>

                {/* Right: Chat Interface */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>

                  {/* Demo prompt chips */}
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid #1e293b', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ color: '#334155', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>Demo:</span>
                    {DEMO_PROMPTS.map((p, i) => (
                      <PromptChip key={i} prompt={p} onClick={runAgent} activeScopes={activeScopes} disabled={isStreaming} />
                    ))}
                  </div>

                  {/* Chat messages */}
                  <div style={{ flex: 1, overflowY: 'auto', padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {aiChat.length === 0 && !isStreaming && (
                      <div style={{ color: '#334155', fontSize: 14, textAlign: 'center', marginTop: 60, lineHeight: 2 }}>
                        <div style={{ fontSize: 32, marginBottom: 12 }}>🤖</div>
                        Selecciona un escenario arriba o escribe una solicitud.<br />
                        <span style={{ fontSize: 12, color: '#1e3a5f' }}>El agente usará tu token Auth0 para acceder solo a lo que tu rol permite.</span>
                      </div>
                    )}
                    {aiChat.map((msg, i) => (
                      <ChatBubble key={i} sender={msg.sender} text={msg.text} />
                    ))}
                    {isStreaming && streamText !== '' && (
                      <ChatBubble sender="ai" text={streamText} streaming />
                    )}
                    {isStreaming && streamText === '' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#475569', fontSize: 13 }}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#8b5cf6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🤖</div>
                        <span style={{ animation: 'blink 1s infinite' }}>Pensando...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Input bar */}
                  <div style={{ padding: '14px 16px', borderTop: '1px solid #1e293b', display: 'flex', gap: 10 }}>
                    <input
                      value={aiInput}
                      onChange={e => setAiInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && !e.shiftKey && runAgent(aiInput)}
                      disabled={isStreaming}
                      placeholder={isStreaming ? 'Procesando...' : `Solicitud como ${primaryRole || 'usuario'}...`}
                      style={{
                        flex: 1, background: '#1e293b', border: '1px solid #334155',
                        borderRadius: 7, color: '#f1f5f9', padding: '10px 14px', fontSize: 14,
                        outline: 'none', fontFamily: 'inherit',
                      }}
                    />
                    <button
                      onClick={() => runAgent(aiInput)}
                      disabled={isStreaming || !aiInput.trim()}
                      style={{
                        background: isStreaming ? '#334155' : '#8b5cf6', color: 'white',
                        border: 'none', borderRadius: 7, padding: '0 20px', cursor: isStreaming ? 'not-allowed' : 'pointer',
                        fontWeight: 700, fontSize: 14,
                      }}
                    >
                      {isStreaming ? '...' : 'Enviar'}
                    </button>
                  </div>

                </div>
              </div>
            </div>

            {/* ══ PATIENT DIRECTORY ══ */}
            <div style={{ background: c.surface, borderRadius: 10, border: `1px solid ${c.border}`, overflow: 'hidden' }}>
              <div style={{ padding: '14px 20px', borderBottom: `1px solid ${c.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontWeight: 700, color: c.text, fontSize: 14 }}>👥 Directorio de Pacientes</span>
                  <span style={{ color: c.muted, fontSize: 12, marginLeft: 8 }}>— usa el agente para consultar expedientes</span>
                </div>
                {tableMsg && <span style={{ color: '#ef4444', fontSize: 12 }}>{tableMsg}</span>}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', color: c.muted, textAlign: 'left' }}>
                      <th style={{ padding: '10px 16px', fontWeight: 600 }}>ID</th>
                      <th style={{ padding: '10px 16px', fontWeight: 600 }}>Nombre</th>
                      <th style={{ padding: '10px 16px', fontWeight: 600 }}>Condición</th>
                      <th style={{ padding: '10px 16px', fontWeight: 600 }}>Edad / Sexo</th>
                      <th style={{ padding: '10px 16px', fontWeight: 600 }}>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patients.length === 0 ? (
                      <tr><td colSpan={5} style={{ padding: '20px 16px', color: c.muted, textAlign: 'center' }}>Cargando pacientes...</td></tr>
                    ) : patients.map((p) => (
                      <tr key={p.id} style={{ borderTop: `1px solid ${c.border}` }}>
                        <td style={{ padding: '10px 16px', fontFamily: 'monospace', color: c.primary, fontSize: 12 }}>{p.id}</td>
                        <td style={{ padding: '10px 16px', fontWeight: 600, color: c.text }}>{p.nombre}</td>
                        <td style={{ padding: '10px 16px', color: c.muted }}>{p.condicion || '—'}</td>
                        <td style={{ padding: '10px 16px', color: c.muted }}>{p.edad ? `${p.edad} / ${p.sexo}` : '—'}</td>
                        <td style={{ padding: '10px 16px' }}>
                          {isDoctor ? (
                            <button
                              onClick={() => solicitarStepUp(p.id)}
                              style={{
                                background: '#fef9ef', border: '1px solid #f59e0b', color: '#d97706',
                                padding: '5px 12px', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                              }}>
                              🔒 Step-Up MFA
                            </button>
                          ) : (
                            <button
                              onClick={() => runAgent(`Revisa el estado de facturación del paciente ${p.id}.`)}
                              style={{
                                background: '#fff7ed', border: '1px solid #f59e0b', color: '#d97706',
                                padding: '5px 12px', borderRadius: 5, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                              }}>
                              💰 Ver Billing
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ══ JWT INSPECTOR (collapsed) ══ */}
            <details style={{ background: '#1e293b', borderRadius: 10, overflow: 'hidden', border: '1px solid #334155' }}>
              <summary style={{ padding: '12px 18px', cursor: 'pointer', color: '#64748b', fontSize: 13, fontFamily: 'monospace', userSelect: 'none', listStyle: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: '#f59e0b' }}>🔐</span> JWT Payload (ID Token) — click para expandir
              </summary>
              <div style={{ padding: '0 18px 18px', overflowX: 'auto' }}>
                <pre style={{ margin: 0, color: '#a6e22e', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.6 }}>
                  {JSON.stringify(user, null, 2)}
                </pre>
              </div>
            </details>

          </div>
        </div>
      </div>
    </>
  );
}
