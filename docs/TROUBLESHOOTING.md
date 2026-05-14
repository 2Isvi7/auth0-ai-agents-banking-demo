# Troubleshooting

Problemas que vas a encontrar la primera vez que corras el demo, y cómo resolverlos rápido.

> 💡 **Siempre ten los logs del API visibles.** El API imprime el JWT decodificado (scopes + amr) de cada request. 80% de los problemas los ves ahí.

---

## 🔑 Autenticación

### `401 Unauthorized` al llamar cualquier endpoint

**Síntomas:** Network tab muestra 401, logs del API dicen `Invalid token`.

**Causas comunes:**

| Causa | Fix |
|---|---|
| `AUDIENCE` no coincide entre API y portal | Que `AUDIENCE` (API) == `VITE_AUTH0_AUDIENCE` (portal) |
| `ISSUER_BASE_URL` mal formado | Debe ser `https://<tenant>.auth0.com` con `https://`, sin trailing slash |
| El token no incluye el audience | En el dashboard de Auth0, en la SPA, verifica que tenga autorizada la Acme Bank API (paso 2.7 de AUTH0-TENANT.md) |
| Tenant incorrecto | Verifica `VITE_AUTH0_DOMAIN` apunta al tenant correcto |

**Diagnóstico rápido:** copia el token de DevTools → [jwt.io](https://jwt.io). Mira el `aud`. Si no coincide con tu `AUDIENCE`, ese es el problema.

---

### `403 Forbidden` o `insufficient_scope`

**Síntomas:** Te logueas, pero al intentar iniciar un pago o aprobar, el API rechaza.

**Causas comunes:**

| Causa | Fix |
|---|---|
| Rol no asignado al usuario | User Management → Users → asignar rol correcto |
| RBAC desactivado en la API | APIs → Acme Bank API → Settings → RBAC **ON** + Add Permissions in Access Token **ON** |
| Usuario no tiene el scope en el JWT | Inspeccionar token en jwt.io, ver claim `scope` o `permissions` |

**Verifica:** el token del tesorero debe tener `iniciar:pago_internacional`. El del DG, `aprobar:pago_internacional`.

---

### El login redirige pero vuelve a mostrar login

**Síntomas:** El loop de login nunca termina.

**Causas comunes:**

| Causa | Fix |
|---|---|
| **Callback URL no registrada** | Applications → SPA → Settings → Allowed Callback URLs: `http://localhost:3000` |
| **Logout URL no registrada** | Mismo lugar → Allowed Logout URLs: `http://localhost:3000` |
| **Origins/CORS** | Mismo lugar → Allowed Web Origins: `http://localhost:3000` |

Las cuatro URLs de la SPA deben estar configuradas. Si no, el SDK falla silenciosamente.

---

## 🛡️ MFA y step-up

### El token del tesorero no tiene `amr: ['mfa']`

**Síntomas:** Tier 2 no funciona — el API no valida MFA.

**Causas comunes:**

| Causa | Fix |
|---|---|
| MFA no activada en el tenant | Security → Multi-factor Auth → activar Guardian/OTP |
| MFA policy en **Never** | Cambiar a **Always** o **Use Adaptive MFA** |
| El usuario nunca configuró MFA | Fuerza reconfiguración: User → Details → Multi-Factor Auth → Reset |

**Tip:** Para consistencia en demos, usa **Always**. Así `amr: ['mfa']` aparece en todos los logins.

---

### Step-up del DG no pide MFA

**Síntomas:** `/dg-aprobacion` no pregunta por biometría / MFA.

**Causas comunes:**

| Causa | Fix |
|---|---|
| La sesión del DG todavía tiene MFA fresh | Logout del DG y retry |
| `acr_values` no se está enviando | Revisa que `DGApproval.jsx` tenga `acr_values: 'http://schemas.openid.net/pape/policies/2007/06/multi-factor'` |
| Tenant no soporta ACR | En general cualquier tenant moderno sí — si es muy viejo, considera migrar o usar `prompt: 'login'` + `max_age: 0` |

---

## 📲 Guardian push

### Guardian push no llega

**El problema más común de la demo.** Tiene varias causas posibles, ataca en orden:

#### 1. ¿El DG tiene Guardian enrolado?

```bash
# Reemplaza con tus valores
curl -X POST "https://<TU-TENANT>.auth0.com/oauth/token" \
  -H 'Content-Type: application/json' \
  -d '{
    "grant_type":"client_credentials",
    "client_id":"<M2M_CLIENT_ID>",
    "client_secret":"<M2M_CLIENT_SECRET>",
    "audience":"https://<TU-TENANT>.auth0.com/api/v2/"
  }' | jq -r .access_token | tee /tmp/mgmt_token

curl -H "Authorization: Bearer $(cat /tmp/mgmt_token)" \
  "https://<TU-TENANT>.auth0.com/api/v2/users/<AUTH0_DG_USER_ID>/enrollments"
```

Si la respuesta es `[]` → el DG **no** tiene Guardian enrolado. Ir a [AUTH0-TENANT.md § 8](AUTH0-TENANT.md#8-enrollar-al-director-general-en-guardian-push).

Si hay un enrollment, verifica que `auth_method` sea `"push"`. Si dice `"otp"` o `"sms"`, ese enrollment **no sirve** para push — el DG necesita enrolar específicamente **Push Notification**.

#### 2. ¿El `AUTH0_DG_USER_ID` es correcto?

En el `.env` del API, debe coincidir exactamente con el user_id del DG en el dashboard (formato `auth0|XXXX`).

#### 3. ¿El M2M tiene permisos?

En el dashboard → Applications → M2M Guardian → APIs → Auth0 Management API → Permissions.

Debe tener al menos:

- `read:users`
- `update:guardian_enrollments` (crítico para el push)

Si falta `update:guardian_enrollments`, la llamada `POST /api/v2/guardian/enrollments/{id}/push-notification` devuelve 403.

#### 4. ¿Los logs del API qué dicen?

Deberías ver algo como:

```
✅ M2M token obtenido
📲 Guardian push — buscando enrollments para: auth0|...
📋 Enrollments [200]: [{"id":"push|dev_XXXX","auth_method":"push",...}]
📲 Enviando push al device: dev_XXXX (enrollment: push|dev_XXXX)
✅ Guardian push enviado [204] → URL: http://localhost:3000/dg-aprobacion?id=...
```

Si ves:

- `❌ getMgmtToken falló` → credenciales M2M malas o permisos faltantes
- `⚠️ Sin enrollments` → DG sin Guardian (ver arriba)
- `❌ Guardian push falló [403]` → permisos del M2M
- `❌ Guardian push falló [429]` → rate limit (espera ~1 min)

#### 5. ¿El teléfono tiene notificaciones activas?

- App Auth0 Guardian: permisos de notificación ON
- No-molestar: OFF o con excepción
- Batería / modo ahorro: puede bloquear push en background

---

### Guardian push llega, pero al tocarla no pasa nada

**Síntomas:** Push llega al DG, toca la notificación, pero no se abre la pantalla de aprobación.

**Causa:** Guardian push **no** contiene un deep link a `/dg-aprobacion` por defecto. Solo trae el `message`. El DG tiene que **abrir manualmente** la URL de aprobación.

**Flujo correcto de la demo:**

1. El DG ve la notificación (que funciona como aviso).
2. En paralelo (en un segundo browser, o en su laptop), abre `http://localhost:3000/dg-aprobacion?id=PAY-BB-XXXXX`.
3. Login como DG → aprobar.

> 💡 En producción real, el push iría a una app móvil propia con deep link. Esta demo simplifica eso.

**Workaround durante la demo:** ten una segunda ventana del browser con `/dg-aprobacion?id=...` lista antes de presentar.

---

## 🧠 Agente / LLM

### Error `401` o `500` en `/api/agente/chat`

**Causas comunes:**

| Causa | Fix |
|---|---|
| `OPENAI_API_KEY` inválida | Verifica en el provider |
| `OPENAI_BASE_URL` mal | Default OpenAI: `https://api.openai.com/v1`. Para proxies, verifica el path exacto |
| `AGENT_MODEL` inexistente | Lista de modelos válidos depende del provider. OpenAI: `gpt-4o-mini`, `gpt-4o`. Azure: el deployment name. Anthropic gateway: `claude-haiku-4-5`, etc. |

**Diagnóstico:** los logs del API imprimen la respuesta del LLM cuando falla.

---

### El agente responde pero nunca llama `iniciarPago`

**Síntomas:** dice "claro, procesando tu pago" pero no ejecuta.

**Causas comunes:**

| Causa | Fix |
|---|---|
| Modelo muy pequeño / no soporta tool calling | Usa uno que sí (GPT-4o-mini+, Claude Haiku/Sonnet+) |
| System prompt modificado | Restaura el `AGENT_SYSTEM_PROMPT` original — fuerza tool call inmediato |
| Prompt del usuario ambiguo | Sé explícito: "paga USD 5000 a X por Y" |

---

### El agente alucina saldos o tipos de cambio

**Causas comunes:**

| Causa | Fix |
|---|---|
| El agente no está llamando `consultarPosicion` / `consultarTipoCambio` | Reforzar en el prompt del usuario: "antes de pagar, consulta los saldos" |

Esto es comportamiento normal de LLMs cuando pueden elegir no usar tools. El system prompt intenta evitarlo, pero modelos chicos a veces fallan. Usa un modelo más capaz.

---

## 🔌 SSE / Streaming

### La respuesta del agente no aparece en el chat

**Síntomas:** El status badges aparecen, pero el texto final nunca llega.

**Causas comunes:**

| Causa | Fix |
|---|---|
| Proxy / CDN cerrando la conexión SSE | Si accedes desde localhost, no debería ser el caso. Detrás de un proxy, verifica que no haya buffering |
| Error no manejado en el loop del agente | Ver logs del API |
| CORS bloqueando EventSource | La API debe permitir el origin del portal (por default `http://localhost:3000`) |

---

### La pantalla de espera del tesorero no se actualiza al aprobar

**Síntomas:** DG aprueba, pero el tesorero sigue en el spinner.

**Causas comunes:**

| Causa | Fix |
|---|---|
| La conexión SSE se cerró | Refresca la ventana del tesorero — el hook reconecta |
| Reiniciaste el API entre medio | El estado en memoria se perdió — recrear el pago |
| Browser viejo sin soporte EventSource | Cualquier browser actual lo soporta. Verifica no estés en IE11 (je) |

---

## 🌐 CORS

### Error `CORS policy` en el browser

**Síntomas:** DevTools console muestra "blocked by CORS policy".

**Causas comunes:**

| Causa | Fix |
|---|---|
| API no configurada para ese origin | `acmebank-api/index.js` usa `cors()` con default `*` en dev; en producción especifica origins |
| Dashboard de Auth0 no tiene el origin | Applications → SPA → Allowed Origins (CORS): `http://localhost:3000` |

---

## 📦 Node / dependencias

### `SyntaxError` al arrancar el API

Probablemente estás en Node < 18. Express 5 requiere Node moderno.

```bash
node -v   # debe ser >= 20
```

---

### Vite no arranca en :3000

Si el puerto está ocupado, Vite cae al siguiente (:3001, :3002...). Problema: el API también está en 3001.

**Fix:** cambia el puerto del portal a uno libre:

```bash
cd acmebank-tesorero-portal
npm run dev -- --port 3002
```

Y actualiza las URLs en el dashboard de Auth0 (Callback, Logout, Origins) para que coincidan.

---

## 🆘 Cuando nada funciona

1. **Reinicia todo:** mata API + portal, corre de nuevo.
2. **Logout + login:** la sesión en Auth0 puede tener tokens viejos.
3. **Limpia localStorage y cookies** del dominio `localhost:3000`.
4. **Verifica env vars** — un typo puede pasar desapercibido. Compara con `.env.example`.
5. **Corre el checklist completo** en [CHECKLIST.md](CHECKLIST.md).
6. Si aún falla: abre un issue con:
   - Tu `node -v`, `npm -v`, SO
   - Output del log del API
   - Screenshot de DevTools Network + Console
   - Qué paso exacto falló

---

## 🧹 Tips de higiene

- Logs del API con `DEBUG=*` para más verbosidad (si lo necesitas, agrégalo manualmente).
- Usa el browser en modo incógnito para cada rol (tesorero vs DG) — evita mezclar sesiones.
- Cuando modifiques `.env`, **reinicia** el servicio: las variables no se recargan en caliente.
- Cuando modifiques código del API (`index.js`), **reinicia** también — no hay nodemon por default.
