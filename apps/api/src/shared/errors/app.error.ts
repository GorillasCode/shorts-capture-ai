export const ErrorCodes = {
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UPLOAD_FAILED: 'UPLOAD_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  JOB_NOT_RETRYABLE: 'JOB_NOT_RETRYABLE',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode | string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static notFound(resource: string, id?: string): AppError {
    const msg = id ? `${resource} with id '${id}' not found` : `${resource} not found`;
    return new AppError(404, ErrorCodes.NOT_FOUND, msg);
  }

  static unauthorized(message = 'Unauthorized'): AppError {
    return new AppError(401, ErrorCodes.UNAUTHORIZED, message);
  }

  static forbidden(message = 'Forbidden'): AppError {
    return new AppError(403, ErrorCodes.FORBIDDEN, message);
  }
}
