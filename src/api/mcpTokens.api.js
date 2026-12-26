// src/api/mcpTokens.api.js
// Requests to /api/mcp-tokens: the personal tokens that connect an AI app to
// UniCred. Each returns the standard { success, message, data } envelope.
import client from './client'

/** The full token is only ever in this response; the backend stores a hash. */
export const createMcpToken = (payload) =>
  client.post('/api/mcp-tokens', payload).then((res) => res.data)

export const getMcpTokens = () =>
  client.get('/api/mcp-tokens').then((res) => res.data)

export const revokeMcpToken = (id) =>
  client.delete(`/api/mcp-tokens/${id}`).then((res) => res.data)
