/**
 * Carga inicial: copia la tabla `users` de Postgres a ctv-tbl-users-write-<stage>,
 * con los mismos UUID (custom:id en Cognito ya apunta a ellos).
 *
 *   npm run backfill -- --stage dev            # simulación: solo muestra qué haría
 *   npm run backfill -- --stage dev --apply    # escribe y verifica
 *
 * - Lee la URL de Postgres del SecureString /<stage>/ctv/database/postgres-url
 *   (o de POSTGRES_URL si está definida). Nunca la imprime.
 * - Copia también los usuarios borrados (con deletedAt) y reserva el email de
 *   todos: un usuario borrado que vuelve a registrarse se reactiva.
 * - No pisa lo que ya existe en DynamoDB (después del corte, la tabla es la
 *   fuente de verdad): esos ítems se informan y se saltan.
 */
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { Client } from 'pg';
import { normalizeEmail, toEmailItem, toUserItem } from '../src/data/users.table';
import type { User } from '../src/models/user';

const REGION = process.env.AWS_REGION ?? 'us-east-1';

interface Row {
  id: string;
  sub: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

const parseArgs = () => {
  const args = process.argv.slice(2);
  const stageIndex = args.indexOf('--stage');
  const stage = stageIndex >= 0 ? args[stageIndex + 1] : 'dev';
  if (!['dev', 'staging', 'prod'].includes(stage)) throw new Error(`Invalid --stage ${stage}`);
  return { stage, apply: args.includes('--apply') };
};

const getPostgresUrl = async (stage: string): Promise<string> => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  const { Parameter } = await new SSMClient({ region: REGION }).send(
    new GetParameterCommand({ Name: `/${stage}/ctv/database/postgres-url`, WithDecryption: true }),
  );
  if (!Parameter?.Value) throw new Error('Postgres URL parameter is empty');
  const url = new URL(Parameter.Value);
  url.searchParams.delete('sslmode');
  return url.toString();
};

const toUser = (row: Row): User => ({
  userId: row.id,
  sub: row.sub as string,
  email: row.email,
  firstName: row.first_name,
  lastName: row.last_name,
  isActive: row.is_active,
  createdAt: row.created_at.toISOString(),
  updatedAt: (row.updated_at ?? row.created_at).toISOString(),
  ...(row.deleted_at ? { deletedAt: row.deleted_at.toISOString() } : {}),
});

const sameItem = (expected: object, actual: Record<string, unknown> | undefined): boolean =>
  actual !== undefined &&
  Object.entries(expected).every(([key, value]) => actual[key] === value) &&
  Object.keys(actual).length === Object.keys(expected).length;

const main = async () => {
  const { stage, apply } = parseArgs();
  const table = `ctv-tbl-users-write-${stage}`;
  console.log(`${apply ? 'APLICANDO' : 'SIMULACIÓN'} — Postgres → ${table}`);

  const pg = new Client({
    connectionString: await getPostgresUrl(stage),
    ssl: { rejectUnauthorized: false },
  });
  await pg.connect();
  const { rows } = await pg.query<Row>(
    'SELECT id, sub, email, first_name, last_name, is_active, created_at, updated_at, deleted_at FROM users ORDER BY created_at',
  );
  await pg.end();

  // Sin sub no se puede operar en Cognito; un email repetido no se puede reservar dos veces.
  const withoutSub = rows.filter((row) => !row.sub);
  if (withoutSub.length > 0) {
    throw new Error(
      `${withoutSub.length} usuarios sin sub: ${withoutSub.map((r) => r.id).join(', ')}`,
    );
  }
  const seen = new Set<string>();
  for (const row of rows) {
    const email = normalizeEmail(row.email);
    if (seen.has(email))
      throw new Error(`Email repetido: usuario ${row.id}. Corregir en Postgres.`);
    seen.add(email);
  }

  const users = rows.map(toUser);
  const deleted = users.filter((user) => user.deletedAt).length;
  console.log(
    `Postgres: ${users.length} usuarios (${users.length - deleted} activos, ${deleted} borrados)`,
  );
  if (!apply) {
    console.log('Nada escrito. Repetir con --apply para cargar.');
    return;
  }

  const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
  let written = 0;
  let skipped = 0;
  for (const user of users) {
    for (const item of [toUserItem(user), toEmailItem(user)]) {
      try {
        await dynamo.send(
          new PutCommand({
            TableName: table,
            Item: item,
            ConditionExpression: 'attribute_not_exists(pk)',
          }),
        );
        written++;
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException)) throw error;
        skipped++;
        console.warn(`Ya existía, no se toca: ${item.pk} ${item.sk}`);
      }
    }
  }

  // Verificación: cada usuario y su reserva están en DynamoDB tal cual (salvo los que ya existían).
  let mismatches = 0;
  for (const user of users) {
    for (const expected of [toUserItem(user), toEmailItem(user)]) {
      const { Item } = await dynamo.send(
        new GetCommand({
          TableName: table,
          Key: { pk: expected.pk, sk: expected.sk },
          ConsistentRead: true,
        }),
      );
      if (!sameItem(expected, Item)) {
        mismatches++;
        console.error(`Distinto o faltante: ${expected.pk} ${expected.sk}`);
      }
    }
  }
  console.log(`Escritos: ${written}. Saltados (ya existían): ${skipped}.`);
  console.log(
    mismatches === 0
      ? `OK: ${users.length} usuarios y ${users.length} reservas de email verificados.`
      : `ATENCIÓN: ${mismatches} ítems difieren de Postgres (revisar si son los que ya existían).`,
  );
  if (mismatches > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
