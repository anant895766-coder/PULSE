import { routeHandler } from './events-rpc.mjs'

export default function handler(req, res) {
  const path = typeof req.query?.path === 'string' ? req.query.path : ''
  if (!/^\/api\/(?:auth\/(?:signup|login|logout|me)|conversations(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$/i.test(path)) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Not found' }))
    return
  }
  return routeHandler(req, res, path)
}
