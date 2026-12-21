import { identityProvider } from '../../data/cognito.users';
import { UserConflictError, usersRepo } from '../../data/users.repository';
import { isDeleted } from '../../models/user';
import { requireUser } from '../../shared/authenticated-user';
import { UserAlreadyDeletedError, UserNotFoundError } from '../../shared/errors';
import type { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';

/**
 * DELETE /users/me: borrado lógico en la tabla y borrado de la cuenta en
 * Cognito. Si Cognito falla, se deshace el borrado lógico para no dejar una
 * cuenta que puede iniciar sesión pero figura como borrada.
 *
 * La reserva del email se mantiene: si la persona vuelve a registrarse con el
 * mismo email, los triggers de Cognito reactivan este mismo usuario.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const { sub, userId } = await requireUser(event);

    const user = await usersRepo.findById(userId);
    if (!user) {
      throw new UserNotFoundError(sub);
    }
    if (isDeleted(user)) {
      throw new UserAlreadyDeletedError();
    }

    const deletedAt = new Date().toISOString();
    try {
      await usersRepo.softDelete(user, deletedAt);
    } catch (error) {
      if (error instanceof UserConflictError) {
        throw new UserAlreadyDeletedError();
      }
      throw error;
    }

    try {
      await identityProvider.deleteUser(sub);
    } catch (error) {
      await usersRepo.undoSoftDelete(user, deletedAt).catch((undoError) => {
        console.error('[delete-me] could not undo soft delete', undoError);
      });
      throw error;
    }

    return ok('User account deleted successfully', null);
  } catch (error) {
    return toHttpError(error, 'delete-me');
  }
};
