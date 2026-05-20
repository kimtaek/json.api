import { readFileSync } from 'node:fs'
import { timingSafeEqual } from 'node:crypto'
import fp from 'fastify-plugin'

function loadCredentials(path) {
  let raw
  try {
    raw = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`credentials file not found: ${path}`)
  }

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(`credentials file is not valid JSON: ${path}`)
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`credentials file must be a JSON array`)
  }

  const map = new Map()
  for (const entry of parsed) {
    if (!entry.clientId || !entry.clientSecret) {
      throw new Error(`each credential entry must have clientId and clientSecret`)
    }
    map.set(entry.clientId, entry.clientSecret)
  }

  return map
}

function safeCompare(a, b) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) {
    // Still run timingSafeEqual to avoid length-based timing leak
    timingSafeEqual(bufA, Buffer.alloc(bufA.length))
    return false
  }
  return timingSafeEqual(bufA, bufB)
}

async function authPlugin(fastify, options) {
  const credentialsPath = options.credentialsPath ?? process.env.CREDENTIALS_PATH ?? '/data/credentials.json'
  const credentials = loadCredentials(credentialsPath)

  fastify.decorate('credentials', credentials)

  fastify.addHook('preHandler', async (request, reply) => {
    if (request.url.startsWith('/docs') || request.url === '/health') return

    const authHeader = request.headers['authorization']
    if (!authHeader || !authHeader.startsWith('Basic ')) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Missing Basic Auth credentials' })
    }

    const base64 = authHeader.slice(6)
    const decoded = Buffer.from(base64, 'base64').toString('utf8')

    const separatorIndex = decoded.indexOf(':')
    if (separatorIndex === -1) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid credentials format' })
    }

    const clientId = decoded.slice(0, separatorIndex)
    const clientSecret = decoded.slice(separatorIndex + 1)

    const expectedSecret = credentials.get(clientId)
    if (!expectedSecret || !safeCompare(clientSecret, expectedSecret)) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid clientId or clientSecret' })
    }

    request.clientId = clientId
  })
}

export default fp(authPlugin, {
  name: 'auth',
  fastify: '5.x',
})
