import { createHmac, timingSafeEqual } from 'node:crypto';
import { OperationProblem } from '../../runtime/src/problem.ts';

export type PagePosition = { title: string; id: string };

export function listCursor<Position extends object = PagePosition>(secret: string, scope: string) {
  const sign = (encoded: string) => createHmac('sha256', secret).update(scope).update('\0').update(encoded).digest('base64url');

  return {
    encode(position: Position) {
      const encoded = Buffer.from(JSON.stringify(position)).toString('base64url');
      return `${encoded}.${sign(encoded)}`;
    },
    decode(cursor: string): Position {
      const [encoded, signed, ...extra] = cursor.split('.');
      const left = Buffer.from(sign(encoded));
      const right = Buffer.from(signed ?? '');
      if (extra.length || left.length !== right.length || !timingSafeEqual(left, right)) {
        throw new OperationProblem(400, 'invalid_request', 'This page link does not match the current filters.');
      }
      return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Position;
    },
  };
}
