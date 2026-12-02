import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { BacktesterClient, configFromEnv } from './client.ts';
import { createServer } from './server.ts';

// Zagon prek stdio (kodirni agent ga zažene sam, glej .mcp.json). Na stdout gre samo protokol MCP,
// zato so sporočila za človeka na stderr.
const config = configFromEnv();
const server = createServer(new BacktesterClient(config));
await server.connect(new StdioServerTransport());
console.error(`backtester MCP strežnik teče (API: ${config.baseUrl}, račun: ${config.email})`);
