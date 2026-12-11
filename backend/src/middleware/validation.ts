import { AppError } from './error.middleware';

export function parseIdParam(raw: string | string[] | undefined, label: string): number {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) {
    throw new AppError(`Invalid ${label} ID`, 400);
  }

  const id = Number(raw);

  if (!Number.isSafeInteger(id)) {
    throw new AppError(`Invalid ${label} ID`, 400);
  }

  return id;
}