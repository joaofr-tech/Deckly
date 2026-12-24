// A Supabase project inside the test process: the SQL of this repository on a real Postgres (PGlite),
// behind the same HTTP calls that supabase-js makes to the hosted service.
import { PGlite } from '@electric-sql/pglite';

const sqlFiles = import.meta.glob('../../supabase/**/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// What a hosted project has before any table is created.
const PLATFORM = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text unique not null);
  create function auth.uid() returns uuid language sql stable
    as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  set timezone = 'UTC';
`;

export const SERVER_URL = 'https://deckly.test';
const TOKEN_LIFE_S = 3600;

interface User { id: string; email: string; password: string; confirmed: boolean }
interface Session { userId: string; id: string }

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

export class Cloud {
  /** The real time. A device may show another one. */
  clock = Date.UTC(2026, 0, 5, 10, 0);
  requests: { method: string; path: string; body: any }[] = [];
  /** The e-mails with a link. As in the hosted service, the link goes to another site when the address is not allowed. */
  emails: { to: string; returnsTo: string }[] = [];
  confirmEmail = false;
  reachable = true;
  /** The most rows that one answer brings, whatever the app asks for. The hosted default is 1000. */
  maxRows = 1000;
  /** Runs while a request is on its way, before the server handles it. */
  onRequest: ((method: string, path: string) => Promise<void> | void) | null = null;
  private users: User[] = [];
  private sessions = new Map<string, Session>();

  private constructor(private pg: PGlite, private primaryKeys: Record<string, string>) {}

  static async start(): Promise<Cloud> {
    const pg = new PGlite();
    await pg.exec(PLATFORM);
    for (const path of Object.keys(sqlFiles).sort()) await pg.exec(sqlFiles[path]);
    const { rows } = await pg.query<{ table: string; key: string }>(
      `select i.indrelid::regclass::text as table, string_agg(a.attname, ', ') as key
       from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
       where i.indisprimary and i.indrelid::regclass::text !~ '\\.' group by 1`
    );
    return new Cloud(pg, Object.fromEntries(rows.map(r => [r.table, r.key])));
  }

  async reset() {
    await this.pg.exec('delete from auth.users');
    Object.assign(this, { clock: Date.UTC(2026, 0, 5, 10, 0), requests: [], emails: [], confirmEmail: false, reachable: true, maxRows: 1000, onRequest: null, users: [] });
    this.sessions.clear();
  }

  stop() {
    return this.pg.close();
  }

  /** Moves the real time to HH:MM of the same day. */
  at(time: string) {
    const [h, m] = time.split(':').map(Number);
    this.clock = Date.UTC(2026, 0, 5, h, m);
  }

  async addUser(email: string, password: string, confirmed = true) {
    const user = { id: crypto.randomUUID(), email, password, confirmed };
    this.users.push(user);
    await this.pg.query('insert into auth.users (id, email) values ($1, $2)', [user.id, email]);
    return user;
  }

  /** Reads as the database owner, for checks. */
  async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.pg.query<T>(sql, params)).rows;
  }

  activeSessions(email: string) {
    const id = this.users.find(u => u.email === email)?.id;
    return [...this.sessions.values()].filter(s => s.userId === id).length;
  }

  /** As after a password change on another device. */
  endAllSessions() {
    this.sessions.clear();
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : null;
    this.requests.push({ method, path: url.pathname, body });
    await Promise.race([
      this.onRequest?.(method, url.pathname),
      new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
    ]);
    if (!this.reachable || url.origin !== SERVER_URL) throw new TypeError('Failed to fetch');

    const token = new Headers(init.headers).get('authorization')?.replace('Bearer ', '') ?? '';
    if (url.pathname.startsWith('/auth/v1/')) return this.auth(method, url, body, token);
    const table = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
    if (!table) return json(404, { code: 'PGRST125', message: 'Invalid path specified in request URL' });
    return this.rest(method, table, url.searchParams, body, token);
  };

  // --- Data API -----------------------------------------------------------------------------

  private async rest(method: string, table: string, params: URLSearchParams, body: any, token: string): Promise<Response> {
    const claims = this.claims(token);
    if (claims && claims.exp * 1000 < this.clock) return this.dated(401, { code: 'PGRST303', message: 'JWT expired' });

    try {
      const rows = await this.pg.transaction(async tx => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims ? JSON.stringify(claims) : '']);
        await tx.exec(`set local role ${claims ? 'authenticated' : 'anon'}`);

        if (method === 'POST') {
          const columns = (params.get('columns') ?? Object.keys(Array.isArray(body) ? body[0] : body).join(',')).replace(/"/g, '').split(',');
          await tx.query(
            `insert into public.${table} (${columns}) select ${columns} from json_populate_recordset(null::public.${table}, $1::json)
             on conflict (${this.primaryKeys[table]}) do update set ${columns.map(c => `${c} = excluded.${c}`)}`,
            [JSON.stringify(Array.isArray(body) ? body : [body])]
          );
          return null;
        }

        const values: string[] = [];
        const where = [...params].filter(([k]) => !['select', 'order', 'limit', 'offset'].includes(k)).map(([column, value]) => {
          const [, op, operand] = /^(eq|gt|gte)\.(.*)$/.exec(value)!;
          values.push(operand);
          return `${column} ${{ eq: '=', gt: '>', gte: '>=' }[op]} $${values.length}`;
        });
        const order = params.get('order')?.replace(/\.(asc|desc)/g, ' $1');
        const { rows: [{ result }] } = await tx.query<{ result: unknown[] }>(
          `select coalesce(json_agg(t), '[]') as result from (
             select ${params.get('select') ?? '*'} from public.${table} ${where.length ? `where ${where.join(' and ')}` : ''}
             ${order ? `order by ${order}` : ''} limit ${Math.min(Number(params.get('limit') ?? this.maxRows), this.maxRows)}
           ) t`,
          values
        );
        return result;
      });
      return this.dated(method === 'POST' ? 201 : 200, rows);
    } catch (error: any) {
      return this.dated(error.code === '42501' ? (claims ? 403 : 401) : 400, { code: error.code, message: error.message });
    }
  }

  private dated(status: number, body: unknown) {
    return json(status, body, { date: new Date(this.clock).toUTCString() });
  }

  // --- Auth ---------------------------------------------------------------------------------

  private async auth(method: string, url: URL, body: any, token: string): Promise<Response> {
    const path = url.pathname.replace('/auth/v1/', '');
    const fail = (status: number, error_code: string, msg: string) => json(status, { code: status, error_code, msg });
    const sendLink = () => {
      const address = url.searchParams.get('redirect_to') ?? '';
      const allowed = address.startsWith('http://localhost:3000/'); // http://localhost:3000/**
      this.emails.push({ to: body.email, returnsTo: allowed ? address : 'http://another-site.test' });
    };

    if (path === 'token' && url.searchParams.get('grant_type') === 'password') {
      const user = this.users.find(u => u.email === body.email && u.password === body.password);
      if (!user) return fail(400, 'invalid_credentials', 'Invalid login credentials');
      if (!user.confirmed) return fail(400, 'email_not_confirmed', 'Email not confirmed');
      return json(200, this.newSession(user, crypto.randomUUID()));
    }
    if (path === 'token') {
      const session = this.sessions.get(body.refresh_token);
      if (!session) return fail(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      this.sessions.delete(body.refresh_token);
      return json(200, this.newSession(this.users.find(u => u.id === session.userId)!, session.id));
    }
    if (path === 'signup') {
      const known = this.users.find(u => u.email === body.email);
      // The service does not reveal that an address has an account: it answers with a user that has no identity.
      if (known?.confirmed) return json(200, { id: crypto.randomUUID(), email: body.email, identities: [] });
      const user = known ?? await this.addUser(body.email, body.password, !this.confirmEmail);
      if (!user.confirmed) sendLink();
      return json(200, user.confirmed ? this.newSession(user, crypto.randomUUID()) : { id: user.id, email: user.email, identities: [{ provider: 'email' }] });
    }
    if (path === 'resend' || path === 'recover') {
      sendLink();
      return json(200, {});
    }
    if (path === 'logout') {
      const claims = this.claims(token);
      for (const [refresh, session] of this.sessions) {
        const mine = session.id === claims?.session_id;
        if (session.userId === claims?.sub && (mine || url.searchParams.get('scope') !== 'local')) this.sessions.delete(refresh);
      }
      return json(204, null);
    }
    return fail(404, 'not_found', `${method} ${path} is not part of the test server`);
  }

  private newSession(user: User, id: string) {
    const expires_at = Math.floor(this.clock / 1000) + TOKEN_LIFE_S;
    const refresh_token = crypto.randomUUID();
    this.sessions.set(refresh_token, { userId: user.id, id });
    const claims = { sub: user.id, role: 'authenticated', exp: expires_at, session_id: id };
    return {
      access_token: `head.${btoa(JSON.stringify(claims))}.sign`,
      token_type: 'bearer', expires_in: TOKEN_LIFE_S, expires_at, refresh_token,
      user: { id: user.id, email: user.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date(this.clock).toISOString() }
    };
  }

  private claims(token: string): { sub: string; exp: number; session_id: string } | null {
    const payload = token.split('.')[1];
    return payload ? JSON.parse(atob(payload)) : null;
  }
}
