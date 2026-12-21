const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/**
 * Variables de entorno. Cada función recibe solo las que usa (Terraform), por
 * eso se leen al acceder y no al importar el módulo.
 */
export const config = {
  region: process.env.REGION ?? process.env.AWS_REGION ?? 'us-east-1',
  /** ctv-tbl-users-write-<env>. */
  get usersTable(): string {
    return requireEnv('DYNAMODB_TABLE_USERS_WRITE');
  },
  /** User pool: cambios de atributos y borrado de cuenta (y validación del token en local). */
  get cognitoUserPoolId(): string {
    return requireEnv('COGNITO_USER_POOL_ID');
  },
  /** Solo en local (serverless-offline): en AWS el token lo valida lambda-authorizer-v1. */
  get cognitoClientId(): string {
    return requireEnv('COGNITO_CLIENT_ID');
  },
};
