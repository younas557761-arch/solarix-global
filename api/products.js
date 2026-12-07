const crypto = require('crypto');
const OWNER = 'younas557761-arch';
const REPO = 'solarix-global';
const PATH = 'data/products.json';
function validSession(req) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;
  const raw = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sx_admin='));
  if (!raw) return false;
  const token = raw.slice('sx_admin='.length);
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}
async function github(method, body) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Server is not configured: GITHUB_TOKEN is missing.');
  const response = await fetch('https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/' + PATH, {
    method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'GitHub storage request failed.');
  return data;
}
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const data = await github('GET');
      const decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
      return res.status(200).json(JSON.parse(decoded));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!validSession(req)) return res.status(401).json({ error: 'Please log in again.' });
    if (!Array.isArray(req.body?.products) || req.body.products.length > 100) return res.status(400).json({ error: 'Invalid product list.' });
    const products = req.body.products.map(p => ({
      id: String(p.id || '').slice(0, 100), name: String(p.name || '').slice(0, 180),
      category: String(p.category || '').slice(0, 100), moq: String(p.moq || '').slice(0, 100),
      description: String(p.description || '').slice(0, 1200), specs: String(p.specs || '').slice(0, 3000),
      price: String(p.price || 'Request a quote').slice(0, 100),
      image: typeof p.image === 'string' ? p.image : '',
      imageData: typeof p.imageData === 'string' && p.imageData.length < 3300000 ? p.imageData : undefined,
      published: p.published !== false
    }));
    const current = await github('GET');
    const next = { products: products.map(({ imageData, ...p }) => imageData ? { ...p, image: imageData } : p) };
    const encoded = Buffer.from(JSON.stringify(next, null, 2)).toString('base64');
    await github('PUT', { message: 'Update SOLARIX product catalogue', content: encoded, sha: current.sha });
    return res.status(200).json(next);
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Server error' });
  }
};