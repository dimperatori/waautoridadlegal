import { getMcpClient } from '../src/lib/mcp';

async function listTools() {
  try {
    console.log('Connecting to MCP...');
    const client = await getMcpClient();
    console.log('Fetching tools...');
    const tools = await client.listTools();
    console.log(JSON.stringify(tools, null, 2));
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

listTools();
