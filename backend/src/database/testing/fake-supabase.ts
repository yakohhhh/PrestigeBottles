import type { SupabaseClient } from '@supabase/supabase-js';
import type { DbError } from '../postgrest';

/**
 * Faux client Supabase pour les tests des dépôts : chaque chaîne
 * `from(table).select()…` est enregistrée, puis résolue par la réponse
 * suivante de la file (ou par une fonction). Aucun accès réseau.
 */
export interface FakeResponse {
  data?: unknown;
  error?: DbError | null;
  count?: number | null;
}

export class FakeQuery {
  readonly calls: [string, unknown[]][] = [];

  constructor(readonly table: string) {}

  /** Premier appel d'une méthode donnée, avec ses arguments. */
  call(method: string): unknown[] | undefined {
    return this.calls.find(([name]) => name === method)?.[1];
  }

  /** Tous les appels d'une méthode (ex. chaque `eq`). */
  all(method: string): unknown[][] {
    return this.calls.filter(([name]) => name === method).map(([, args]) => args);
  }

  has(method: string, ...args: unknown[]): boolean {
    return this.all(method).some((actual) => args.every((arg, index) => Object.is(arg, actual[index]) || JSON.stringify(arg) === JSON.stringify(actual[index])));
  }

  /** Opération principale : select, insert, update, upsert ou delete. */
  get operation(): string | undefined {
    const writes = ['insert', 'update', 'upsert', 'delete'];
    return this.calls.find(([name]) => writes.includes(name))?.[0] ?? this.calls.find(([name]) => name === 'select')?.[0];
  }
}

export type Responder = (query: FakeQuery) => FakeResponse;

export function fakeSupabase(responses: FakeResponse[] | Responder = []) {
  const queries: FakeQuery[] = [];
  const queue = Array.isArray(responses) ? [...responses] : null;
  const respond = (query: FakeQuery): FakeResponse =>
    queue ? (queue.shift() ?? { data: null, error: null }) : (responses as Responder)(query);

  const chain = (query: FakeQuery): unknown => {
    const proxy: unknown = new Proxy({}, {
      get(_target, property) {
        if (property === 'then') {
          return (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => {
            try {
              const response = respond(query);
              return Promise.resolve({ data: response.data ?? null, error: response.error ?? null, count: response.count ?? null }).then(resolve, reject);
            } catch (error) {
              return Promise.reject(error).then(resolve, reject);
            }
          };
        }
        return (...args: unknown[]) => {
          query.calls.push([String(property), args]);
          return proxy;
        };
      },
    });
    return proxy;
  };

  const client = {
    from(table: string) {
      const query = new FakeQuery(table);
      queries.push(query);
      return chain(query);
    },
  };

  return { client: client as unknown as SupabaseClient, db: () => client as unknown as SupabaseClient, queries };
}
