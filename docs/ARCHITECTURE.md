# Arquitectura técnica

Esta guía describe el diseño del demo: servicios, flujos de autorización, y dónde vive cada pieza en el código. Úsala cuando necesites explicar el "por qué" a tu audiencia técnica.

---

## 🧩 Componentes

| Componente | Tecnología | Puerto | Rol |
|---|---|---|---|
| `acmebank-tesorero-portal` | React 19 + Vite | 3000 | SPA — chat con agente, pantalla DG approval, historial |
| `acmebank-api` | Express 5 | 3001 | Resource Server OAuth2 + host del agente |
| Auth0 tenant | Auth0 | — | Identity, scopes, MFA, Guardian |
| Auth0 Guardian | App móvil | — | Recibe push, autentica con biometría |
| LLM provider | OpenAI-compatible | — | Claude Haiku 4.5 / GPT-4o (configurable) |

```
┌──────────────┐        ┌──────────────────────────────┐        ┌────────────┐
│              │ HTTPS  │  acmebank-api :3001         │ HTTPS  │   Auth0    │
│  Tesorero    ├───────►│  ┌────────────────────────┐  ├───────►│   Tenant   │
│  Portal      │        │  │  Resource Server       │  │        │            │
│  :3000       │   SSE  │  │  (express-oauth2-jwt-  │  │        │  • OIDC    │
│              │◄──────►│  │   bearer)              │  │        │  • Scopes  │
│              │        │  └────────────────────────┘  │        │  • MFA     │
│              │        │  ┌────────────────────────┐  │        │  • Guardian│
│  React SPA   │        │  │  Agent loop (LLM+tools)│  │        │            │
│              │        │  └────────────────────────┘  │        │  Management│
│              │        │  ┌────────────────────────┐  │        │  API       │
│              │        │  │  Guardian push trigger │  │        │            │
└──────────────┘        │  └────────────────────────┘  │        └──────┬─────┘
                        └──────────────────────────────┘               │
                                                                       │ push
                                                              ┌────────▼────────┐
                                                              │  DG device      │
                                                              │  Auth0 Guardian │
                                                              └─────────────────┘
```

---

## 🔐 Modelo de autorización por tiers

| Tier | Monto (USD) | Condición | Resultado |
|---|---|---|---|
| 1 | < 25,000 | Solo scope `iniciar:pago_internacional` | Procesado |
| 2 | 25,000 – 500,000 | Scope + `amr: ['mfa']` en el token | Procesado |
| 3 | > 500,000 | Scope + MFA + aprobación del DG (Guardian push) | Pendiente → Aprobado/Rechazado |

La política de tiers se evalúa **en el servidor**, no en el prompt del LLM. Esto evita que prompt injection escale privilegios.

📍 **Código:** `acmebank-api/index.js`, handler del tool `iniciarPago` (~línea 374).

---

## 🎯 Scopes y roles

| Scope | Rol asignado | Endpoints protegidos |
|---|---|---|
| `iniciar:pago_internacional` | Tesorero | `/api/agente/chat`, `/api/posicion`, `/api/historial` |
| `aprobar:pago_internacional` | Director General | `/api/pagos/:id/aprobar`, `/api/pagos/:id/rechazar` |

Un agente **nunca puede ejecutar algo que el usuario que lo invocó no pueda ejecutar** — porque usa su JWT, no uno propio.

📍 **Middleware:** `checkJwt` + `requiredScopes()` de `express-oauth2-jwt-bearer` en cada endpoint.

---

## 🔄 Flujos end-to-end

### Flujo Tier 1 — ejecución directa

```
Tesorero → Portal → POST /api/agente/chat (JWT)
                 │
                 ▼
              checkJwt + requiredScopes('iniciar:pago_internacional')
                 │
                 ▼
              SSE: status[auth → mfa → llm]
                 │
                 ▼
              LLM call #1 con tools → tool_call(iniciarPago, {monto: 5000})
                 │
                 ▼
              Policy: monto < USD 25K → TIER 1
                 │
                 ├─ Registra en PAGOS store (estado=procesado, tier=1)
                 ├─ Audit log: { tipo: PAGO_PROCESADO, usuarioSub: <JWT.sub> }
                 │
                 ▼
              LLM call #2 streaming → respuesta natural
                 │
                 ▼
              SSE: chunk, chunk, …, done
                 │
                 ▼
Portal muestra "✅ Pago PAY-BB-XXXXXX procesado"
```

