import type { APIGatewayProxyEvent, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { User } from '../../src/models/user';

export const SUB = 'sub-1';
export const USER_ID = '3f1e2d4c-5b6a-4789-8abc-def012345678';

/** Módulos de data/ para jest.mock: sin AWS ni red. */
export const repositoryModule = () => ({
  ...jest.requireActual('../../src/data/users.repository'),
  usersRepo: {
    findById: jest.fn(),
    updateNames: jest.fn(),
    softDelete: jest.fn(),
    undoSoftDelete: jest.fn(),
  },
});

export const identityModule = () => ({
  identityProvider: { updateNames: jest.fn(), deleteUser: jest.fn() },
});

export const user = (overrides: Partial<User> = {}): User => ({
  userId: USER_ID,
  sub: SUB,
  email: 'ana@example.com',
  firstName: 'Ana',
  lastName: 'Pérez',
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

interface EventOptions {
  body?: unknown;
  rawBody?: string;
  /** null = sin contexto del authorizer. */
  authorizer?: Record<string, string> | null;
}

/** Evento de API Gateway REST (v1) como lo entrega AWS después del authorizer. */
export const httpEvent = ({ body, rawBody, authorizer }: EventOptions = {}) =>
  ({
    httpMethod: 'GET',
    resource: '/users/me',
    path: '/users/me',
    headers: {},
    pathParameters: null,
    body: rawBody ?? (body === undefined ? null : JSON.stringify(body)),
    isBase64Encoded: false,
    requestContext:
      authorizer === null
        ? {}
        : {
            authorizer: authorizer ?? {
              principalId: SUB,
              sub: SUB,
              userId: USER_ID,
              tenantId: '',
            },
          },
  }) as unknown as APIGatewayProxyEvent;

/** Token sin claim `id`: el usuario todavía no se sincronizó. */
export const NO_USER_ID = { sub: SUB, userId: '', tenantId: '' };

export const parse = (result: APIGatewayProxyStructuredResultV2) => ({
  status: result.statusCode,
  body: JSON.parse(result.body as string),
});

export const silenceConsole = () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
};
