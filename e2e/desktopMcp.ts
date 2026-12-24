import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'

export async function localPort() {
  const server = createServer()
  await new Promise<void>((ready, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', ready)
  })
  const { port } = server.address() as AddressInfo
  await new Promise<void>((ready) => server.close(() => ready()))
  return port
}

export async function connect(endpoint: string, token: string) {
  const client = new Client({ name: 'desktop-test-client', version: '1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(endpoint), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    })
  )
  return client
}
