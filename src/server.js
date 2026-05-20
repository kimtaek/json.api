import Fastify from 'fastify'
import swaggerPlugin from './plugins/swagger.js'
import authPlugin from './plugins/auth.js'
import { fileRoutes } from './routes/files.js'

export function buildServer(options = {}) {
  const fastify = Fastify({
    logger: {
      level: 'info',
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname',
          singleLine: false,
        },
      },
    },
  })

  fastify.addSchema({
    $id: 'ErrorResponse',
    type: 'object',
    properties: {
      error: { type: 'string' },
      message: { type: 'string' },
    },
  })

  fastify.get('/health', { schema: { hide: true } }, async () => ({ status: 'ok' }))

  fastify.register(swaggerPlugin)
  fastify.register(authPlugin, {
    credentialsPath: options.credentialsPath ?? '/data/credentials.json',
  })
  fastify.register(fileRoutes)

  return fastify
}
