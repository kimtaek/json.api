import { promises as fsp } from 'node:fs'
import { join, dirname } from 'node:path'

const FILENAME_PATTERN = /^[a-zA-Z0-9_-]+$/
const CLIENTID_PATTERN = /^[a-zA-Z0-9_-]+$/
const DATA_ROOT = process.env.DATA_ROOT ?? '/data'

function resolveFilePath(clientId, filename) {
  return join(DATA_ROOT, clientId, `${filename}.json`)
}

function validateFilename(filename, reply) {
  if (!FILENAME_PATTERN.test(filename)) {
    reply.code(400).send({
      error: 'Bad Request',
      message: 'filename must match pattern [a-zA-Z0-9_-]+',
    })
    return false
  }
  return true
}

function validateClientId(clientId, reply) {
  if (!CLIENTID_PATTERN.test(clientId)) {
    reply.code(400).send({
      error: 'Bad Request',
      message: 'clientId contains invalid characters',
    })
    return false
  }
  return true
}

export async function fileRoutes(fastify) {
  // GET /:filename
  fastify.get('/:filename', {
    schema: {
      tags: ['files'],
      summary: 'Retrieve stored JSON',
      params: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'File identifier' },
        },
        required: ['filename'],
      },
      response: {
        200: {
          description: 'JSON content',
          type: 'object',
          additionalProperties: true,
        },
        401: { $ref: 'ErrorResponse#' },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    const { filename } = request.params
    if (!validateFilename(filename, reply)) return
    if (!validateClientId(request.clientId, reply)) return

    const filePath = resolveFilePath(request.clientId, filename)
    let content
    try {
      content = await fsp.readFile(filePath, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') {
        return reply.code(404).send({ error: 'Not Found', message: `${filename}.json does not exist` })
      }
      throw err
    }

    return reply.code(200).send(JSON.parse(content))
  })

  // POST /:filename
  fastify.post('/:filename', {
    schema: {
      tags: ['files'],
      summary: 'Store JSON payload',
      params: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'File identifier' },
        },
        required: ['filename'],
      },
      body: {
        type: 'object',
        properties: {
          payload: {},
        },
        required: ['payload'],
      },
      response: {
        201: {
          description: 'Stored',
          type: 'object',
          properties: {
            message: { type: 'string' },
          },
        },
        400: { $ref: 'ErrorResponse#' },
        401: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    const { filename } = request.params
    if (!validateFilename(filename, reply)) return
    if (!validateClientId(request.clientId, reply)) return

    const { payload } = request.body
    const filePath = resolveFilePath(request.clientId, filename)

    await fsp.mkdir(dirname(filePath), { recursive: true })
    await fsp.writeFile(filePath, JSON.stringify(payload, null, 2), 'utf8')

    return reply.code(201).send({ message: `${filename}.json saved` })
  })

  // PATCH /:filename
  fastify.patch('/:filename', {
    schema: {
      tags: ['files'],
      summary: 'Replace a field in stored JSON',
      params: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'File identifier' },
        },
        required: ['filename'],
      },
      body: {
        type: 'object',
        properties: {
          field: { type: 'string', description: 'Key to replace' },
          payload: { description: 'New value for the field' },
        },
        required: ['field', 'payload'],
      },
      response: {
        200: {
          description: 'Updated',
          type: 'object',
          additionalProperties: true,
        },
        400: { $ref: 'ErrorResponse#' },
        401: { $ref: 'ErrorResponse#' },
        404: { $ref: 'ErrorResponse#' },
        422: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    const { filename } = request.params
    if (!validateFilename(filename, reply)) return
    if (!validateClientId(request.clientId, reply)) return

    const { field, payload } = request.body
    const filePath = resolveFilePath(request.clientId, filename)

    let raw
    try {
      raw = await fsp.readFile(filePath, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') {
        return reply.code(404).send({ error: 'Not Found', message: `${filename}.json does not exist` })
      }
      throw err
    }

    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      return reply.code(422).send({
        error: 'Unprocessable Entity',
        message: `${filename}.json contains invalid JSON — cannot patch`,
      })
    }

    parsed[field] = payload
    await fsp.writeFile(filePath, JSON.stringify(parsed, null, 2), 'utf8')

    return reply.code(200).send(parsed)
  })

  // DELETE /:filename
  fastify.delete('/:filename', {
    schema: {
      tags: ['files'],
      summary: 'Delete stored JSON',
      params: {
        type: 'object',
        properties: {
          filename: { type: 'string', description: 'File identifier' },
        },
        required: ['filename'],
      },
      response: {
        204: { description: 'Deleted', type: 'null' },
        401: { $ref: 'ErrorResponse#' },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    const { filename } = request.params
    if (!validateFilename(filename, reply)) return
    if (!validateClientId(request.clientId, reply)) return

    const filePath = resolveFilePath(request.clientId, filename)
    try {
      await fsp.unlink(filePath)
    } catch (err) {
      if (err.code === 'ENOENT') {
        return reply.code(404).send({ error: 'Not Found', message: `${filename}.json does not exist` })
      }
      throw err
    }

    return reply.code(204).send()
  })
}
