import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { User } from '../models/user';
import { config } from '../shared/config';
import { fromItem, PROFILE_SK, userPk } from './users.table';

/** El usuario no existe, está borrado o cambió entre la lectura y la escritura. */
export class UserConflictError extends Error {
  constructor(public readonly userId: string) {
    super(`User '${userId}' is missing or changed`);
    this.name = 'UserConflictError';
  }
}

export interface UserNames {
  firstName: string;
  lastName: string;
}

/** Puerto de salida: lo único que las funciones saben del almacenamiento de usuarios. */
export interface UsersRepository {
  /** El usuario, activo o borrado, con lectura consistente. */
  findById(userId: string): Promise<User | null>;
  /** Cambia nombre y apellido si el usuario sigue activo. Lanza UserConflictError. */
  updateNames(current: User, names: UserNames, updatedAt: string): Promise<User>;
  /** Borrado lógico si el usuario sigue activo. Lanza UserConflictError. */
  softDelete(current: User, deletedAt: string): Promise<User>;
  /** Compensación de softDelete (si falla el borrado en Cognito). */
  undoSoftDelete(previous: User, deletedAt: string): Promise<void>;
}

const ACTIVE = 'attribute_exists(pk) AND attribute_not_exists(deletedAt)';

export class DynamoUsersRepository implements UsersRepository {
  constructor(
    private readonly client: Pick<DynamoDBDocumentClient, 'send'>,
    private readonly table: string,
  ) {}

  private key(userId: string) {
    return { pk: userPk(userId), sk: PROFILE_SK };
  }

  async findById(userId: string): Promise<User | null> {
    const { Item } = await this.client.send(
      new GetCommand({ TableName: this.table, Key: this.key(userId), ConsistentRead: true }),
    );
    return fromItem(Item);
  }

  async updateNames(current: User, names: UserNames, updatedAt: string): Promise<User> {
    await this.conditional(current.userId, () =>
      this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.key(current.userId),
          UpdateExpression:
            'SET firstName = :firstName, lastName = :lastName, updatedAt = :updatedAt',
          ConditionExpression: ACTIVE,
          ExpressionAttributeValues: {
            ':firstName': names.firstName,
            ':lastName': names.lastName,
            ':updatedAt': updatedAt,
          },
        }),
      ),
    );
    return { ...current, ...names, updatedAt };
  }

  async softDelete(current: User, deletedAt: string): Promise<User> {
    await this.conditional(current.userId, () =>
      this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.key(current.userId),
          UpdateExpression: 'SET isActive = :false, deletedAt = :deletedAt, updatedAt = :deletedAt',
          ConditionExpression: ACTIVE,
          ExpressionAttributeValues: { ':false': false, ':deletedAt': deletedAt },
        }),
      ),
    );
    return { ...current, isActive: false, deletedAt, updatedAt: deletedAt };
  }

  async undoSoftDelete(previous: User, deletedAt: string): Promise<void> {
    await this.client.send(
      new UpdateCommand({
        TableName: this.table,
        Key: this.key(previous.userId),
        UpdateExpression: 'SET isActive = :isActive, updatedAt = :updatedAt REMOVE deletedAt',
        // Solo deshace el borrado que hizo esta petición.
        ConditionExpression: 'deletedAt = :deletedAt',
        ExpressionAttributeValues: {
          ':isActive': previous.isActive,
          ':updatedAt': previous.updatedAt,
          ':deletedAt': deletedAt,
        },
      }),
    );
  }

  private async conditional(userId: string, write: () => Promise<unknown>): Promise<void> {
    try {
      await write();
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new UserConflictError(userId);
      }
      throw error;
    }
  }
}

// Instancia a nivel de módulo: se reutiliza entre invocaciones (warm start).
// La tabla se lee al usarla: cada función recibe solo las variables que usa.
const documentClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region }), {
  marshallOptions: { removeUndefinedValues: true },
});

export const usersRepo: UsersRepository = {
  findById: (...args) => repo().findById(...args),
  updateNames: (...args) => repo().updateNames(...args),
  softDelete: (...args) => repo().softDelete(...args),
  undoSoftDelete: (...args) => repo().undoSoftDelete(...args),
};

let instance: DynamoUsersRepository | undefined;
const repo = (): DynamoUsersRepository =>
  (instance ??= new DynamoUsersRepository(documentClient, config.usersTable));
