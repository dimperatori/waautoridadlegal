import { NextResponse } from 'next/server';
import { getSession, updateSession, deleteSession, clearAllSessions } from '@/lib/sessions';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const phone = searchParams.get('phone');
    
    if (!phone) {
      return NextResponse.json({ error: 'Phone parameter is required' }, { status: 400 });
    }

    const session = getSession(phone);
    return NextResponse.json(session);
  } catch (error: any) {
    console.error('Session fetch error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, keys } = body;

    if (!phone || !keys || !Array.isArray(keys)) {
      return NextResponse.json({ error: 'Invalid payload. Phone and keys[] required.' }, { status: 400 });
    }

    const updates: Record<string, null> = {};
    keys.forEach((k: string) => {
      updates[k] = null;
    });

    // name and phone should be preserved natively, but if the user explicitly wants them null, we pass it.
    // However, updateSession usually takes partial UserSession
    updateSession(phone, updates as any);

    return NextResponse.json({ success: true, updatedKeys: keys });
  } catch (error: any) {
    console.error('Clear slot error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const phone = searchParams.get('phone');

    if (!phone) {
      clearAllSessions();
      return NextResponse.json({ success: true, message: 'All sessions cleared.' });
    }

    deleteSession(phone);
    return NextResponse.json({ success: true, message: `Session for ${phone} deleted.` });
  } catch (error: any) {
    console.error('Delete session error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
