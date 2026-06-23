import { Database } from '../server/db.js';
import { handleApiRoute } from '../server/api-routes.js';

let dbInstance = null;

async function getDb() {
  if (!dbInstance) {
    dbInstance = new Database();
    await dbInstance.ensureLoaded();
  }
  return dbInstance;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Auth-Token');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const segments = req.query.route || [];
    const path = '/api/' + (Array.isArray(segments) ? segments.join('/') : segments);
    const db = await getDb();

    let body = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    }

    const result = await handleApiRoute({
      method: req.method,
      path,
      headers: req.headers,
      body,
      db,
      onlineCount: 0,
    });

    return res.status(result.status).json(result.data);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
