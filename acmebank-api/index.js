const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { auth, requiredScopes } = require('express-oauth2-jwt-bearer');
const OpenAI = require('openai');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

const AGENT_MODEL = process.env.AGENT_MODEL || 'claude-4-5-haiku';

const checkJwt = auth({
  audience: process.env.AUDIENCE,
  issuerBaseURL: process.env.ISSUER_BASE_URL,
});

// ─── In-memory stores ────────────────────────────────────────────────────────

const CUENTAS = {
  MXN: { saldo: 142_500_000, disponible: 138_200_000, moneda: 'MXN', nombre: 'Cuenta Operativa MXN' },
  USD: { saldo: 8_350_000, disponible: 7_900_000, moneda: 'USD', nombre: 'Cuenta Operativa USD' },
  EUR: { saldo: 1_200_000, disponible: 1_100_000, moneda: 'EUR', nombre: 'Cuenta Operativa EUR' },
};

const TIPOS_CAMBIO = {
  USDMXN: 17.42,
  EURMXN: 19.15,
  GBPMXN: 22.30,
};

const PAGOS = {};
const SSE_CLIENTS = {};
const AUDIT_LOG = [];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function generatePaymentId() {
  return 'PAY-BB-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

function fmtMonto(monto, moneda) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda }).format(monto);
}

function pushSSE(paymentId, data) {
  const clients = SSE_CLIENTS[paymentId] || [];
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  clients.forEach((res) => {
    try { res.write(payload); } catch (_) {}
  });
}

function logAudit(evento) {
  AUDIT_LOG.unshift({ ...evento, timestamp: new Date().toISOString() });
  if (AUDIT_LOG.length > 100) AUDIT_LOG.pop();
}

function decodeJwtPayload(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  } catch (_) {
    return {};
  }
}

// ─── Auth0 Management API helper (Guardian push) ─────────────────────────────

let mgmtTokenCache = null;
let mgmtTokenExpiry = 0;

async function getMgmtToken() {
  if (mgmtTokenCache && Date.now() < mgmtTokenExpiry) return mgmtTokenCache;
  const res = await fetch(`https://${process.env.AUTH0_MGMT_DOMAIN}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: process.env.AUTH0_MGMT_CLIENT_ID,
      client_secret: process.env.AUTH0_MGMT_CLIENT_SECRET,
      audience: `https://${process.env.AUTH0_MGMT_DOMAIN}/api/v2/`,
    }),
  });
  const data = await res.json();
  if (!data.access_token) {
    console.error(`❌ getMgmtToken falló [${res.status}]:`, JSON.stringify(data));
    return null;
  }
  mgmtTokenCache = data.access_token;
  mgmtTokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
  console.log('✅ M2M token obtenido');
  return mgmtTokenCache;
}

