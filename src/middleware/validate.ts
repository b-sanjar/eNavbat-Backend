import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';

export const validate = (schema: ZodSchema, location: 'body' | 'query' | 'params' = 'body') =>
  (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[location]);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        data: null,
  message: result.error.issues.map((issue: { message: string }) => issue.message).join(', '),
      });
    }
    (req as any)[location] = result.data;
    return next();
  };
