// JSON Schema definitions for Fastify route validation and serialization

export const videoIdParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 24, maxLength: 24 },
  },
} as const;

export const videosListQuerySchema = {
  type: 'object',
  properties: {
    page: { type: 'integer', minimum: 1, default: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
  },
} as const;
