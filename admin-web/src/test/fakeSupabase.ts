// A stand-in for the Supabase client in unit tests. Each table answers with
// the result set for it; every query is recorded so tests can check what was
// asked. Only the methods the web uses are here.

type Result = { data: unknown; error: { code?: string; message?: string } | null };

export type Call = { table: string; steps: [string, ...unknown[]][] };

type AuthAnswer = { error: unknown };

export function fakeSupabase(
  results: Record<string, Result>,
  session: unknown = null,
  auth: { signIn?: AuthAnswer; update?: AuthAnswer } = {},
) {
  const calls: Call[] = [];
  const authCalls: [string, unknown][] = [];
  const client = {
    calls,
    authCalls,
    from(table: string) {
      const call: Call = { table, steps: [] };
      calls.push(call);
      const answer = () => Promise.resolve(results[table] ?? { data: null, error: null });
      const builder: Record<string, unknown> = {};
      for (const name of ['select', 'eq', 'in', 'order', 'update', 'insert', 'delete']) {
        builder[name] = (...args: unknown[]) => {
          call.steps.push([name, ...args]);
          return builder;
        };
      }
      builder.maybeSingle = answer;
      builder.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => answer().then(resolve, reject);
      return builder;
    },
    auth: {
      getSession: () => Promise.resolve({ data: { session } }),
      signInWithPassword: (credentials: unknown) => {
        authCalls.push(['signInWithPassword', credentials]);
        return Promise.resolve({ data: {}, error: auth.signIn?.error ?? null });
      },
      updateUser: (attributes: unknown) => {
        authCalls.push(['updateUser', attributes]);
        return Promise.resolve({ data: {}, error: auth.update?.error ?? null });
      },
    },
  };
  return client;
}