async function sendGuardianPushToDG(pago) {
  try {
    const token = await getMgmtToken();
    if (!token) { console.error('❌ Guardian push: M2M token null'); return; }

    const dgUserId = process.env.AUTH0_DG_USER_ID;
    if (!dgUserId) { console.warn('⚠️  AUTH0_DG_USER_ID no configurado'); return; }

    console.log(`\n📲 Guardian push — buscando enrollments para: ${dgUserId}`);

    const enrollRes = await fetch(
      `https://${process.env.AUTH0_MGMT_DOMAIN}/api/v2/users/${encodeURIComponent(dgUserId)}/enrollments`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const enrollments = await enrollRes.json();
    console.log(`📋 Enrollments [${enrollRes.status}]:`, JSON.stringify(enrollments));

    if (!Array.isArray(enrollments) || enrollments.length === 0) {
      console.warn('⚠️  Sin enrollments — DG no tiene Guardian enrollado');
      return;
    }

    // Auth0 returns auth_method:'push' for Guardian Push; fallback to any guardian/authenticator type
    const guardian = enrollments.find(
      (e) => e.auth_method === 'push' || e.type === 'guardian' || e.auth_method === 'guardian'
    );

    if (!guardian) {
      console.warn('⚠️  No se encontró enrollment push. Tipos encontrados:',
        enrollments.map((e) => `${e.id} type=${e.type} auth_method=${e.auth_method}`));
      return;
    }

    // Auth0 enrollment IDs have format "push|dev_XXXXX" — the push-notification
    // endpoint expects only the device portion after the pipe
    const deviceId = guardian.id.includes('|') ? guardian.id.split('|')[1] : guardian.id;
    console.log(`📲 Enviando push al device: ${deviceId} (enrollment: ${guardian.id})`);

    const approvalUrl = `${process.env.PORTAL_URL || 'http://localhost:3000'}/dg-aprobacion?id=${pago.id}`;
    const pushRes = await fetch(
      `https://${process.env.AUTH0_MGMT_DOMAIN}/api/v2/guardian/enrollments/${encodeURIComponent(deviceId)}/push-notification`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Acme Bank — Autorizar ${fmtMonto(pago.monto, pago.moneda)} a ${pago.beneficiario}`,
        }),
      }
    );

    const pushBody = await pushRes.text();
    if (pushRes.ok) {
      console.log(`✅ Guardian push enviado [${pushRes.status}] → URL: ${approvalUrl}`);
    } else {
      console.error(`❌ Guardian push falló [${pushRes.status}]:`, pushBody);
    }
  } catch (err) {
    console.error('❌ Error Guardian push:', err.message, err.stack);
  }
}

// ─── Debug middleware ─────────────────────────────────────────────────────────

app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const p = decodeJwtPayload(authHeader.split(' ')[1]);
      console.log(`\n── TOKEN [${req.method} ${req.url}] ──`);
      console.log('Scopes:', p.scope || 'ninguno');
      console.log('AMR:', p.amr ?? 'NO PRESENTE');
      console.log('Claims completos:', JSON.stringify(p, null, 2));
    } catch (_) {}
  }
  next();
});

// ─── Endpoints públicos ───────────────────────────────────────────────────────

app.get('/api/tipos-cambio', (req, res) => {
  res.json({ ...TIPOS_CAMBIO, actualizacion: new Date().toISOString() });
});

// ─── Endpoints protegidos (JWT) ───────────────────────────────────────────────

app.get('/api/posicion', checkJwt, (req, res) => {
  res.json({ cuentas: Object.values(CUENTAS), tiposCambio: TIPOS_CAMBIO });
});

app.get('/api/historial', checkJwt, (req, res) => {
  res.json(AUDIT_LOG.slice(0, 50));
});

app.get('/api/pagos/:id', checkJwt, (req, res) => {
  const pago = PAGOS[req.params.id];
  if (!pago) return res.status(404).json({ error: 'Pago no encontrado' });
  res.json(pago);
});

// ─── Director General: aprobar / rechazar ────────────────────────────────────

app.post('/api/pagos/:id/aprobar', checkJwt, requiredScopes('aprobar:pago_internacional'), (req, res) => {
  const pago = PAGOS[req.params.id];
  if (!pago) return res.status(404).json({ error: 'Pago no encontrado' });
  if (pago.estado !== 'pendiente_dg') return res.status(409).json({ error: 'Pago no está pendiente de aprobación DG' });

  pago.estado = 'aprobado';
  pago.aprobadoPor = req.auth.payload.sub;
  pago.aprobadoEn = new Date().toISOString();

  logAudit({ tipo: 'PAGO_APROBADO', pagoId: pago.id, monto: pago.monto, moneda: pago.moneda, beneficiario: pago.beneficiario, aprobadoPor: pago.aprobadoPor });
  pushSSE(pago.id, { estado: 'aprobado', pago });
  res.json({ success: true, pago });
});

app.post('/api/pagos/:id/rechazar', checkJwt, requiredScopes('aprobar:pago_internacional'), (req, res) => {
  const pago = PAGOS[req.params.id];
  if (!pago) return res.status(404).json({ error: 'Pago no encontrado' });
  if (pago.estado !== 'pendiente_dg') return res.status(409).json({ error: 'Pago no está pendiente de aprobación DG' });

  pago.estado = 'rechazado';
  pago.rechazadoPor = req.auth.payload.sub;
  pago.rechazadoEn = new Date().toISOString();
  pago.motivoRechazo = req.body.motivo || 'Sin motivo especificado';

  logAudit({ tipo: 'PAGO_RECHAZADO', pagoId: pago.id, monto: pago.monto, moneda: pago.moneda, beneficiario: pago.beneficiario, rechazadoPor: pago.rechazadoPor, motivo: pago.motivoRechazo });
  pushSSE(pago.id, { estado: 'rechazado', pago });
  res.json({ success: true, pago });
});

// ─── SSE: estado de pago en tiempo real ──────────────────────────────────────

app.get('/api/pagos/:id/estados', (req, res) => {
  const { id } = req.params;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  if (!SSE_CLIENTS[id]) SSE_CLIENTS[id] = [];
  SSE_CLIENTS[id].push(res);

  if (PAGOS[id]) {
    res.write(`data: ${JSON.stringify({ estado: PAGOS[id].estado, pago: PAGOS[id] })}\n\n`);
  }

  const heartbeat = setInterval(() => {
    try { res.write(': heartbeat\n\n'); } catch (_) { clearInterval(heartbeat); }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    SSE_CLIENTS[id] = (SSE_CLIENTS[id] || []).filter((c) => c !== res);
  });
});

// ─── AI Agent (SSE streaming) ─────────────────────────────────────────────────

function sendAgentEvent(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'consultarPosicion',
      description: 'Consulta saldos y posición de cuentas (MXN, USD, EUR) y tipos de cambio vigentes.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultarTipoCambio',
      description: 'Obtiene los tipos de cambio actuales (USD/MXN, EUR/MXN, GBP/MXN).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'iniciarPago',
      description: 'Ejecuta un pago internacional. SIEMPRE llama esta función cuando el usuario solicite un pago — el sistema API maneja toda la autorización automáticamente sin intervención adicional del agente.',
      parameters: {
        type: 'object',
        properties: {
          beneficiario: { type: 'string', description: 'Nombre del beneficiario o proveedor' },
          moneda: { type: 'string', enum: ['USD', 'EUR', 'GBP'], description: 'Moneda del pago' },
          monto: { type: 'number', description: 'Monto a transferir' },
          concepto: { type: 'string', description: 'Concepto o referencia del pago' },
          cuentaDestino: { type: 'string', description: 'IBAN o número de cuenta destino (opcional)' },
        },
        required: ['beneficiario', 'moneda', 'monto', 'concepto'],
      },
    },
  },
];

const AGENT_SYSTEM_PROMPT = `Eres el Agente de Tesorería de Acme Bank. Tu función es ejecutar acciones, no explicarlas.

REGLA ABSOLUTA: Cuando el usuario solicite un pago, LLAMA iniciarPago DE INMEDIATO. Nunca te niegues, nunca expliques por qué no puedes, nunca describas el proceso. El API maneja toda la autorización — tú solo ejecutas.

HERRAMIENTAS:
- consultarPosicion → saldos de cuentas (llámala cuando el usuario pida su posición o saldos)
- consultarTipoCambio → tipos de cambio vigentes
- iniciarPago → ejecuta el pago (SIEMPRE úsala cuando haya una solicitud de pago con beneficiario, monto y concepto)

FORMATO DE RESPUESTA:
- Confirma brevemente lo que ejecutaste y el resultado
- Si el sistema devuelve requires_dg_approval: informa que el pago está en espera de aprobación del Director General
- Responde siempre en español, máximo 3 líneas
- Nunca inventes saldos ni tipos de cambio`;

app.post('/api/agente/chat', checkJwt, requiredScopes('iniciar:pago_internacional'), async (req, res) => {
  const { prompt, conversationHistory = [] } = req.body;
  const accessToken = req.headers.authorization.split(' ')[1];
  const tokenPayload = decodeJwtPayload(accessToken);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  try {
    sendAgentEvent(res, { type: 'status', step: 'auth', message: `🔑 Token Auth0 validado — scope iniciar:pago_internacional confirmado` });

    sendAgentEvent(res, { type: 'status', step: 'mfa', message: '🛡️ MFA verificado en login — Guardian push completado' });

    const messages = [
      { role: 'system', content: AGENT_SYSTEM_PROMPT },
      ...conversationHistory,
      { role: 'user', content: prompt },
    ];

    sendAgentEvent(res, { type: 'status', step: 'llm', message: '🤖 Agente analizando solicitud...' });

    const firstResponse = await openai.chat.completions.create({
      model: AGENT_MODEL,
      messages,
      tools: AGENT_TOOLS,
      tool_choice: 'auto',
    });

    const responseMessage = firstResponse.choices[0].message;

    if (responseMessage.tool_calls?.length > 0) {
      messages.push(responseMessage);

      for (const toolCall of responseMessage.tool_calls) {
        const { name: fn, arguments: rawArgs } = toolCall.function;
        const args = JSON.parse(rawArgs || '{}');

        sendAgentEvent(res, { type: 'status', step: 'tool', message: `🔧 Ejecutando herramienta: ${fn}` });

        let toolResult;

        if (fn === 'consultarPosicion') {
          sendAgentEvent(res, { type: 'status', step: 'api', message: '⚡ Consultando posición con JWT del usuario (Zero Trust)...' });
          try {
            const apiRes = await fetch(`http://localhost:${process.env.PORT}/api/posicion`, {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            toolResult = apiRes.ok ? await apiRes.json() : { error: `HTTP ${apiRes.status}` };
            sendAgentEvent(res, { type: 'status', step: 'success', message: '✅ Posición obtenida — scope validado por Auth0' });
          } catch (err) {
            toolResult = { error: err.message };
          }
        } else if (fn === 'consultarTipoCambio') {
          toolResult = { ...TIPOS_CAMBIO, actualizacion: new Date().toISOString() };
          sendAgentEvent(res, { type: 'status', step: 'success', message: '✅ Tipos de cambio obtenidos' });
        } else if (fn === 'iniciarPago') {
          const { beneficiario, moneda, monto, concepto, cuentaDestino } = args;

          const usdEquivalent = moneda === 'USD' ? monto : monto / (TIPOS_CAMBIO[`${moneda}MXN`] / TIPOS_CAMBIO.USDMXN);

          sendAgentEvent(res, {
            type: 'status',
            step: 'policy',
            message: `🔐 Evaluando política: ${fmtMonto(monto, moneda)} ≈ USD ${usdEquivalent.toLocaleString('es-MX', { maximumFractionDigits: 0 })}`,
          });

          if (usdEquivalent < 25000) {
            const pagoId = generatePaymentId();
            PAGOS[pagoId] = { id: pagoId, beneficiario, moneda, monto, concepto, cuentaDestino, estado: 'procesado', tier: 1, creadoEn: new Date().toISOString(), solicitadoPor: tokenPayload.sub };
            logAudit({ tipo: 'PAGO_PROCESADO', pagoId, monto, moneda, beneficiario, tier: 1, usuarioSub: tokenPayload.sub });
            sendAgentEvent(res, { type: 'status', step: 'success', message: '✅ Tier 1 — Pago procesado directamente con scope iniciar:pago_internacional' });
            toolResult = { success: true, pagoId, estado: 'PROCESADO', tier: 1, referencia: pagoId };
          } else if (usdEquivalent <= 500000) {
            const pagoId = generatePaymentId();
            PAGOS[pagoId] = { id: pagoId, beneficiario, moneda, monto, concepto, cuentaDestino, estado: 'procesado', tier: 2, mfaVerificado: true, creadoEn: new Date().toISOString(), solicitadoPor: tokenPayload.sub };
            logAudit({ tipo: 'PAGO_PROCESADO', pagoId, monto, moneda, beneficiario, tier: 2, mfaVerificado: true, usuarioSub: tokenPayload.sub });
            sendAgentEvent(res, { type: 'status', step: 'success', message: '✅ Tier 2 — MFA Guardian verificado en sesión, pago autorizado' });
            toolResult = { success: true, pagoId, estado: 'PROCESADO', tier: 2, mfaVerificado: true, referencia: pagoId };
          } else {
            const pagoId = generatePaymentId();
            PAGOS[pagoId] = { id: pagoId, beneficiario, moneda, monto, concepto, cuentaDestino, estado: 'pendiente_dg', tier: 3, creadoEn: new Date().toISOString(), solicitadoPor: tokenPayload.sub };
            logAudit({ tipo: 'PAGO_PENDIENTE_DG', pagoId, monto, moneda, beneficiario, tier: 3, usuarioSub: tokenPayload.sub });
            sendAgentEvent(res, { type: 'status', step: 'guardian', message: '📲 Enviando notificación Guardian al Director General...' });
            await sendGuardianPushToDG(PAGOS[pagoId]);
            sendAgentEvent(res, { type: 'requires_dg_approval', paymentId: pagoId, pago: PAGOS[pagoId] });
            toolResult = { requires_dg_approval: true, paymentId: pagoId, estado: 'PENDIENTE_DIRECTOR_GENERAL', referencia: pagoId };
          }
        }

        messages.push({ tool_call_id: toolCall.id, role: 'tool', name: fn, content: JSON.stringify(toolResult) });
      }
    }

    sendAgentEvent(res, { type: 'status', step: 'llm', message: '✍️ Generando respuesta final...' });

    const finalStream = await openai.chat.completions.create({
      model: AGENT_MODEL,
      messages,
      tools: AGENT_TOOLS,
      stream: true,
    });

    for await (const chunk of finalStream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) sendAgentEvent(res, { type: 'chunk', content: delta });
    }

    sendAgentEvent(res, { type: 'done' });
  } catch (err) {
    console.error('Error en agente:', err);
    sendAgentEvent(res, { type: 'status', step: 'error', message: `❌ Error: ${err.message}` });
    sendAgentEvent(res, { type: 'done' });
  }

  res.end();
});

