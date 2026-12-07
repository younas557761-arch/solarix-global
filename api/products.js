const crypto = require('crypto');
const OWNER = 'younas557761-arch';
const REPO = 'solarix-global';
const PATH = 'data/products.json';
const API = 'https://api.github.com';
function validSession(req) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;
  const raw = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sx_admin='));
  if (!raw) return false;
  const parts = raw.slice('sx_admin='.length).split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}
async function gh(path, method='GET', body) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Server is not configured: GITHUB_TOKEN is missing.');
  const response = await fetch(API + '/repos/' + OWNER + '/' + REPO + '/contents/' + path, {
    method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(data.message || 'GitHub storage request failed.');
  }
  return data;
}
async function saveImage(id, dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error('Image must be JPG, PNG or WEBP.');
  const mime = match[1], base64 = match[2];
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp';
  const path = 'product-images/' + id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 70) + '.' + ext;
  const existing = await gh(path);
  const body = { message: 'Upload SOLARIX product image ' + id, content: base64 };
  if (existing?.sha) body.sha = existing.sha;
  await gh(path, 'PUT', body);
  return 'https://raw.githubusercontent.com/' + OWNER + '/' + REPO + '/main/' + path;
}
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const data = await gh(PATH);
      if (!data) return res.status(200).json({ products: [] });
      const decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
      return res.status(200).json(JSON.parse(decoded));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!validSession(req)) return res.status(401).json({ error: 'Please log in again.' });
    if (!Array.isArray(req.body?.products) || req.body.products.length > 100) return res.status(400).json({ error: 'Invalid product list.' });
    const products = [];
    for (const p of req.body.products) {
      const id = String(p.id || '').slice(0, 100);
      let image = typeof p.image === 'string' ? p.image : '';
      if (typeof p.imageData === 'string' && p.imageData.length > 100) {
        if (p.imageData.length > 3500000) throw new Error('Image is too large. Please use an image under 2.5 MB.');
        image = await saveImage(id, p.imageData);
      }
      products.push({
        id, name: String(p.name || '').slice(0, 180),
        category: String(p.category || '').slice(0, 100), moq: String(p.moq || '').slice(0, 100),
        description: String(p.description || '').slice(0, 1200), specs: String(p.specs || '').slice(0, 3000),
        price: String(p.price || 'Request a quote').slice(0, 100),
        image, published: p.published !== false
      });
    }
    const current = await gh(PATH);
    const encoded = Buffer.from(JSON.stringify({ products }, null, 2)).toString('base64');
    const body = { message: 'Update SOLARIX product catalogue', content: encoded };
    if (current?.sha) body.sha = current.sha;
    await gh(PATH, 'PUT', body);
    return res.status(200).json({ products });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Server error' });
  }
};
