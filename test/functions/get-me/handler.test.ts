import { usersRepo } from '../../../src/data/users.repository';
import { handler } from '../../../src/functions/get-me';
import { httpEvent, NO_USER_ID, parse, silenceConsole, user, USER_ID } from '../../support/mocks';

jest.mock('../../../src/data/users.repository', () =>
  require('../../support/mocks').repositoryModule(),
);

const repo = jest.mocked(usersRepo);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
});

it('devuelve email, nombre y apellido', async () => {
  repo.findById.mockResolvedValue(user());

  expect(parse(await handler(httpEvent()))).toEqual({
    status: 200,
    body: {
      code: 200,
      message: 'User retrieved successfully',
      data: { email: 'ana@example.com', firstName: 'Ana', lastName: 'Pérez' },
    },
  });
  expect(repo.findById).toHaveBeenCalledWith(USER_ID);
});

it('usuario inexistente o borrado → 404 código 10 con el sub, como Nest', async () => {
  const expected = {
    status: 404,
    body: { code: 10, message: "User with id 'sub-1' not found", errors: null },
  };
  repo.findById.mockResolvedValue(null);
  expect(parse(await handler(httpEvent()))).toEqual(expected);

  repo.findById.mockResolvedValue(user({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect(parse(await handler(httpEvent()))).toEqual(expected);
});

it('token sin id → 404 sin consultar la tabla', async () => {
  expect(parse(await handler(httpEvent({ authorizer: NO_USER_ID }))).status).toBe(404);
  expect(repo.findById).not.toHaveBeenCalled();
});

it('sin contexto del authorizer → 401', async () => {
  expect(parse(await handler(httpEvent({ authorizer: null })))).toEqual({
    status: 401,
    body: { code: 401, message: 'Invalid or expired token', errors: null },
  });
});