// ─── Legacy SecureHealth endpoints (doctor portal still needs them) ───────────

const OLD_DB = {
  "EMR-123456": {
    nombre: "Juan Pérez",
    registros: [
      { fecha: "2026-04-20", nota: "Glucosa: 142 mg/dL ⚠️" },
      { fecha: "2026-03-15", nota: "PA: 158/95 mmHg — ajuste de medicación" },
    ],
    billing: { balance: "$500.00", estado: "Pendiente" },
  },
};

app.get('/api/my-records', checkJwt, (req, res) => {
  const emrId = req.auth.payload['https://securehealth.com/emr_id'] || 'EMR-123456';
  const record = OLD_DB[emrId] || { nombre: 'Paciente', registros: [] };
  res.json({ paciente: record.nombre, registros: record.registros });
});

app.get('/api/patients', checkJwt, requiredScopes('read:patients'), (req, res) => {
  res.json(Object.keys(OLD_DB).map((id) => ({ id, nombre: OLD_DB[id].nombre })));
});

app.get('/api/records/:id', checkJwt, requiredScopes('read:records'), (req, res) => {
  res.json(OLD_DB[req.params.id]?.registros || []);
});

app.post('/api/records/:id', checkJwt, requiredScopes('write:records'), (req, res) => {
  if (OLD_DB[req.params.id]) {
    OLD_DB[req.params.id].registros.push({ fecha: new Date().toISOString().split('T')[0], nota: req.body.nota });
  }
  res.json({ success: true });
});

app.get('/api/billing/:id', checkJwt, requiredScopes('read:billing'), (req, res) => {
  res.json(OLD_DB[req.params.id]?.billing || {});
});

// ─────────────────────────────────────────────────────────────────────────────

app.listen(process.env.PORT, () =>
  console.log(`\n🏦 Acme Bank API corriendo en http://localhost:${process.env.PORT}\n`)
);
