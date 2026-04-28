import { NextResponse } from 'next/server';
import { saveConfig, getConfig } from '@/lib/config';

export async function GET() {
  const config = getConfig();
  return NextResponse.json(config);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { systemPrompt, ragContext, initialMessage, testPhone, temperature } = body;

    // Basic validation
    if (
      typeof systemPrompt !== 'string' || 
      typeof ragContext !== 'string' ||
      typeof initialMessage !== 'string' ||
      typeof testPhone !== 'string' ||
      typeof temperature !== 'number'
    ) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    saveConfig({ systemPrompt, ragContext, initialMessage, testPhone, temperature });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
