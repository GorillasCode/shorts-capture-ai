export const jobIdParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 24, maxLength: 24 },
  },
} as const;

export const jobByVideoParamsSchema = {
  type: 'object',
  required: ['videoId'],
  properties: {
    videoId: { type: 'string', minLength: 24, maxLength: 24 },
  },
} as const;
