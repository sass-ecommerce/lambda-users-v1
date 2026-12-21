import { z } from 'zod';
import { nameField } from '../../shared/validation';

/** UpdateUserBasicDto de Nest: nombre y apellido, ambos opcionales. */
export const updateMeSchema = z.strictObject({
  firstName: nameField('firstName').nullish(),
  lastName: nameField('lastName').nullish(),
});

export type UpdateMeInput = z.output<typeof updateMeSchema>;
