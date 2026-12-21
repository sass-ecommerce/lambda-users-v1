import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoUsersRepository, UserConflictError } from '../../src/data/users.repository';
import { toUserItem } from '../../src/data/users.table';
import { user } from '../support/mocks';

// Único test que mira los comandos de DynamoDB: usa un cliente falso.

const fakeClient = () => ({ send: jest.fn() });
const TABLE = 'ctv-tbl-users-write-test';
const KEY = { pk: 'USER#3f1e2d4c-5b6a-4789-8abc-def012345678', sk: 'PROFILE' };

it('findById: lectura consistente del perfil', async () => {
  const client = fakeClient();
  client.send.mockResolvedValue({ Item: toUserItem(user()) });

  expect(await new DynamoUsersRepository(client, TABLE).findById(user().userId)).toEqual(user());
  expect(client.send.mock.calls[0][0].input).toEqual({
    TableName: TABLE,
    Key: KEY,
    ConsistentRead: true,
  });
});

it('updateNames: solo si el usuario sigue activo', async () => {
  const client = fakeClient();
  client.send.mockResolvedValue({});
  const repo = new DynamoUsersRepository(client, TABLE);

  const updated = await repo.updateNames(user(), { firstName: 'A', lastName: 'B' }, 'T');

  expect(updated).toEqual(user({ firstName: 'A', lastName: 'B', updatedAt: 'T' }));
  const input = client.send.mock.calls[0][0].input;
  expect(input.Key).toEqual(KEY);
  expect(input.ConditionExpression).toBe(
    'attribute_exists(pk) AND attribute_not_exists(deletedAt)',
  );
});

it('condición fallida → UserConflictError', async () => {
  const client = fakeClient();
  client.send.mockRejectedValue(
    new ConditionalCheckFailedException({ message: 'x', $metadata: {} }),
  );
  await expect(new DynamoUsersRepository(client, TABLE).softDelete(user(), 'T')).rejects.toThrow(
    UserConflictError,
  );
});

it('softDelete y undoSoftDelete', async () => {
  const client = fakeClient();
  client.send.mockResolvedValue({});
  const repo = new DynamoUsersRepository(client, TABLE);

  expect(await repo.softDelete(user(), 'T')).toEqual(
    user({ isActive: false, deletedAt: 'T', updatedAt: 'T' }),
  );
  await repo.undoSoftDelete(user(), 'T');

  const undo = client.send.mock.calls[1][0].input;
  expect(undo.UpdateExpression).toBe(
    'SET isActive = :isActive, updatedAt = :updatedAt REMOVE deletedAt',
  );
  expect(undo.ConditionExpression).toBe('deletedAt = :deletedAt');
  expect(undo.ExpressionAttributeValues).toEqual({
    ':isActive': true,
    ':updatedAt': '2026-01-01T00:00:00.000Z',
    ':deletedAt': 'T',
  });
});
