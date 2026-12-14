import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { HttpError } from '../utils/httpError';

interface ErrorBody {
  status: number;
  message: string;
}

const isMongoDuplicateKeyError = (
  err: unknown
): err is { code: number; keyValue?: Record<string, unknown> } =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

const getBodyParserErrorType = (err: unknown): string | undefined =>
  typeof err === 'object' && err !== null ? (err as { type?: string }).type : undefined;

/**
 * Maps any thrown error to an HTTP status and a message that is safe to show
 * to API clients. Unknown errors become a generic 500 so internals never leak.
 */
export const toErrorBody = (err: unknown): ErrorBody => {
  if (err instanceof HttpError) {
    return { status: err.status, message: err.message };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, message: `Invalid value for ${err.path}` };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const message = Object.values(err.errors)
      .map((item) => item.message)
      .join(', ');
    return { status: 400, message: message || 'Validation failed' };
  }

  if (isMongoDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyValue ?? {});
    const message = fields.length > 0 ? `${fields.join(', ')} already exists` : 'Duplicate value';
    return { status: 409, message };
  }

  const bodyParserType = getBodyParserErrorType(err);
  if (bodyParserType === 'entity.parse.failed') {
    return { status: 400, message: 'Malformed JSON body' };
  }
  if (bodyParserType === 'entity.too.large') {
    return { status: 413, message: 'Request body is too large' };
  }

  return { status: 500, message: 'Server error' };
};

export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    data: null,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
};

export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const { status, message } = toErrorBody(err);

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({ success: false, data: null, message });
};
