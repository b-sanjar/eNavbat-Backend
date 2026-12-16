import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';

type Location = 'body' | 'query' | 'params';

/**
 * Validates and cleans one part of the request. Unknown fields are dropped.
 * Errors name the field, e.g. "date: must be a date in YYYY-MM-DD format".
 */
export const validate = (schema: ZodSchema, location: Location = 'body') =>
  (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[location]);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        data: null,
        message: result.error.issues
          .map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
          .join(', '),
      });
    }

    // Express 5 exposes req.query through a getter, so it cannot be assigned.
    Object.defineProperty(req, location, {
      value: result.data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    return next();
  };
