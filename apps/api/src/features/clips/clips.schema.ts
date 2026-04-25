import { ClipStatus } from '@shorts-capture/shared';

export const clipIdParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 24, maxLength: 24 },
  },
} as const;

export const updateClipStatusBodySchema = {
  type: 'object',
  required: ['status'],
  properties: {
    status: { type: 'string', enum: [ClipStatus.Approved, ClipStatus.Rejected] },
  },
} as const;
