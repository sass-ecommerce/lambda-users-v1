import type { MeResponse, User } from '../models/user';

/** Lo que devuelven GET y PATCH /users/me (mismos campos que Nest). */
export const toMeResponse = (user: User): MeResponse => ({
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
});
