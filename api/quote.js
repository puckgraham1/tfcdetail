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

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function formatQuoteEmail(values, addOns, photoCount) {
  const details = { ...values, addOns: addOns.join(', '), photos: photoCount ? String(photoCount) : '' };
  const labels = Object.fromEntries(fields.map(([key, label]) => [key, label]));
  Object.assign(labels, { addOns: 'Add-ons', photos: 'Photos attached' });
  const sections = [
    ['Requested services', ['package', 'interior', 'exterior', 'coating', 'addOns']],
    ['Vehicle', ['vehicle', 'condition']],
    ['Customer', ['customer', 'email', 'phone', 'location']],
    ['Additional information', ['notes', 'photos']]
  ];
  const groups = sections.map(([title, keys]) => [
    title, keys.map((key) => [labels[key], details[key] || 'N/A'])
  ]);

  const text = ['TFC Mobile Detailing', 'New quote request', ...groups.map(([title, rows]) =>
    [title, ...rows.map(([label, value]) => `${label}: ${value}`)].join('\n')
  )].join('\n\n');
  const content = groups.map(([title, rows]) => `
    <h2 style="margin:24px 0 8px;font-size:18px;color:#17171c">${title}</h2>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed">
      ${rows.map(([label, value]) => `<tr>
        <td width="32%" valign="top" style="padding:9px 12px 9px 0;border-bottom:1px solid #e5e5e8;color:#54545d;font-size:14px">${label}</td>
        <td valign="top" style="padding:9px 0;border-bottom:1px solid #e5e5e8;color:#17171c;font-size:15px;font-weight:${title === 'Requested services' && value !== 'N/A' ? 'bold' : 'normal'};overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value).replace(/\r?\n/g, '<br>')}</td>
      </tr>`).join('')}
    </table>`).join('');
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f3f3f5;font-family:Arial,sans-serif">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:20px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff">
        <tr><td style="padding:23px 20px;background:#16161b;color:#ffffff;border-bottom:4px solid #e94142">
          <p style="margin:0 0 8px;font-size:14px;font-weight:bold">TFC MOBILE DETAILING</p>
          <h1 style="margin:0;font-size:26px">New quote request</h1>
        </td></tr>
        <tr><td style="padding:0 20px 24px">${content}</td></tr>
      </table>
    </td></tr></table>
  </body></html>`;
  return { text, html };
}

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

  const content = formatQuoteEmail(values, addOns, attachments.length);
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
        ...content, attachments
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!result.ok) return res.status(502).json(unavailable);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json(unavailable);
  }
};
