import { NextResponse } from 'next/server';
import { getAIModel } from '@/lib/ai';
import { getConfig } from '@/lib/config';
/**
 * POST Handler for Local Simulation Chat
 */
export async function POST(request: Request) {
  try {
    const { message, history } = await request.json();

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    // 1. Load Chatbot Configuration
    const { systemPrompt, ragContext, temperature } = getConfig();

    // 2. Load Current Session (for invisible slot injection)
    const testPhone = (getConfig() as any).testPhone || '34617633459';
    const { getSession } = await import('@/lib/sessions');
    const session = getSession(testPhone);

    const systemInstruction = `Datos actuales del cliente (CURRENT SLOTS):
- Nombre: ${session.name || 'No proporcionado'}
- Teléfono: ${session.phone || testPhone}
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
`;

    // 3. Initialize AI Model
    const model = await getAIModel({
      systemInstruction,
      temperature: temperature || 0.7,
    });

    // 3. Prepare Chat History for Gemini Format
    const geminiHistory = (history || []).map((msg: any) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }],
    }));

    // 4. Start Chat Session
    console.log(`Simulating AI response with memory (history length: ${geminiHistory.length})...`);
    const chatSession = model.startChat({
      history: geminiHistory,
    });

    let result;
    let retries = 0;
    const maxRetries = 3;

    while (retries < maxRetries) {
      try {
        result = await chatSession.sendMessage(message);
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
          const waitTime = retries * 2000; // 2s, 4s...
          console.warn(`Simulator AI Error (${apiError.status}), retrying ${retries}/${maxRetries} in ${waitTime}ms...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        } else {
          throw apiError;
        }
      }
    }

    let responseText = '';
    if (result && typeof (result.response as any).text === 'function') {
      responseText = (result.response as any).text();
    } else if (result) {
      responseText = result.response.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
    }

    // 5. Safety Auto-Parser (If AI drifts back to JSON)
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const potentialJson = JSON.parse(jsonMatch[0]);
        if (potentialJson.answer) {
          responseText = potentialJson.answer;
        }
      }
    } catch (e) { }

    // 5. Advanced Slot Extraction & Session Update (for Simulator)
    const updates: Partial<UserSession> = {};
    const slotMatch = responseText.match(/\[SLOTS:\s*([\s\S]*?)\]/i);
    if (slotMatch) {
      const { updateSession } = await import('@/lib/sessions');
      const slotsRaw = slotMatch[1];
      slotsRaw.split(',').forEach((part: string) => {
        const item = part.trim();
        if (!item.includes('=')) return;
        const [key, val] = item.split('=').map((s: string) => s.trim());
        if (key && val && val !== 'Unknown' && val !== 'Valor') {
          const k = key.toLowerCase().replace(/\s+/g, '_');
          
          // Mapping logic (Sync with whatsapp/route.ts)
          if (k === 'name' || k === 'nombre') updates.name = val;
          if (k === 'rate' || k === 'tasa' || k === 'alcohol_rate') updates.rate = val;
          if (k === 'city' || k === 'localidad') updates.city = val;
          if (k === 'city_real' || k === 'real_city') updates.city_real = val;
          if (k === 'citation_date' || k === 'fecha' || k === 'fecha_juicio') updates.citation_date = val;
          if (k === 'citation_time' || k === 'hora' || k === 'hora_juicio') updates.citation_time = val;
          if (k === 'priors' || k === 'antecedentes') updates.priors = val;
          if (k === 'work_status' || k === 'profession' || k === 'profesion') updates.work_status = val;
          if (k === 'needs_license_for_work' || k === 'depende_del_carnet') updates.needs_license_for_work = (val.toLowerCase() === 'true');
          if (k === 'main_concern' || k === 'preocupacion') updates.main_concern = val;
          if (k === 'currentconcernindex') updates.currentConcernIndex = parseInt(val) || null;
          if (k === 'calculated_price' || k === 'precio') updates.calculated_price = val;
          if (k === 'chosen_quota' || k === 'cuota') updates.chosen_quota = val;
          if (k === 'dependents' || k === 'cargas') updates.dependents = parseInt(val) || null;
          if (k === 'income_data' || k === 'ingresos') updates.income_data = val;
          if (k === 'has_citation' || k === 'tiene_citacion') updates.has_citation = (val.toLowerCase() === 'true' || val.toLowerCase() === 'si' || val.toLowerCase() === 'sí');
          if (k === 'contact_date_time' || k === 'horario_contacto') updates.contact_date_time = val;
        }
      });
      if (Object.keys(updates).length > 0) {
        updateSession(testPhone, updates);
        console.log(`Simulator: Updated slots for ${testPhone}:`, updates);
      }
    }

    // 6. Clean up [BLOQUE] markers, extra spacing and SLOTS tag
    const cleanedResponse = responseText
      .replace(/\[SLOTS:\s*([\s\S]*?)\]/i, '')
      .replace(/```json\s*([\s\S]*?)```/i, '')
      .replace(/\[\s*BLOQUE\s*\]/gi, '\n\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // 7. Return Response
    const fullDebugPrompt = `${systemInstruction}\n\n--- CONVERSATION HISTORY ---\n${history.map((m: any) => `${m.role.toUpperCase()}: ${m.text}`).join('\n')}\nUSER: ${message}`;
    
    return NextResponse.json({
      text: cleanedResponse,
      raw: responseText,
      prompt: fullDebugPrompt,
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('Simulation error:', error);
    return NextResponse.json({ error: 'Internal Server Error', message: error.message }, { status: 500 });
  }
}
