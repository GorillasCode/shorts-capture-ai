import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { AppError } from '../errors/app.error';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler(
    (error: FastifyError | AppError | Error, request: FastifyRequest, reply: FastifyReply) => {
      // Known application errors — safe to expose
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            ...(error.details !== undefined && { details: error.details }),
          },
        });
      }

      // Fastify schema validation errors
      if ('validation' in error && error.validation) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: error.validation,
          },
        });
      }

      // Fastify built-in errors (e.g. 404 for unknown routes)
      if ('statusCode' in error && typeof error.statusCode === 'number' && error.statusCode < 500) {
        return reply.status(error.statusCode).send({
          success: false,
          error: {
            code: 'REQUEST_ERROR',
            message: error.message,
          },
        });
      }

      // Unexpected errors — log and return generic message (never leak internals)
      request.log.error({ err: error }, 'Unhandled error');
      return reply.status(500).send({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    },
  );
}
