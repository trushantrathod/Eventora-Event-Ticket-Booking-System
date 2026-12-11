import { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const details = err as Error & { type?: string; code?: string };

  if (details.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body is too large' });
    return;
  }

  if (details.type === 'encoding.unsupported' || details.type === 'charset.unsupported') {
    res.status(415).json({ error: 'Unsupported request encoding' });
    return;
  }

  if (details.code?.startsWith('SQLITE_BUSY') || details.code?.startsWith('SQLITE_LOCKED')) {
    res.set('Retry-After', '1').status(503).json({ error: 'Database is busy. Please retry.' });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err) {
    res.status(400).json({ error: 'Invalid JSON payload' });
    return;
  }

  if (details.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    res.status(409).json({ error: 'A record with this unique value already exists' });
    return;
  }

  console.error('Unhandled request error:', err.name, details.code ?? 'UNKNOWN');
  res.status(500).json({ error: 'Internal server error' });
}