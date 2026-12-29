# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Migración a serverless del módulo `users` de `backend-chapa-tu-venta` (Nest), con escritura en **DynamoDB** (sin espejo en Postgres: ningún otro módulo de Nest lee `users`). Sigue `../LAMBDA-ARCHITECTURE.md`: **una Lambda por endpoint** con hexagonal ligera. Mismo contrato que `/api/users/me`:

| Función (`src/functions/`) | Ruta | Respuesta |
| --- | --- | --- |
| `get-me` | `GET /users/me` | 200, `{ email, firstName, lastName }` |
| `update-me` | `PATCH /users/me` | 200, igual; body `{ firstName?, lastName? }` (trim, no vacío, máx. 100) |
| `delete-me` | `DELETE /users/me` | 200, `data: null` (borrado lógico + borrado en Cognito) |

Errores de negocio (los de Nest): 10 usuario no encontrado (404, el mensaje lleva el **sub**), 25 cuenta ya borrada (409).

No se migran `POST /users/cognito-trigger` (lo reemplazan los triggers de `lambda-cognito-triggers-v1`) ni `DELETE /users/internal/bulk-delete`.

## Estructura

```
src/
├── functions/<verbo>-<recurso>/   1 carpeta = 1 Lambda (index.ts → export { handler }, handler.ts, schema.ts)
├── data/
│   ├── users.table.ts             FORMATO DE LA TABLA (contrato compartido con los triggers)
│   ├── users.repository.ts        interface UsersRepository + DynamoDB (usersRepo)
│   └── cognito.users.ts           Cognito: nombres y borrado de cuenta (identityProvider)
├── models/user.ts                 tipos sin lógica
└── shared/                        config, respuestas/errores HTTP, auth, validación
```

- Una función no importa de otra; lo que usan 2 o más va a `shared/`.
- Las funciones no usan el SDK de AWS: todo pasa por `data/`.

## Diseño

- **Tabla** `ctv-tbl-users-write-<env>` (`pk` + `sk`):
  - `USER#<userId>` / `PROFILE`: el usuario (`deletedAt` solo si está borrado).
  - `EMAIL#<email en minúsculas>` / `EMAIL`: reserva del email → `userId`. Se mantiene al borrar la cuenta: si la persona vuelve a registrarse, los triggers reactivan el mismo usuario.
- **Contrato compartido**: los triggers Post Confirmation y Post Authentication de `lambda-cognito-triggers-v1` escriben esta tabla con su propia copia de `users.table.ts` (decisión explícita: escriben directo, sin pasar por una Lambda de este repo). Cualquier cambio de formato se replica allá; `test/data/users.table.test.ts` fija los ítems exactos.
- **userId** = `custom:id` de Cognito = claim `id` del token = `userId` del authorizer. Un token sin `id` responde 404 (código 10) con el sub, igual que Nest cuando no encontraba el sub.
- **PATCH**: primero Cognito (`given_name`, `family_name`, `name`), después la tabla, como Nest.
- **DELETE**: borrado lógico condicionado a que siga activo; luego `AdminDeleteUser`. Si Cognito falla se deshace el borrado lógico y responde 500.
- Las escrituras usan condiciones (`attribute_not_exists(deletedAt)`); el repositorio traduce el fallo a `UserConflictError`.
- **Auth**: `shared/authenticated-user.ts` lee `{ sub, userId, tenantId }` del authorizer; solo en local (`IS_OFFLINE`) valida el token con `local-token.verifier.ts`.

## Comandos

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (a `.build/<función>/`) y `npm run package` (`<función>.zip`). `npm run dev`: serverless-offline en el puerto 3009 contra la tabla y el user pool de dev.

`npm run backfill -- --stage dev [--apply]`: carga inicial Postgres → tabla (mismos UUID, también los borrados, reserva de email de todos). No pisa ítems que ya existan. Sin `--apply` solo simula.

Tests: uno por función en `test/functions/<función>/` con `usersRepo` e `identityProvider` reemplazados por mocks (`test/support/mocks.ts`). `test/data/` es el único que mira el formato de DynamoDB.

## Infraestructura

- **Una carpeta por Lambda** en `terraform/<función>/`, con el módulo compartido `sass-ecommerce/ctv-infraestructura-aws/modules/lambda` (en CI el workflow reescribe el `source` a la rama del ambiente). `terraform/main.tf` las instancia.
- Nombres: `ctv-lambda-<función>-<env>-01`. Handler `index.handler`.
- **Rol IAM compartido** `ctv-lambda-role-<env>`; sus permisos (tabla, `AdminUpdateUserAttributes`, `AdminDeleteUser`) se definen en `ctv-infraestructura-aws/infra/main.tf`.
- Cada Lambda solo puede ser invocada desde su método en `/users/me`. `update-me` y `delete-me` reciben `COGNITO_USER_POOL_ID` (SSM `/<env>/ctv/cognito/user-pool-id`).
- Las rutas `/admin/users` están en la API única, `ctv-infrastructure-api-01` (`terraform/openapi/admin/users.yaml`): authorizer, contrato y permiso de invocación. Orden de despliegue: primero la Lambda, después su ruta. Desplegar antes `ctv-infraestructura-aws`.
- State: `ctv-terraform-state-<env>`, key `lambdas/users/<env>/terraform.tfstate`. `develop` → dev, `staging` → staging, `main` → prod.
