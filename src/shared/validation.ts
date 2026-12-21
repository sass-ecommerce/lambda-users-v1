import { z } from 'zod';
import { ValidationError } from './errors';

/**
 * Validación con los mismos textos de class-validator que usaba Nest
 * (UpdateUserBasicDto con ValidationPipe { whitelist, forbidNonWhitelisted }):
 * `errors` lista "property X should not exist" para cada campo desconocido y
 * luego un mensaje por cada regla que no se cumple.
 */

/** @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100). */
export const nameField = (property: string) =>
  z
    .string({ error: `${property} must be a string` })
    .trim()
    .min(1, { error: `${property} should not be empty` })
    .max(100, { error: `${property} must be shorter than or equal to 100 characters` });

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Valida el body con el esquema; lanza ValidationError (400) con los mensajes de Nest. */
export const parseBody = <T extends z.ZodType>(schema: T, body: unknown): z.output<T> => {
  const result = schema.safeParse(isPlainObject(body) ? body : {});
  if (result.success) {
    return result.data;
  }
  const unknownKeys = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => `property ${key} should not exist`)
      : [],
  );
  const rules = result.error.issues
    .filter((issue) => issue.code !== 'unrecognized_keys')
    .map((issue) => issue.message);
  throw new ValidationError([...unknownKeys, ...rules]);
};
