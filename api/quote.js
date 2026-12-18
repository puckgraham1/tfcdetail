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
 await send('appointment',{to:[recipient],reply_to:email,subject:'New appointment request • pending approval',text:text.join('\n'),attachments});
 }catch{return res.status(502).json(unavailable)}
 const result={ok:true};
 await send('receipt',{to:[email],reply_to:recipient,subject:'TFC received your appointment request',text:'Thanks for choosing TFC Mobile Detailing! We received your request for '+values.date+' ('+values.time+', Pacific time). '+estimate+'. Your appointment is pending. Thomas will reach out to confirm the time and final price.'}).then(()=>result.confirmed=true,()=>result.confirmed=false);
 return res.status(200).json(result);
};