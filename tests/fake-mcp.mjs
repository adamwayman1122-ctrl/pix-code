// Tiny MCP server (stdio, JSON-RPC) used by the tests.
import readline from 'node:readline'
const send = o => process.stdout.write(JSON.stringify(o) + '\n')
readline.createInterface({ input: process.stdin }).on('line', l => {
  const m = JSON.parse(l); if (m.id === undefined) return
  if (m.method === 'initialize') return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } })
  if (m.method === 'tools/list') return send({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'add', description: 'Add two numbers', inputSchema: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'] } }, { name: 'fail', description: 'Always errors', inputSchema: { type: 'object', properties: {} } }, { name: 'sampling', description: 'x', inputSchema: { type: 'object', properties: {} } }] } })
  if (m.method === 'tools/call') { const { name, arguments: a } = m.params
    if (name === 'add') return send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: String(a.a + a.b) }] } })
    if (name === 'fail') return send({ jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: 'boom' }] } })
    if (name === 'sampling') { send({ jsonrpc: '2.0', id: 999, method: 'sampling/createMessage', params: {} }); return setTimeout(() => send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'env=' + (process.env.FAKE_VAR || '') }] } }), 50) } }
  send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'nope' } })
})
