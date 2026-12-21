import type { APIGatewayProxyEvent, APIGatewayProxyEventV2 } from 'aws-lambda';
import { InvalidJsonBodyError } from './errors';

/** REST API (v1) en AWS; HTTP API (v2) con serverless-offline en local. */
export type HttpEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2;

/** Body JSON de la petición; {} si viene vacío. */
export const getJsonBody = (event: HttpEvent): unknown => {
  if (!event.body) {
    return {};
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    throw new InvalidJsonBodyError();
  }
};

export const getHeader = (event: HttpEvent, name: string): string | undefined =>
  Object.entries(event.headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1] ?? undefined;
