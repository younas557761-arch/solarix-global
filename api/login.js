const crypto = require('crypto');
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const expected = process.env.ADMIN_PASSWORD;
  const secret = process.env.SESSION_SECRET;
  if (!expected || !secret) return res.status(500).json({ error: 'Admin environment variables are not configured.' });
  const supplied = String(req.body?.password || '');
  const a = Buffer.from(supplied); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Incorrect password.' });
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  res.setHeader('Set-Cookie', 'sx_admin=' + payload + '.' + sig + '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800');
  return res.status(200).json({ ok: true });
};