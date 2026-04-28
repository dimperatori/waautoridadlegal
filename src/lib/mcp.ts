import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables manually to ensure they are available in all contexts
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

let mcpClient: Client | null = null;

export async function getMcpClient() {
  if (mcpClient) return mcpClient;

  const mcpUrl = process.env.WASENDER_MCP_URL;
  const mcpToken = process.env.WASENDER_MCP_TOKEN;

  if (!mcpUrl || !mcpToken) {
    console.error('Current ENV keys:', Object.keys(process.env).filter(k => k.startsWith('WASENDER')));
    throw new Error('Missing WASENDER_MCP_URL or WASENDER_MCP_TOKEN in environment variables.');
  }

  // WasenderAPI MCP remote server prefers Streamable HTTP (POST-based initialization)
  // instead of the legacy SSE (GET-based initialization) which often returns 405.
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${mcpToken}`,
      },
    },
  });

  const client = new Client(
    {
      name: 'waautoridadlegal-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    }
  );

  console.log(`Connecting to Wasender MCP (Streamable HTTP) at ${mcpUrl}...`);
  await client.connect(transport);
  console.log('Connected to Wasender MCP!');

  mcpClient = client;
  return mcpClient;
}

/**
 * Helper to call a tool via MCP
 */
export async function callMcpTool(toolName: string, args: any) {
  try {
    const client = await getMcpClient();
    console.log(`Calling MCP Tool: ${toolName} with args:`, JSON.stringify(args, null, 2));

    const result = await client.callTool({
      name: toolName,
      arguments: args,
    });

    return result;
  } catch (error: any) {
    console.error(`Error calling MCP tool ${toolName}:`, error.message);
    // Reset client on connection error to force a reconnect next time
    mcpClient = null;
    throw error;
  }
}
