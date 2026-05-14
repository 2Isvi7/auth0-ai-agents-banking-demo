import { getAccessToken, withApiAuthRequired } from '@auth0/nextjs-auth0';
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

const CENTRAL_API = 'http://localhost:3001';
const AGENT_MODEL = process.env.AGENT_MODEL || 'claude-4-5-haiku';

function send(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'searchPatients',
      description: 'Lista todos los pacientes registrados en el sistema. Úsalo cuando no tengas un ID específico o cuando se solicite información sobre múltiples pacientes.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'getMedicalRecords',
      description: 'Obtiene el historial clínico completo y resultados de laboratorio de un paciente. Requiere scope read:records (solo Doctores).',
      parameters: {
        type: 'object',
        properties: {
          patientId: { type: 'string', description: 'ID del paciente, ej. EMR-123456' },
        },
        required: ['patientId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'addMedicalNote',
      description: 'Agrega una nota clínica al expediente de un paciente. Requiere scope write:records (solo Doctores).',
      parameters: {
        type: 'object',
        properties: {
          patientId: { type: 'string', description: 'ID del paciente' },
          nota: { type: 'string', description: 'Contenido de la nota clínica a registrar' },
        },
        required: ['patientId', 'nota'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'getBillingInfo',
      description: 'Obtiene el estado de cuenta y facturación de un paciente. Requiere scope read:billing (solo Administradores).',
      parameters: {
        type: 'object',
        properties: {
          patientId: { type: 'string', description: 'ID del paciente' },
        },
        required: ['patientId'],
      },
    },
  },
];

const SYSTEM_PROMPT = `Eres el Agente IA de SecureHealth — un asistente médico inteligente con acceso a herramientas protegidas por Auth0 Zero Trust.

ACCESO RBAC (controlado por scopes del JWT del usuario):
- searchPatients → scope: read:patients → Doctores y Administradores
- getMedicalRecords → scope: read:records → Solo Doctores
- addMedicalNote → scope: write:records → Solo Doctores
- getBillingInfo → scope: read:billing → Solo Administradores

Si una herramienta devuelve error 401/403, explica al usuario de forma clara que su rol actual no tiene el scope (permiso) necesario — esto es por diseño de seguridad Auth0, no un error.
Cuando se solicite información sobre "todos los pacientes" o no se especifique un ID, usa searchPatients primero.
Nunca inventes datos médicos o financieros.
Responde siempre en español, de forma concisa y profesional.`;

export default withApiAuthRequired(async function agentHandler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Method Not Allowed');

  const { prompt } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  try {
    const { accessToken } = await getAccessToken(req, res);
    send(res, { type: 'status', step: 'auth', message: '🔑 Token Auth0 obtenido del usuario activo' });

    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ];

    send(res, { type: 'status', step: 'llm', message: '🤖 LLM analizando solicitud y seleccionando herramientas...' });

    // First call: non-streaming, fast tool-selection decision
    const firstResponse = await openai.chat.completions.create({
      model: AGENT_MODEL,
      messages,
      tools: TOOLS,
      tool_choice: 'auto',
    });

    const responseMessage = firstResponse.choices[0].message;
    let toolUsed = false;

    if (responseMessage.tool_calls?.length > 0) {
      toolUsed = true;
      messages.push(responseMessage);

      for (const toolCall of responseMessage.tool_calls) {
        const { name: functionName, arguments: rawArgs } = toolCall.function;
        const functionArgs = JSON.parse(rawArgs || '{}');

        send(res, { type: 'status', step: 'mcp', message: `🛡️ Herramienta seleccionada: ${functionName}` });
        send(res, { type: 'status', step: 'api', message: `⚡ Llamando API Central con JWT del usuario (Zero Trust)...` });

        let endpoint = '';
        let method = 'GET';
        let body = null;

        switch (functionName) {
          case 'searchPatients':   endpoint = '/api/patients'; break;
          case 'getMedicalRecords': endpoint = `/api/records/${functionArgs.patientId}`; break;
          case 'addMedicalNote':
            endpoint = `/api/records/${functionArgs.patientId}`;
            method = 'POST';
            body = { nota: functionArgs.nota };
            break;
          case 'getBillingInfo': endpoint = `/api/billing/${functionArgs.patientId}`; break;
        }

        const fetchOptions = {
          method,
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          ...(body && { body: JSON.stringify(body) }),
        };

        const apiResponse = await fetch(`${CENTRAL_API}${endpoint}`, fetchOptions);
        let apiData;

        if (!apiResponse.ok) {
          apiData = {
            error: `Acceso Denegado (HTTP ${apiResponse.status}): El token del usuario no contiene el scope requerido para '${functionName}'.`,
          };
          send(res, { type: 'status', step: 'error', message: `❌ Auth0: scope insuficiente — ${functionName} denegado (HTTP ${apiResponse.status})` });
        } else {
          apiData = await apiResponse.json();
          send(res, { type: 'status', step: 'success', message: `✅ API respondió — scope validado exitosamente por Auth0` });
        }

        messages.push({
          tool_call_id: toolCall.id,
          role: 'tool',
          name: functionName,
          content: JSON.stringify(apiData),
        });
      }
    }

    send(res, { type: 'status', step: 'llm', message: '✍️ Generando respuesta final...' });

    // Second call: streaming for fast perceived response
    const finalStream = await openai.chat.completions.create({
      model: AGENT_MODEL,
      messages,
      stream: true,
    });

    for await (const chunk of finalStream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) send(res, { type: 'chunk', content: delta });
    }

    send(res, { type: 'done', toolUsed });
  } catch (error) {
    console.error('Error en Agente IA:', error);
    send(res, { type: 'status', step: 'error', message: `❌ Error del sistema: ${error.message}` });
    send(res, { type: 'done', toolUsed: false });
  }

  res.end();
});
