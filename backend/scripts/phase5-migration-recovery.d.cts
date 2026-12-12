import type { PoolClient } from 'pg';

export interface Checkpoint {
  version: number;
  migration: string;
  checksum: string;
  identity: Record<string, string>;
  history: unknown[];
  schema: Record<string, unknown[]>;
  rows: Record<string, { count: string; hash: string }>;
  originalFunctions: Array<{ definition: string }>;
  originalKeys: Array<{ table: string; name: string; definition: string }>;
}
export function checkpoint(db: PoolClient): Promise<Checkpoint>;
export function rollback(db: PoolClient, saved: Checkpoint): Promise<void>;
export function rows(db: PoolClient): Promise<Checkpoint['rows']>;
export function schema(db: PoolClient): Promise<Checkpoint['schema']>;
export const migration: string;
export function digest(value: string | Buffer): string;
