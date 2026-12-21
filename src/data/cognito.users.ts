import {
  AdminDeleteUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { config } from '../shared/config';

/**
 * Puerto de salida hacia Cognito: los cambios que Nest hacía con
 * CognitoAdminService. El usuario se identifica por su sub, como en Nest.
 */
export interface IdentityProvider {
  /** given_name, family_name y name ("nombre apellido"), como updateNames de Nest. */
  updateNames(sub: string, firstName: string, lastName: string): Promise<void>;
  /** Borra la cuenta; si ya no existe en Cognito, no hace nada. */
  deleteUser(sub: string): Promise<void>;
}

export class CognitoIdentityProvider implements IdentityProvider {
  constructor(
    private readonly client: Pick<CognitoIdentityProviderClient, 'send'>,
    private readonly userPoolId: () => string,
  ) {}

  async updateNames(sub: string, firstName: string, lastName: string): Promise<void> {
    await this.client.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: this.userPoolId(),
        Username: sub,
        UserAttributes: [
          { Name: 'given_name', Value: firstName },
          { Name: 'family_name', Value: lastName },
          { Name: 'name', Value: `${firstName} ${lastName}`.trim() },
        ],
      }),
    );
  }

  async deleteUser(sub: string): Promise<void> {
    try {
      await this.client.send(
        new AdminDeleteUserCommand({ UserPoolId: this.userPoolId(), Username: sub }),
      );
    } catch (error) {
      if (error instanceof UserNotFoundException) {
        return;
      }
      throw error;
    }
  }
}

export const identityProvider: IdentityProvider = new CognitoIdentityProvider(
  new CognitoIdentityProviderClient({ region: config.region }),
  () => config.cognitoUserPoolId,
);
