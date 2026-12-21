import { identityProvider } from '../../data/cognito.users';
import { UserConflictError, usersRepo } from '../../data/users.repository';
import { isDeleted } from '../../models/user';
import { requireUser } from '../../shared/authenticated-user';
import { UserNotFoundError } from '../../shared/errors';
import { getJsonBody, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toMeResponse } from '../../shared/me-response';
import { parseBody } from '../../shared/validation';
import { updateMeSchema } from './schema';

/**
 * PATCH /users/me: cambia nombre y apellido. Como Nest, primero en Cognito
 * (si falla, la tabla no queda desincronizada) y después en la tabla.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const { sub, userId } = await requireUser(event);
    const input = parseBody(updateMeSchema, getJsonBody(event));

    const user = await usersRepo.findById(userId);
    if (!user || isDeleted(user)) {
      throw new UserNotFoundError(sub);
    }

    const firstName = input.firstName ?? user.firstName ?? '';
    const lastName = input.lastName ?? user.lastName ?? '';

    await identityProvider.updateNames(sub, firstName, lastName);

    try {
      const updated = await usersRepo.updateNames(
        user,
        { firstName, lastName },
        new Date().toISOString(),
      );
      return ok('User updated successfully', toMeResponse(updated));
    } catch (error) {
      // Se borró la cuenta entre la lectura y la escritura.
      if (error instanceof UserConflictError) {
        throw new UserNotFoundError(sub);
      }
      throw error;
    }
  } catch (error) {
    return toHttpError(error, 'update-me');
  }
};
