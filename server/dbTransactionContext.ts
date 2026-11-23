import { AsyncLocalStorage } from "node:async_hooks";
import type { drizzle } from "drizzle-orm/mysql2";

export type DatabaseConnection = ReturnType<typeof drizzle>;
type TransactionContext = {
  connection: DatabaseConnection;
  afterCommit: Array<() => Promise<void>>;
};

// Kein globaler Verbindungswechsel: parallele Anfragen bleiben voneinander getrennt.
const transactionContext = new AsyncLocalStorage<TransactionContext>();

export function getTransactionConnection(): DatabaseConnection | undefined {
  return transactionContext.getStore()?.connection;
}

export function runWithTransactionConnection<T>(
  connection: DatabaseConnection,
  work: () => Promise<T>,
  afterCommit: Array<() => Promise<void>>
) {
  return transactionContext.run({ connection, afterCommit }, work);
}

/** Externe Benachrichtigungen erst senden, wenn alle Daten verbindlich gespeichert sind. */
export async function afterTaskCommit(
  work: () => Promise<void>
): Promise<void> {
  const context = transactionContext.getStore();
  if (context) context.afterCommit.push(work);
  else await work();
}
