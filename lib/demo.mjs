import { createHash, timingSafeEqual } from 'node:crypto'

// Temporary demo account. Keep the plaintext password out of the repository.
const verifier = Buffer.from('f1eabeee739912ba25ca92aff68048ad5b94814b3493da59f3247b0966555751', 'hex')
const expires = Date.parse('2026-12-24T18:30:00Z')
const user = { id: 'demo', name: 'Demo' }
const hash = value => createHash('sha256').update(value).digest()
const valid = token => Date.now() < expires && timingSafeEqual(hash(token), verifier)

export function authenticate(req) {
  const token = (req.headers.get('cookie') || '').match(/(?:^|;\s*)pulse_demo=([a-f0-9]{64})(?:;|$)/)?.[1]
  return token && valid(token) ? user.id : null
}

export async function authRoute(req, env, path) {
  const url = new URL(req.url)
  const reply = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
  const cookie = (value, age) => ({ 'Set-Cookie': `pulse_demo=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}` })

  if (path === '/api/auth/me' && req.method === 'GET') {
    return authenticate(req) ? reply({ user }) : reply({ error: 'Sign in required.' }, 401)
  }
  if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return reply({ error: 'Request rejected.' }, 403)
  if (path === '/api/auth/logout') return reply({ success: true }, 200, cookie('', 0))
  if (path !== '/api/auth/login') return reply({ error: 'Login only; signup is disabled.' }, 404)
  if (Date.now() >= expires) return reply({ error: 'Temporary access has expired.' }, 403)

  const body = await req.json().catch(() => null)
  if (typeof body?.password !== 'string' || body.username !== user.id) return reply({ error: 'Invalid user ID or password.' }, 401)
  const token = hash(`pulse-demo:${body.password}`).toString('hex')
  if (!valid(token)) return reply({ error: 'Invalid user ID or password.' }, 401)
  return reply({ user }, 200, cookie(token, 3600))
}
