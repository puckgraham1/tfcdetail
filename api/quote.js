const recipient = 'tfcafarelli@gmail.com';
const maxPhotoBytes = 3_000_000;
const allowedImage = /\.(?:jpe?g|png|webp|hei[cf])$/i;
const fields = [
  ['customer', 'Name', 80], ['email', 'Email', 254], ['phone', 'Phone', 32],
  ['location', 'City or ZIP', 80], ['vehicle', 'Vehicle', 100],
  ['condition', 'Vehicle condition', 30], ['package', 'Package', 40],
  ['interior', 'Interior', 40], ['exterior', 'Exterior', 40],
  ['coating', 'Ceramic coating', 50], ['notes', 'Other details', 600]
];

module.exports = async function quote(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use the quote form to send your request.' });
  }
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(415).json({ error: 'Enable JavaScript and submit the quote form again.' });
  }

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Please check the quote form and try again.' });
  }
  if (body.website) return res.status(400).json({ error: 'Please leave the website field blank.' });
  const values = Object.fromEntries(fields.map(([key, , limit]) => [
    key, typeof body[key] === 'string' ? body[key].trim().slice(0, limit) : ''
  ]));
  const { customer, email, location, vehicle, condition } = values;
  const addOns = Array.isArray(body.addOns)
    ? ['Pet hair removal', 'Sap removal'].filter((service) => body.addOns.includes(service))
    : [];
  if (!customer || !location || !vehicle || !condition
    || !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email)
    || (!values.interior && !values.exterior && !values.coating && !addOns.length)
    || typeof body.id !== 'string' || !/^[\da-f-]{36}$/i.test(body.id)) {
    return res.status(400).json({ error: 'Check your contact details, vehicle information, and service selection.' });
  }

  if (!Array.isArray(body.photos) || body.photos.length > 4) {
    return res.status(400).json({ error: 'Choose up to four photos.' });
  }
  const attachments = [];
  let photoBytes = 0;
  for (const photo of body.photos) {
    if (typeof photo?.name !== 'string' || !allowedImage.test(photo.name)
      || typeof photo.content !== 'string' || photo.content.length > 4_000_000
      || photo.content.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.content)) {
      return res.status(400).json({ error: 'Choose valid JPG, PNG, WebP, or HEIC photos.' });
    }
    photoBytes += Buffer.from(photo.content, 'base64').length;
    if (photoBytes > maxPhotoBytes) {
      return res.status(413).json({ error: 'Photos must be 3 MB or less in total.' });
    }
    attachments.push({ filename: `vehicle-${attachments.length + 1}${photo.name.match(allowedImage)[0].toLowerCase()}`, content: photo.content });
  }

  const { RESEND_API_KEY: apiKey, QUOTE_FROM_EMAIL: from } = process.env;
  const unavailable = { error: 'Online quote requests are temporarily unavailable. Please text 503-840-9825 or try again later.' };
  if (!apiKey || !from) return res.status(503).json(unavailable);

  const text = fields.filter(([key]) => values[key]).map(([key, label]) => `${label}: ${values[key]}`);
  if (addOns.length) text.push(`Add-ons: ${addOns.join(', ')}`);
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `tfc-quote/${body.id}`
      },
      body: JSON.stringify({
        from, to: [recipient], reply_to: email, subject: 'New TFC detailing quote request',
        text: text.join('\n'), attachments
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!result.ok) return res.status(502).json(unavailable);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json(unavailable);
  }
};
