/** Tipos del dominio, sin lógica. El formato de almacenamiento vive en data/. */

/** Usuario. Fuente de verdad: ctv-tbl-users-write-<env>. */
export interface User {
  /** Id del usuario: el mismo UUID que custom:id en Cognito y el claim `id` del token. */
  userId: string;
  /** sub de Cognito del usuario. */
  sub: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
  /** Borrado lógico: solo existe en los usuarios borrados. */
  deletedAt?: string;
}

/** Respuesta de /users/me (findMe/updateMe de Nest). */
export interface MeResponse {
  email: string;
  firstName: string | null;
  lastName: string | null;
}

export const isDeleted = (user: User): boolean => user.deletedAt !== undefined;
