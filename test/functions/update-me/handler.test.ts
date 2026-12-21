import { identityProvider } from '../../../src/data/cognito.users';
import { UserConflictError, usersRepo } from '../../../src/data/users.repository';
import { handler } from '../../../src/functions/update-me';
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
  repo.updateNames.mockImplementation(async (current, names, updatedAt) => ({
    ...current,
    ...names,
    updatedAt,
  }));
});

it('cambia nombre y apellido: primero Cognito, después la tabla', async () => {
  const { status, body } = parse(
    await handler(httpEvent({ body: { firstName: '  Ana María ', lastName: 'Ruiz' } })),
  );

  expect(status).toBe(200);
  expect(body).toEqual({
    code: 200,
    message: 'User updated successfully',
    data: { email: 'ana@example.com', firstName: 'Ana María', lastName: 'Ruiz' },
  });
  expect(cognito.updateNames).toHaveBeenCalledWith(SUB, 'Ana María', 'Ruiz');
  expect(cognito.updateNames.mock.invocationCallOrder[0]).toBeLessThan(
    repo.updateNames.mock.invocationCallOrder[0],
  );
});

it('un campo ausente conserva el valor actual', async () => {
  await handler(httpEvent({ body: { lastName: 'Ruiz' } }));
  expect(cognito.updateNames).toHaveBeenCalledWith(SUB, 'Ana', 'Ruiz');
});

it('valor actual null y campo ausente → texto vacío, como Nest', async () => {
  repo.findById.mockResolvedValue(user({ firstName: null, lastName: null }));
  await handler(httpEvent({ body: { firstName: 'Ana' } }));
  expect(cognito.updateNames).toHaveBeenCalledWith(SUB, 'Ana', '');
});

it('body inválido → 400 con los mensajes de class-validator', async () => {
  const { status, body } = parse(
    await handler(httpEvent({ body: { firstName: '   ', lastName: 'x'.repeat(101), email: 'a' } })),
  );
  expect(status).toBe(400);
  expect(body.errors).toEqual([
    'property email should not exist',
    'firstName should not be empty',
    'lastName must be shorter than or equal to 100 characters',
  ]);
  expect(cognito.updateNames).not.toHaveBeenCalled();
});

it('JSON inválido → 400', async () => {
  expect(parse(await handler(httpEvent({ rawBody: '{' }))).body.message).toBe('Invalid JSON body');
});

it('usuario borrado → 404 sin tocar Cognito', async () => {
  repo.findById.mockResolvedValue(user({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect(parse(await handler(httpEvent({ body: { firstName: 'Ana' } }))).body.code).toBe(10);
  expect(cognito.updateNames).not.toHaveBeenCalled();
});

it('borrado entre la lectura y la escritura → 404', async () => {
  repo.updateNames.mockRejectedValue(new UserConflictError('x'));
  expect(parse(await handler(httpEvent({ body: { firstName: 'Ana' } }))).status).toBe(404);
});

it('falla Cognito → 500 y la tabla no cambia', async () => {
  cognito.updateNames.mockRejectedValue(new Error('boom'));
  expect(parse(await handler(httpEvent({ body: { firstName: 'Ana' } }))).status).toBe(500);
  expect(repo.updateNames).not.toHaveBeenCalled();
});