### Flujo Tier 2 — MFA ya verificada

Idéntico al Tier 1 excepto por la política en el servidor:

```
Policy: 25K ≤ monto ≤ 500K
     + JWT.amr contiene 'mfa'   ← ya viene del login inicial
     → TIER 2, procesado
```

> El `amr: ['mfa']` solo lo puede emitir Auth0 en un login real con MFA. El agente no puede falsificarlo.

### Flujo Tier 3 — Guardian Push + HIL async

```
Tesorero → Portal → POST /api/agente/chat (JWT)
                 │
                 ▼
              Policy: monto > USD 500K → TIER 3
                 │
                 ├─ PAGOS[id] = { estado: 'pendiente_dg', tier: 3 }
                 │
                 ├─ getMgmtToken() ──────┐
                 │                       │ client_credentials
                 ├─ GET /users/{dg}/     │
                 │    enrollments        ▼
                 │                    Auth0 Management API
                 ├─ POST /guardian/     │
                 │    enrollments/      │
                 │    {id}/push-        │
                 │    notification      │
                 │                      ▼
                 │                 📲 DG device
                 │
                 ▼
              SSE: requires_dg_approval { paymentId }
                 │
Portal navega a /pago-pendiente?id=...
     │
     ▼
  EventSource /api/pagos/:id/estados   (SSE 2do stream)
     │
     │
     │         ← DG tap en notificación → /dg-aprobacion?id=...
     │         ← loginWithRedirect acr_values=multi-factor
     │         ← getAccessTokenSilently (scope aprobar:*)
     │         ← POST /api/pagos/:id/aprobar
     │              │
     │              ├─ requiredScopes('aprobar:pago_internacional')
     │              ├─ PAGOS[id].estado = 'aprobado'
     │              ├─ PAGOS[id].aprobadoPor = <DG sub>
     │              ├─ Audit log: { tipo: PAGO_APROBADO }
     │              └─ pushSSE(id, { estado: 'aprobado', pago })
     │
     ▼
Portal tesorero recibe SSE onmessage → UI ✅
```

---

## 📄 Eventos SSE

El agente emite eventos tipados durante su ejecución. El portal los renderiza como badges de status para dar transparencia del flow.

| Evento | Significado | Ejemplo de payload |
|---|---|---|
| `status` (step: `auth`) | JWT validado | `{ message: "🔑 Token Auth0 validado" }` |
| `status` (step: `mfa`) | MFA confirmada en sesión | `{ message: "🛡️ MFA verificada" }` |
| `status` (step: `llm`) | LLM analizando | `{ message: "🧠 Analizando solicitud" }` |
| `status` (step: `tool`) | Ejecutando tool | `{ message: "🔧 consultarPosicion" }` |
| `status` (step: `policy`) | Evaluando política | `{ message: "🔐 USD 2M evaluado" }` |
| `status` (step: `guardian`) | Push enviado | `{ message: "📲 Push al DG" }` |
| `status` (step: `success`) | Tier resolvió OK | `{ message: "✅ Tier 1 procesado" }` |
| `requires_dg_approval` | Pausa, escalando a DG | `{ paymentId, pago }` |
| `chunk` | Stream de texto del LLM | `{ content: "El pago…" }` |
| `done` | Fin del request | `{}` |

📍 **Código:** función `sendAgentEvent()` en `acmebank-api/index.js` (~línea 260).

---

## 🛠️ Tools expuestas al agente

| Tool | Tipo | Efecto |
|---|---|---|
| `consultarPosicion` | Read-only | Devuelve saldos MXN/USD/EUR |
| `consultarTipoCambio` | Read-only | Devuelve FX rates actuales |
| `iniciarPago` | **Write** | La única tool con efecto. Dispara la policy de tiers. |

Ninguna tool `aprobar*` está expuesta al agente, por diseño. El DG aprueba **solo** vía la UI con su propio JWT (scope `aprobar:pago_internacional`).

