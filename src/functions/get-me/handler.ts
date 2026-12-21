import { usersRepo } from '../../data/users.repository';
import { isDeleted } from '../../models/user';
import { requireUser } from '../../shared/authenticated-user';
import { UserNotFoundError } from '../../shared/errors';
import type { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toMeResponse } from '../../shared/me-response';

/** GET /users/me: email, nombre y apellido del usuario autenticado. */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const { sub, userId } = await requireUser(event);
    const user = await usersRepo.findById(userId);
    if (!user || isDeleted(user)) {
      throw new UserNotFoundError(sub);
    }
    return ok('User retrieved successfully', toMeResponse(user));
  } catch (error) {
    return toHttpError(error, 'get-me');
  }
};
