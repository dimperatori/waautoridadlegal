const mcpUrl = 'https://wasenderapi.com/mcp';
const mcpToken = '842bf21f1a65a2af1cd0dcf406fa9165cf9650f01a7f1afc167ac691deb97164';

async function testMcpPostWithAccept() {
  console.log('Testing MCP POST with Bearer token and Accept: application/json...');
  try {
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${mcpToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'test', version: '1.0' }
        }
      })
    });
    console.log('Status:', res.status);
    const body = await res.text();
    console.log('Response:', body);
  } catch (e) {
    console.log('Error:', e.message);
  }
}

testMcpPostWithAccept();
