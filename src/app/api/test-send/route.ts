import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { callMcpTool } from '@/lib/mcp';
import { updateSession, DEFAULT_SESSION_DATA } from '@/lib/sessions';

export async function POST(request: Request) {
  try {
    const config = getConfig();
    const { initialMessage, testPhone } = config;

    if (!initialMessage || !testPhone) {
      return NextResponse.json({ error: 'Initial message and test phone must be configured.' }, { status: 400 });
    }

    console.log(`Sending manual MCP test message to ${testPhone} and clearing session.`);

    // RESET SESSION ON WELCOME
    updateSession(testPhone, DEFAULT_SESSION_DATA);

    let cleanedResponse = initialMessage
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const segments = cleanedResponse.split(/\[\s*BLOQUE\s*\]/gi).map(s => s.trim()).filter(s => s.length > 0);
    console.log(`Initial Message: Segmented into ${segments.length} blocks.`);

    try {
      let mcpResult;
      for (let i = 0; i < segments.length; i++) {
        mcpResult = await callMcpTool('send_text_message', {
          to: testPhone,
          text: segments[i],
          session_id: process.env.WASENDER_SESSION_ID,
        });

        // Add a delay between messages to maintain order
        if (i < segments.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }

      console.log('MCP Test results:', mcpResult);
      return NextResponse.json({ success: true, message: 'Test message sent successfully via MCP!' });
    } catch (mcpError: any) {
      console.error('MCP Manual send failed:', mcpError);
      return NextResponse.json({ error: 'MCP Tool Error', details: mcpError.message }, { status: 500 });
    }

  } catch (error: any) {
    console.error('Test-send processing error:', error);
    return NextResponse.json({ error: 'Internal Server Error', message: error.message }, { status: 500 });
  }
}
