import { NextResponse } from 'next/server';
import { getAIModel } from '@/lib/ai';
import { getConfig } from '@/lib/config';
import { callMcpTool } from '@/lib/mcp';
import { getSession, updateSession, UserSession, DEFAULT_SESSION_DATA } from '@/lib/sessions';
import { isDuplicateMessage } from '@/lib/idempotency';

/**
 * GET Handler for Webhook Verification
 */
export async function GET() {
  return NextResponse.json({
    status: 'active',
    message: 'Wasender Webhook endpoint is reachable!',
    timestamp: new Date().toISOString()
  });
}

/**
 * POST Handler for Incoming WhatsApp Messages
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-webhook-signature');
    const secret = process.env.WASENDER_WEBHOOK_SECRET;

    // 1. Signature Verification
    if (secret) {
      if (!signature || signature !== secret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const payload = JSON.parse(rawBody);

    // 2. CRITICAL: Ignore messages sent by the bot itself
    const isFromMe =
      payload.data?.messages?.key?.fromMe === true ||
      payload.data?.messages?.[0]?.key?.fromMe === true ||
      payload.data?.fromMe === true;

    if (isFromMe) {
      return NextResponse.json({ status: 'ignored', reason: 'Self-sent message' });
    }

    // 3. Payload Parsing
    const data = payload.data || {};
    const msgData = Array.isArray(data.messages) ? data.messages[0] : data.messages || data;

    const sender =
      msgData.key?.senderPn?.split('@')[0] ||
      msgData.key?.remoteJid?.split('@')[0] ||
      payload.sessionId;

    // 3.1 Normalize sender (remove + and keep only digits)
    const normalizedSender = (sender || '').replace(/\D/g, '');

    const incomingMessage =
      msgData.messageBody ||
      msgData.message?.conversation ||
      msgData.message?.extendedTextMessage?.text;

    if (!normalizedSender || !incomingMessage) {
      return NextResponse.json({ status: 'ignored', reason: 'Unparseable message' });
    }

    // 3.5. Idempotency Check
    const msgId = msgData.key?.id;
    if (msgId && isDuplicateMessage(msgId)) {
      return NextResponse.json({ status: 'ignored', reason: 'Duplicate message ID' });
    }

    console.log(`Processing message from ${normalizedSender}: "${incomingMessage}"`);

    // 4. Load Session & Configuration
    let session = getSession(normalizedSender);
    const greetings = ['menu', 'empezar', 'inicio', 'reiniciar', 'reset'];
    const isGreeting = greetings.some(g => incomingMessage.toLowerCase().trim() === g);
    const now = new Date().getTime();
    const expiryTime = 30 * 60 * 1000; // 30 minutes for fresh start

    if (isGreeting || (session.lastUpdate && (now - new Date(session.lastUpdate).getTime() > expiryTime))) {
      console.log(`[Sessions] Resetting session for ${normalizedSender} (Trigger: ${isGreeting ? 'Greeting' : 'Timeout'}).`);
      session = updateSession(normalizedSender, DEFAULT_SESSION_DATA);
    }

    const { systemPrompt, ragContext, temperature } = getConfig();

    // 5. Initialize AI Model
    const model = await getAIModel({
      systemInstruction: `Datos actuales del cliente (CURRENT SLOTS):
- Nombre: ${session.name || 'No proporcionado'}
- Teléfono: ${session.phone || normalizedSender}
- Tasa de Alcohol: ${session.rate || 'No proporcionado'}
- Localidad/Ciudad: ${session.city || 'No proporcionado'}
- Ciudad Real (Partido Judicial): ${session.city_real || 'No proporcionado'}
- Fecha Juicio: ${session.citation_date || 'No proporcionado'}
- Hora Juicio: ${session.citation_time || 'No proporcionado'}
- Antecedentes: ${session.priors || 'No proporcionado'}
- Situación Laboral/Profesión: ${session.work_status || 'No proporcionado'}
- ¿Depende del carnet para trabajar?: ${session.needs_license_for_work === null ? 'No proporcionado' : (session.needs_license_for_work ? 'SÍ' : 'NO')}
- Preocupación Principal: ${session.main_concern || 'No proporcionado'}
- Índice de Preocupación: ${session.currentConcernIndex === null ? 'No proporcionado' : session.currentConcernIndex}
- Precio Calculado: ${session.calculated_price || 'No proporcionado'}
- Cuota Elegida: ${session.chosen_quota || 'No proporcionado'}

---

SYSTEM RULES & IDENTITY:
${systemPrompt}

---

KNOWLEDGE BASE (RAG):
${ragContext}
`,
      temperature: temperature || 0.7,
    });

    // 6. Generate AI Response
    console.log(`Generating AI response (temp: ${temperature})...`);
    let result;
    let retries = 0;
    const maxRetries = 3;

    while (retries < maxRetries) {
      try {
        result = await model.generateContent(incomingMessage);
        break; // Success
      } catch (apiError: any) {
        const msg = apiError.message || '';
        if (
          apiError.status === 503 ||
          apiError.status === 429 ||
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('high demand') ||
          msg.includes('Resource exhausted')
        ) {
          retries++;
          if (retries >= maxRetries) throw apiError;
          const waitTime = retries * 3000; // 3s, 6s...
          console.warn(`Gemini API Quota/Service Error (429/503), retrying ${retries}/${maxRetries} in ${waitTime}ms...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        } else {
          throw apiError;
        }
      }
    }
    let responseText = '';
    if (typeof (result.response as any).text === 'function') {
      responseText = (result.response as any).text();
    } else {
      responseText = result.response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
    }

    console.log(`AI Raw Output: ${responseText}`);

    // 7. Advanced Slot Extraction & Session Update
    const updates: Partial<UserSession> = {};

    // 7a. Try extracting from [SLOTS: ...] tag
    const slotMatch = responseText.match(/\[SLOTS:\s*([\s\S]*?)\]/i);
    if (slotMatch) {
      const slotsRaw = slotMatch[1];
      console.log(`Found SLOTS tag: ${slotsRaw}`);
      slotsRaw.split(',').forEach((part: string) => {
        const item = part.trim();
        if (!item.includes('=')) return;
        const [key, val] = item.split('=').map((s: string) => s.trim());
        if (key && val && val !== 'Unknown' && val !== 'Valor') {
          processSlot(key, val, updates);
        }
      });
    }

    // 7b. Try extracting from JSON code block
    const jsonMatch = responseText.match(/```json\s*([\s\S]*?)```/i);
    if (jsonMatch) {
      try {
        const jsonData = JSON.parse(jsonMatch[1]);
        console.log(`Found JSON block:`, jsonData);
        Object.entries(jsonData).forEach(([key, val]) => {
          if (val !== 'Unknown' && val !== 'Valor' && val !== null) {
            processSlot(key, String(val), updates);
          }
        });
      } catch (e) {
        console.error('Failed to parse JSON slot block:', e);
      }
    }

    if (Object.keys(updates).length > 0) {
      updateSession(normalizedSender, updates);
      console.log(`Successfully updated slots for ${normalizedSender}:`, updates);
    }

    // 8. Clean up response for WhatsApp
    responseText = responseText
      .replace(/\[SLOTS:\s*([\s\S]*?)\]/i, '')
      .replace(/```json\s*([\s\S]*?)```/i, '')
      .trim();
    /**
     * Helper to map AI keys to Session keys and handle types
     */
    function processSlot(key: string, val: string, target: Partial<UserSession>) {
      const k = key.toLowerCase().replace(/\s+/g, '_');
      
      // Map common AI labels to our keys
      const mapping: Record<string, keyof UserSession> = {
        'name': 'name',
        'nombre': 'name',
        'rate': 'rate',
        'alcohol_rate': 'rate',
        'tasa': 'rate',
        'city': 'city',
        'localidad': 'city',
        'real_city': 'city_real',
        'city_real': 'city_real',
        'citation_date': 'citation_date',
        'fecha': 'citation_date',
        'fecha_juicio': 'citation_date',
        'citation_time': 'citation_time',
        'hora': 'citation_time',
        'hora_juicio': 'citation_time',
        'priors': 'priors',
        'antecedentes': 'priors',
        'work_status': 'work_status',
        'profession': 'work_status',
        'profesion': 'work_status',
        'needs_license_for_work': 'needs_license_for_work',
        'depende_del_carnet': 'needs_license_for_work',
        'main_concern': 'main_concern',
        'preocupacion': 'main_concern',
        'currentconcernindex': 'currentConcernIndex',
        'calculated_price': 'calculated_price',
        'precio': 'calculated_price',
        'chosen_quota': 'chosen_quota',
        'cuota': 'chosen_quota',
        'dependents': 'dependents',
        'cargas': 'dependents',
        'income_data': 'income_data',
        'ingresos': 'income_data',
        'has_citation': 'has_citation',
        'tiene_citacion': 'has_citation',
        'contact_date_time': 'contact_date_time',
        'horario_contacto': 'contact_date_time'
      };

      const finalKey = mapping[k] || k as keyof UserSession;

      // Handle Booleans
      if (['needs_license_for_work', 'dependents', 'has_citation'].includes(finalKey)) {
        const lowerVal = val.toLowerCase();
        target[finalKey] = (lowerVal === 'true' || lowerVal === 'si' || lowerVal === 'sí' || lowerVal === 'sì' || lowerVal === 'yes') as any;
      }
      // Handle Numbers
      else if (['calculated_price', 'currentConcernIndex'].includes(finalKey)) {
        const num = parseInt(val.replace(/[^\d]/g, ''), 10);
        if (!isNaN(num)) target[finalKey] = num as any;
      }
      // Handle Strings
      else {
        target[finalKey as any] = val as any;
      }
    }

    // Spacing cleanup
    let cleanedResponse = responseText
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    let segments = cleanedResponse.split(/\[\s*BLOQUE\s*\]/gi).map(s => s.trim()).filter(s => s.length > 0);

    // Auto-fallback: If the AI ignored the [BLOQUE] instruction but used paragraphs, split them anyway
    if (segments.length === 1 && cleanedResponse.includes('\n\n')) {
      segments = cleanedResponse.split(/\n\n+/g).map(s => s.trim()).filter(s => s.length > 0);
    }

    console.log(`AI Response (Final): Segmented into ${segments.length} blocks.`);

    // 8. Send reply via MCP
    try {
      for (let i = 0; i < segments.length; i++) {
        await callMcpTool('send_text_message', {
          to: sender,
          text: segments[i],
          session_id: process.env.WASENDER_SESSION_ID,
        });

        // Add a delay between messages to maintain order
        if (i < segments.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }
      return NextResponse.json({ success: true });
    } catch (mcpError: any) {
      console.error('MCP Tool Call failed:', mcpError.message);
      return NextResponse.json({ error: 'MCP Tool Call failed', ai_response: cleanedResponse }, { status: 500 });
    }

  } catch (error: any) {
    console.error('Webhook processing error:', error);
    try { require('fs').writeFileSync('./scratch/last_error.txt', error?.stack || error?.message || String(error)); } catch (e) { }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
