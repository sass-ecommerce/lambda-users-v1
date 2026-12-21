import { identityProvider } from '../../../src/data/cognito.users';
import { UserConflictError, usersRepo } from '../../../src/data/users.repository';
import { handler } from '../../../src/functions/delete-me';
import { httpEvent, parse, silenceConsole, SUB, user } from '../../support/mocks';

jest.mock('../../../src/data/users.repository', () =>
  require('../../support/mocks').repositoryModule(),
);
jest.mock('../../../src/data/cognito.users', () => require('../../support/mocks').identityModule());

const repo = jest.mocked(usersRepo);
const cognito = jest.mocked(identityProvider);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  repo.findById.mockResolvedValue(user());
});

it('borrado lógico y luego borra la cuenta en Cognito', async () => {
  expect(parse(await handler(httpEvent()))).toEqual({
    status: 200,
    body: { code: 200, message: 'User account deleted successfully', data: null },
  });
  expect(repo.softDelete).toHaveBeenCalledWith(user(), expect.any(String));
  expect(cognito.deleteUser).toHaveBeenCalledWith(SUB);
  expect(repo.undoSoftDelete).not.toHaveBeenCalled();
});

it('usuario inexistente → 404 código 10', async () => {
  repo.findById.mockResolvedValue(null);
  expect(parse(await handler(httpEvent())).body.code).toBe(10);
});

it('ya borrado → 409 código 25', async () => {
  repo.findById.mockResolvedValue(user({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect(parse(await handler(httpEvent()))).toEqual({
    status: 409,
    body: { code: 25, message: 'User account is already deleted', errors: null },
  });
  expect(cognito.deleteUser).not.toHaveBeenCalled();
});

it('borrado por otra petición en paralelo → 409', async () => {
  repo.softDelete.mockRejectedValue(new UserConflictError('x'));
  expect(parse(await handler(httpEvent())).status).toBe(409);
  expect(cognito.deleteUser).not.toHaveBeenCalled();
});

it('falla Cognito → deshace el borrado lógico y responde 500', async () => {
  cognito.deleteUser.mockRejectedValue(new Error('boom'));
  const result = parse(await handler(httpEvent()));
  expect(result.status).toBe(500);
  const deletedAt = repo.softDelete.mock.calls[0][1];
  expect(repo.undoSoftDelete).toHaveBeenCalledWith(user(), deletedAt);
});
