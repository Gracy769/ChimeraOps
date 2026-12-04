import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Like, D1StatementLike } from '../env.ts';

/** Test helper: a real in-memory SQLite database behind the D1 interface, using the real migration. */
export function createFakeD1(): D1Like & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const dir = new URL('../../migrations/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    raw.exec(readFileSync(new URL(file, dir), 'utf8'));
  }

  const makeStatement = (sql: string, values: unknown[] = []): D1StatementLike => ({
    bind: (...v) => makeStatement(sql, v),
    async run() {
      raw.prepare(sql).run(...(values as never[]));
      return {};
    },
    async all<T>() {
      return { results: raw.prepare(sql).all(...(values as never[])) as T[] };
    },
    async first<T>() {
      return (raw.prepare(sql).get(...(values as never[])) as T | undefined) ?? null;
    },
  });

  return {
    raw,
    prepare: (sql) => makeStatement(sql),
    async batch(statements) {
      for (const s of statements) await s.run();
      return [];
    },
  };
}
