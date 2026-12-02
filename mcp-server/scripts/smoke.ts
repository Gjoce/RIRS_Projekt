// Preverjanje povezave: zažene MCP strežnik prek stdio (tako kot agent), izpiše orodja in vire ter pokliče
// list_reference_data. Uporablja iste okoljske spremenljivke kot strežnik.
//   BACKTESTER_API_URL=http://localhost:18080 BACKTESTER_EMAIL=... BACKTESTER_PASSWORD=... npm run smoke
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../src/main.ts', import.meta.url))],
  env: { ...process.env } as Record<string, string>,
  stderr: 'inherit',
});
const client = new Client({ name: 'smoke', version: '1.0.0' });
await client.connect(transport);

console.log('orodja:', (await client.listTools()).tools.map((t) => t.name).join(', '));
console.log('viri:', (await client.listResources()).resources.map((r) => r.uri).join(', '));
const res = await client.callTool({ name: 'list_reference_data', arguments: { kind: 'instruments' } });
const text = (res.content as { text: string }[])[0]!.text;
console.log(res.isError ? `NAPAKA: ${text}` : `list_reference_data: ${text.slice(0, 300)}…`);
await client.close();
process.exit(res.isError ? 1 : 0);
