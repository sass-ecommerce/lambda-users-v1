# lambda-users-v1

Módulo `users` de Chapa Tu Venta en Lambdas + DynamoDB. Reemplaza `/api/users/me` del backend Nest con el mismo contrato.

| Ruta | Lambda |
| --- | --- |
| `GET /users/me` | `ctv-lambda-get-me-<env>-01` |
| `PATCH /users/me` | `ctv-lambda-update-me-<env>-01` |
| `DELETE /users/me` | `ctv-lambda-delete-me-<env>-01` |

Todas requieren `Authorization: Bearer <accessToken>` de Cognito, validado por `lambda-authorizer-v1`.

## Desarrollo

```bash
npm ci
npm test
# Local (puerto 3009): exportar COGNITO_USER_POOL_ID y COGNITO_CLIENT_ID (ver config/dev.yml).
npm run dev
```

## Despliegue

Terraform desde GitHub Actions: `develop` → dev, `staging` → staging, `main` → prod. Requiere `ctv-infraestructura-aws` y `lambda-authorizer-v1` desplegados antes. La URL del API queda en el output `api_users_base_url`.

Carga inicial desde Postgres: `npm run backfill -- --stage dev` (simula) y luego con `--apply`.