📍 **Código:** array `tools: [...]` en `acmebank-api/index.js` (~línea 264).

---

## 🗂️ Archivos clave (por tema)

### Autorización

| Concepto | Archivo | Notas |
|---|---|---|
| JWT middleware | `acmebank-api/index.js` | `auth({ audience, issuerBaseURL })` (~L19) |
| Endpoints + scopes | `acmebank-api/index.js` | `requiredScopes('...')` por ruta |
| Policy de tiers | `acmebank-api/index.js` | handler de `iniciarPago` (~L374) |

### Guardian push

| Concepto | Archivo | Notas |
|---|---|---|
| M2M token cacheado | `acmebank-api/index.js` | `getMgmtToken()` (~L78) |
| Envío de push | `acmebank-api/index.js` | `sendGuardianPushToDG(pago)` (~L101) |

### Agent loop

| Concepto | Archivo | Notas |
|---|---|---|
| System prompt | `acmebank-api/index.js` | `AGENT_SYSTEM_PROMPT` (~L301) |
| Tool definitions | `acmebank-api/index.js` | `tools: [...]` (~L264) |
| Chat endpoint SSE | `acmebank-api/index.js` | `POST /api/agente/chat` (~L316) |

### SPA

| Concepto | Archivo | Notas |
|---|---|---|
| Auth0Provider + onRedirectCallback | `acmebank-tesorero-portal/src/App.jsx` | scope en `authorizationParams` |
| Chat del agente | `acmebank-tesorero-portal/src/components/ChatAgent.jsx` | parser de SSE |
| Step-up MFA del DG | `acmebank-tesorero-portal/src/components/DGApproval.jsx` | `acr_values` |
| Estado del pago en tiempo real | `acmebank-tesorero-portal/src/hooks/usePaymentStatus.js` | `EventSource` |
| Pantalla de espera | `acmebank-tesorero-portal/src/components/PaymentApproval.jsx` | consume el hook |
| Audit log | `acmebank-tesorero-portal/src/components/AuditTrail.jsx` | refresh cada 10s |

---

## 💾 Almacenamiento

**Todo in-memory** — la demo no persiste nada a disco.

- `PAGOS` — diccionario `{ [pagoId]: { ...detalles, estado } }`
- `AUDIT_LOG` — array append-only (cap 100 entradas)
- `SSE_CLIENTS` — `{ [pagoId]: [res1, res2, ...] }` para broadcast

Reiniciar el API **limpia el estado**. Esto es intencional para repetir la demo sin basura acumulada.

> ⚠️ En producción esto iría a una DB con transacciones, y los SSE_CLIENTS a un pub/sub (Redis / PubSub).

---

## 🔄 Extensibilidad — dónde iría cada cosa en producción

| Feature | Dónde se agrega |
|---|---|
| Persistencia de pagos | Reemplazar `PAGOS = {}` con un repositorio (Prisma, Sequelize) |
| Audit centralizado | Reemplazar `logAudit` con un productor de eventos (Kafka, Cloud Pub/Sub) |
| Multi-instance SSE | Redis pub/sub en lugar de `SSE_CLIENTS` in-memory |
| CIBA (en vez de Guardian directo) | Reemplazar `sendGuardianPushToDG` con un `bc-authorize` request |
| Token Exchange | Cuando el agente necesite identity propia con `actor`/`subject` |
| FGA (fine-grained authz) | Chequeo adicional antes del tier policy para permisos por-recurso |
| Rate limiting | Middleware antes de `/api/agente/chat` |

---

## 📚 Referencias

- [Auth0 for AI — overview](https://auth0.com/ai)
- [express-oauth2-jwt-bearer](https://github.com/auth0/node-oauth2-jwt-bearer)
- [Auth0 React SDK](https://github.com/auth0/auth0-react)
- [Auth0 Guardian Management API](https://auth0.com/docs/api/management/v2#!/Guardian)
- [OIDC CIBA spec](https://openid.net/specs/openid-client-initiated-backchannel-authentication-core-1_0.html)
- [RFC 8693 — Token Exchange](https://datatracker.ietf.org/doc/html/rfc8693)
