const recipient = 'tfcafarelli@gmail.com';
const maxPhotoBytes = 3_000_000;
const allowedImage = /\.(?:jpe?g|png|webp|hei[cf])$/i;
const fields = [
  ['date','Preferred date',10], ['time','Preferred time (Pacific)',9], ['address','Service address',180], ['customer', 'Name', 80], ['email', 'Email', 254], ['phone', 'Phone', 32],
  ['vehicle', 'Vehicle', 140],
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
  const { customer, email, vehicle, condition } = values;
  const addOns = Array.isArray(body.addOns)
    ? ['Pet hair removal', 'Sap removal','Stain removal','Sand removal'].filter((service) => body.addOns.includes(service))
    : [];
  if (!customer || !vehicle || !condition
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
const packageNames = {
  'Mini Interior|Mini Exterior': 'Standard Detail',
  'Full Interior|Mini Exterior': 'Interior Focused',
  'Mini Interior|Premium Exterior': 'Exterior Focused',
  'Full Interior|Premium Exterior': 'Full Package'
};

const rates = {'Standard Detail':189,'Interior Focused':229,'Exterior Focused':219,'Full Package':259,
'Mini Interior':119,'Full Interior':159,'Mini Exterior':89,'Premium Exterior':119,
'1-Year Ceramic Coating':449,'3–5 Year Ceramic Coating':649,'5–8 Year Ceramic Coating':799};
 if(body.lead)return res.status(400).json({error:'Please submit an appointment request.'});
 const when=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'});
 if((!values.address||!/^\d{4}-\d\d-\d\d$/.test(values.date)||values.date<when||!['Morning','Afternoon','Night'].includes(values.time)))return res.status(400).json({error:'Check your preferred date, time and service address.'});
 if(values.exterior==='Ceramic Coating Prep Wash'&&!['1-Year Ceramic Coating','3–5 Year Ceramic Coating','5–8 Year Ceramic Coating'].includes(values.coating))return res.status(400).json({error:'Select a ceramic coating for the included prep wash.'});
 if(!['','Mini Interior','Full Interior'].includes(values.interior)||!['','Mini Exterior','Premium Exterior','Ceramic Coating Prep Wash'].includes(values.exterior)||!['','1-Year Ceramic Coating','3–5 Year Ceramic Coating','5–8 Year Ceramic Coating'].includes(values.coating))return res.status(400).json({error:'Check your selected services.'});
 const detail=packageNames[values.interior+'|'+values.exterior]||values.interior||values.exterior;
const fees={'Light':0,'Moderate':15,'Heavy':40,'Very heavy':75,'Not sure':0};
 if(!Object.hasOwn(fees,condition))return res.status(400).json({error:'Choose a vehicle condition.'});
 if(condition==='Very heavy'&&!attachments.length)return res.status(400).json({error:'Please include a vehicle photo.'});
 const base=(rates[detail]||0)+(rates[values.coating]||0);
 const sizes={'Sedan / Coupe':0,'Hatchback / Crossover':10,'Small SUV':20,'Midsize / Large SUV':30,'Truck / Van':45};
 const type=vehicle.split(' — ')[0];
 if(!Object.hasOwn(sizes,type))return res.status(400).json({error:'Select your vehicle type.'});
 const price=base?base+fees[condition]+sizes[type]:0;
 text.push(condition==='Not sure'?'Condition pending review':'Condition fee $'+fees[condition]);
 const estimate=price?'Starting at $'+price+' before add-ons'+(condition==='Not sure'?' and condition review':''):'Photo review required';
 text.unshift(estimate);
 async function send(kind,payload,path=''){
 const r=await fetch('https://api.resend.com/emails'+path,{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'tfc-'+kind+'/'+body.id},body:path?undefined:JSON.stringify({from,...payload}),signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Error();
 return r.json();
 }
 try{
 await send('appointment',{to:[recipient],reply_to:email,subject:'TFC request • '+values.date+' • '+values.time+' • '+body.id.slice(0,8),html:orderEmail({v:values,id:body.id,type,detail,rates,fees,sizes,price,addOns,count:attachments.length}),text:text.join('\n'),attachments});
 }catch{return res.status(502).json(unavailable)}
 const result={ok:true};
 await send('receipt',{to:[email],reply_to:recipient,subject:'TFC received your appointment request',text:'Thanks for choosing TFC Mobile Detailing! We received your request for '+values.date+' ('+values.time+', Pacific time). '+estimate+'. Your appointment is pending. Thomas will reach out to confirm the time and final price.'}).then(()=>result.confirmed=true,()=>result.confirmed=false);
 return res.status(200).json(result);
};

function orderEmail({v,id,type,detail,rates,fees,sizes,price,addOns,count}) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => '$'+n.toLocaleString('en-US');
  const ref = esc(id.slice(0,8).toUpperCase());
  const date = new Date(v.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'});
  const title = name => '<tr><td colspan="2" style="padding:23px 0 9px;border-bottom:2px solid #192431;color:#ae2731;font-size:12px;letter-spacing:1.6px;font-weight:bold">'+name+'</td></tr>';
  const cell = 'padding:11px 0;border-bottom:1px solid #e1e6ec;vertical-align:top;overflow-wrap:anywhere;word-break:break-word';
  const line = (label,value) => '<tr><td style="'+cell+';color:#506071">'+esc(label)+'</td><td align="right" style="'+cell+';padding-left:10px;font-weight:bold">'+value+'</td></tr>';
  const link = (href,label) => '<a style="color:#185581;text-decoration:underline" href="'+esc(href)+'">'+esc(label)+'</a>';
  const prep = v.exterior==='Ceramic Coating Prep Wash';
  const services = [];
  if(detail && rates[detail]){
    const description = v.interior && v.exterior && !prep ? v.interior+' + '+v.exterior : '';
    services.push(line(detail,money(rates[detail])));
    if(description)services.push('<tr><td colspan="2" style="padding:6px 0;color:#536579;font-size:13px">'+esc(description)+'</td></tr>');
  }
  if(prep)services.push(line('Coating prep wash','Included'));
  if(v.coating)services.push(line(v.coating,money(rates[v.coating])));
  if(price){
    services.push(line('Vehicle size',sizes[type]?money(sizes[type]):'Included'));
    services.push(line('Condition',v.condition==='Not sure'?'Review needed':fees[v.condition]?money(fees[v.condition]):'Included'));
  }
  for(const extra of addOns)services.push(line(extra,'Photo review'));
  const pending=addOns.length?'Extras are excluded until photo review.':'';
  const phone=v.phone.replace(/[^0-9+]/g,'');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#edf1f5"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf1f5"><tr><td align="center" style="padding:16px 6px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:white;font:15px/1.45 Arial,sans-serif;color:#16212e">
<tr><td style="background:#111b27;color:white;border-top:5px solid #e23a38;padding:20px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="color:white;font:bold italic 29px Arial">TFC<span style="color:#ff514b">.</span></td><td align="right" style="color:#d7e1ee;font:12px Arial">REQUEST #${ref}</td></tr></table>
<div style="font-size:11px;letter-spacing:2px;color:#c9d6e6">MOBILE DETAILING</div>
<div style="margin-top:18px;font-size:25px;font-weight:bold">Appointment request</div>
<div style="color:#ffb7ab;font-weight:bold;font-size:13px">Pending your approval</div></td></tr>
<tr><td style="padding:16px 20px;background:#e4ebf3"><strong style="font-size:17px">${esc(date)} &middot; ${esc(v.time)}</strong><br>${link('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(v.address),v.address)}</td></tr>
<tr><td style="padding:0 20px 22px">
<table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="table-layout:fixed;font:14px/1.4 Arial,sans-serif;color:#16212e"><tr><td width="45%"></td><td width="55%"></td></tr>
${title('CUSTOMER')}${line('Name',esc(v.customer))}${line('Email',link('mailto:'+encodeURIComponent(v.email).replace('%40','@'),v.email))}${line('Phone',phone?link('tel:'+phone,v.phone):'Not provided')}
${title('VEHICLE')}${line('Year / make / model',esc(v.vehicle.slice(type.length+3)))}${line('Type',esc(type))}${line('Condition',esc(v.condition))}
${title('SERVICE ITEMS')}${services.join('')}
<tr><td colspan="2" style="background:#182534;color:white;padding:16px;border-left:4px solid #e23a38"><div style="font-size:11px;letter-spacing:1.6px">STARTING ESTIMATE</div><strong style="font-size:26px">${price?money(price):'Photo review needed'}</strong></td></tr>
${title('CUSTOMER NOTES')}<tr><td colspan="2" style="${cell}">${esc(v.notes||'No notes provided.').replace(/\n/g,'<br>')}</td></tr>${line('Vehicle photos',count?count+' attached':'None')}
</table><p style="color:#516172;font-size:13px">${pending} Reply to confirm the final price and appointment time with the customer.</p>
<a href="mailto:${encodeURIComponent(v.email).replace('%40','@')}?subject=TFC%20appointment%20request%20%23${ref}" style="display:inline-block;padding:12px 18px;background:#bf202b;color:white;font-weight:bold;text-decoration:none;border-radius:6px">Reply to customer</a>
</td></tr></table></td></tr></table></body></html>`;
}
