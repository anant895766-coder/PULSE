import bcrypt from 'bcryptjs'
import { neon } from '@neondatabase/serverless'
import { SignJWT, jwtVerify } from 'jose'

const COOKIE = 'auth_token'
export function dbFor(env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not configured')
  return neon(env.DATABASE_URL)
}

function secret(env) {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters')
  return new TextEncoder().encode(env.JWT_SECRET)
}

export function cookieHeader(token, env, age = 3600) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${env.NODE_ENV === 'production' ? '; Secure' : ''}`
}

export async function authenticate(req, env) {
  try {
    const token = (req.headers.get('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
    if (!token) return null
    const { payload } = await jwtVerify(decodeURIComponent(token), secret(env), { algorithms: ['HS256'], issuer: 'pulse', audience: 'pulse-web' })
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch { return null }
}

export async function issueToken(userId, env) {
  return new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('pulse').setAudience('pulse-web').setIssuedAt().setExpirationTime('1h').sign(secret(env))
}

export async function rateAllowed(sql, key, limit = 10) {
  const rows = await sql`WITH current_limit AS (INSERT INTO auth_rate_limits (key, window_start, attempts) VALUES (${key}, date_trunc('minute', now()), 1) ON CONFLICT (key) DO UPDATE SET attempts = CASE WHEN auth_rate_limits.window_start < date_trunc('minute', now()) THEN 1 ELSE auth_rate_limits.attempts + 1 END, window_start = date_trunc('minute', now()) RETURNING attempts), cleanup AS (DELETE FROM auth_rate_limits WHERE window_start < now() - interval '1 day' RETURNING 1) SELECT attempts FROM current_limit`
  return rows[0].attempts <= limit
}

export async function authRoute(req, env, path) {
  const url = new URL(req.url)
  const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
  if (req.method === 'POST' && req.headers.get('origin') !== url.origin) return json({ error: 'Request rejected' }, 403)
  if (path === '/api/auth/logout' && req.method === 'POST') {
    if (!await authenticate(req, env)) return json({ error: 'Unauthorized' }, 401)
    return json({ success: true }, 200, { 'Set-Cookie': cookieHeader('', env, 0) })
  }
  if (path === '/api/auth/me' && req.method === 'GET') {
    const userId = await authenticate(req, env)
    if (!userId) return json({ error: 'Unauthorized' }, 401)
    const sql = dbFor(env)
    const users = await sql`SELECT id, name, email FROM users WHERE id = ${userId} LIMIT 1`
    return users[0] ? json({ user: users[0] }) : json({ error: 'Unauthorized' }, 401)
  }
  if (path === '/api/auth/signup' && req.method === 'POST') {
    let body
    try { body = await req.json() } catch { return json({ error: 'Invalid request' }, 400) }
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const passwordBytes = new TextEncoder().encode(password).length
    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || password.length < 12 || passwordBytes > 72) return json({ error: 'Enter a valid name and email, and a password of at least 12 characters (72 bytes maximum).' }, 400)
    const sql = dbFor(env)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!await rateAllowed(sql, `signup:${ip}`, 5)) return json({ error: 'Try again later.' }, 429)
    try {
      const hash = await bcrypt.hash(password, 12)
      const rows = await sql`INSERT INTO users (name, email, password_hash) VALUES (${name}, ${email}, ${hash}) RETURNING id, name, email`
      return json({ user: rows[0] }, 201, { 'Set-Cookie': cookieHeader(await issueToken(rows[0].id, env), env) })
    } catch { return json({ error: 'Could not create account. Check the details or try again.' }, 400) }
  }
  if (path === '/api/auth/login' && req.method === 'POST') {
    let body
    try { body = await req.json() } catch { return json({ error: 'Invalid request' }, 400) }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!email || !password || email.length > 255 || new TextEncoder().encode(password).length > 72) return json({ error: 'Invalid email or password.' }, 401)
    const sql = dbFor(env)
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!await rateAllowed(sql, `login:${ip}`, 20)) return json({ error: 'Invalid email or password.' }, 401)
    const users = await sql`SELECT id, name, email, password_hash FROM users WHERE email = ${email} LIMIT 1`
    const valid = users[0] && await bcrypt.compare(password, users[0].password_hash)
    if (!valid) return json({ error: 'Invalid email or password.' }, 401)
    const { password_hash, ...user } = users[0]
    return json({ user }, 200, { 'Set-Cookie': cookieHeader(await issueToken(user.id, env), env) })
  }
  return json({ error: 'Method not allowed' }, 405, { Allow: path.endsWith('/me') ? 'GET' : 'POST' })
}

export async function conversationsRoute(req, env, path, userId) {
  const sql = dbFor(env)
  const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (path === '/api/conversations' && req.method === 'GET') {
    const rows = await sql`SELECT c.id, c.created_at, max(m.created_at) AS updated_at, (array_agg(m.content ORDER BY m.created_at DESC) FILTER (WHERE m.role = 'user'))[1] AS title FROM conversations c LEFT JOIN messages m ON m.conversation_id = c.id WHERE c.user_id = ${userId} GROUP BY c.id ORDER BY c.created_at DESC LIMIT 100`
    return json({ conversations: rows })
  }
  if (path === '/api/conversations' && req.method === 'POST') {
    const rows = await sql`INSERT INTO conversations (user_id) VALUES (${userId}) RETURNING id, created_at`
    return json({ conversation: rows[0] }, 201)
  }
  const match = path.match(/^\/api\/conversations\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i)
  if (match && req.method === 'GET') {
    const rows = await sql`SELECT c.id, c.created_at, m.role, m.content, m.created_at AS message_created_at FROM conversations c LEFT JOIN messages m ON m.conversation_id = c.id WHERE c.id = ${match[1]} AND c.user_id = ${userId} ORDER BY m.created_at`
    if (!rows.length) return json({ error: 'Not found' }, 404)
    return json({ id: rows[0].id, created_at: rows[0].created_at, messages: rows.filter(r => r.role).map(({ role, content, message_created_at }) => ({ role, content, created_at: message_created_at })) })
  }
  return json({ error: 'Not found' }, 404)
}
