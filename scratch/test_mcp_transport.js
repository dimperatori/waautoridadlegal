const mcpUrl = 'https://wasenderapi.com/mcp';
const mcpToken = '842bf21f1a65a2af1cd0dcf406fa9165cf9650f01a7f1afc167ac691deb97164';

async function testConnection() {
  console.log('Testing GET (SSE)...');
  try {
    const res = await fetch(mcpUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${mcpToken}`,
        'Accept': 'text/event-stream'
      }
    });
    console.log('GET Status:', res.status);
    console.log('GET Headers:', JSON.stringify(Object.fromEntries(res.headers.entries()), null, 2));
  } catch (e) {
    console.log('GET Error:', e.message);
  }

  console.log('\nTesting POST (Streamable HTTP)...');
  try {
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${mcpToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } })
    });
    console.log('POST Status:', res.status);
    console.log('POST Headers:', JSON.stringify(Object.fromEntries(res.headers.entries()), null, 2));
    const body = await res.text();
    console.log('POST Body:', body.slice(0, 200));
  } catch (e) {
    console.log('POST Error:', e.message);
  }
}

testConnection();
