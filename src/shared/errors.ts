import { ApiError } from './api-error';

// Códigos 10 y 25: los mismos que
// backend-chapa-tu-venta/src/users/exceptions/user.exceptions.ts

/** Nest usa el sub de Cognito en el mensaje (findMe/updateMe/deleteMe buscan por sub). */
export class UserNotFoundError extends ApiError {
  constructor(sub: string) {
    super(10, `User with id '${sub}' not found`, null, 404);
  }
}

export class UserAlreadyDeletedError extends ApiError {
  constructor() {
    super(25, 'User account is already deleted', null, 409);
  }
}

/** Equivale al UnauthorizedException del CognitoJwtGuard de Nest. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Invalid or expired token', null, 401);
  }
}

/** Equivale a la respuesta del ValidationPipe de Nest. */
export class ValidationError extends ApiError {
  constructor(messages: string[]) {
    super(400, 'Validation failed', messages, 400);
  }
}

export class InvalidJsonBodyError extends ApiError {
  constructor() {
    super(400, 'Invalid JSON body', null, 400);
  }
}
