const recipient = 'tfcdetails@gmail.com';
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
  const readFields = raw => Object.fromEntries(fields.map(([key, , limit]) => [
    key, typeof raw[key] === 'string' ? raw[key].trim().slice(0, limit) : ''
  ]));
  const shared = readFields(body);
  const {customer,email}=shared;
  const fail=(message,status=400)=>res.status(status).json({error:message});
  if(body.lead)return fail('Please submit an appointment request.');
  if(!customer || !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email)
      || typeof body.id !== 'string' || !/^[\da-f-]{36}$/i.test(body.id))
    return fail('Check your contact details.');
  const when=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'});
  if(!shared.address||!/^\d{4}-\d\d-\d\d$/.test(shared.date)||shared.date<when||
    !Number.isFinite(Date.parse(shared.date+'T12:00:00Z'))||
    !['Morning','Afternoon','Night'].includes(shared.time))
    return fail('Check your preferred date, time and service address.');
  const multi=Object.hasOwn(body,'vehicles');
  const rawVehicles=multi?body.vehicles:[body];
  if(!Array.isArray(rawVehicles)||rawVehicles.length<(multi?2:1)||rawVehicles.length>4||
    rawVehicles.some(v=>!v||typeof v!=='object'||Array.isArray(v)))
    return fail('Choose between one and four vehicles.');
  if(!Array.isArray(body.photos)||body.photos.length>4)return fail('Choose up to four photos.');
  const attachments=[], photoCounts=rawVehicles.map(()=>0);
  let photoBytes=0;
  for(const photo of body.photos){
    const index=multi?photo?.vehicleIndex:0;
    if(!Number.isInteger(index)||index<0||index>=rawVehicles.length||
      typeof photo?.name!=='string'||!allowedImage.test(photo.name)||
      typeof photo.content!=='string'||photo.content.length>4_000_000||
      photo.content.length%4||! /^[A-Za-z0-9+/]+={0,2}$/.test(photo.content))
      return fail('Choose valid JPG, PNG, WebP, or HEIC photos for each vehicle.');
    photoBytes+=Buffer.from(photo.content,'base64').length;
    if(photoBytes>maxPhotoBytes)return fail('Photos must be 3 MB or less in total.',413);
    photoCounts[index]++;
    attachments.push({filename:`vehicle-${multi?(index+1)+'-photo-'+photoCounts[index]:attachments.length+1}${photo.name.match(allowedImage)[0].toLowerCase()}`,content:photo.content});
  }
  const packageNames={'Mini Interior|Mini Exterior':'Standard Detail','Full Interior|Mini Exterior':'Interior Focused','Mini Interior|Premium Exterior':'Exterior Focused','Full Interior|Premium Exterior':'Full Package'};
  const rates={'Standard Detail':189,'Interior Focused':229,'Exterior Focused':219,'Full Package':259,'Mini Interior':119,'Full Interior':159,'Mini Exterior':89,'Premium Exterior':119,'1-Year Ceramic Coating':449,'3–5 Year Ceramic Coating':649,'5–8 Year Ceramic Coating':799};
  const fees={'Light':0,'Moderate':15,'Heavy':40,'Very heavy':75,'Not sure':0};
  const sizes={'Sedan / Coupe':0,'Hatchback / Crossover':10,'Small SUV':20,'Midsize / Large SUV':30,'Truck / Van':45};
  const vehicles=[];
  for(let i=0;i<rawVehicles.length;i++){
    const raw=rawVehicles[i], v=readFields(raw);
    const {condition,vehicle}=v;
    const addOns=Array.isArray(raw.addOns)?['Pet hair removal','Sap removal','Stain removal','Sand removal'].filter(x=>raw.addOns.includes(x)):[];
    const prefix=multi?'Vehicle '+(i+1)+': ':'';
    if(!vehicle||!condition||(!v.interior&&!v.exterior&&!v.coating&&!addOns.length))
      return fail(prefix+'Check vehicle information and service selection.');
    if(v.exterior==='Ceramic Coating Prep Wash'&&!['1-Year Ceramic Coating','3–5 Year Ceramic Coating','5–8 Year Ceramic Coating'].includes(v.coating))
      return fail(prefix+'Select a ceramic coating for the included prep wash.');
    if(!['','Mini Interior','Full Interior'].includes(v.interior)||
      !['','Mini Exterior','Premium Exterior','Ceramic Coating Prep Wash'].includes(v.exterior)||
      !['','1-Year Ceramic Coating','3–5 Year Ceramic Coating','5–8 Year Ceramic Coating'].includes(v.coating))
      return fail(prefix+'Check your selected services.');
    if(!Object.hasOwn(fees,condition))return fail(prefix+'Choose a vehicle condition.');
    if(condition==='Very heavy'&&!photoCounts[i])return fail(prefix+'Please include a vehicle photo.');
    const type=vehicle.split(' — ')[0];
    if(!Object.hasOwn(sizes,type)||!vehicle.slice(type.length+3).trim()||!vehicle.startsWith(type+' — '))
      return fail(prefix+'Select your vehicle type and enter its year, make and model.');
    const detail=packageNames[v.interior+'|'+v.exterior]||v.interior||v.exterior;
    const base=(rates[detail]||0)+(rates[v.coating]||0);
    const price=base?base+fees[condition]+sizes[type]:0;
    const values={...shared,vehicle:v.vehicle,condition:v.condition,package:v.package,interior:v.interior,exterior:v.exterior,coating:v.coating};
    vehicles.push({v:values,type,detail,rates,fees,sizes,price,addOns,count:photoCounts[i]});
  }

  const { RESEND_API_KEY: apiKey, QUOTE_FROM_EMAIL: from } = process.env;
  const unavailable={error:'Online quote requests are temporarily unavailable. Please text 503-840-9825 or try again later.'};
  if(!apiKey||!from)return res.status(503).json(unavailable);
  async function send(kind,payload){
    const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'tfc-'+kind+'/'+body.id},body:JSON.stringify({from,...payload}),signal:AbortSignal.timeout(6500)});
    if(!r.ok)throw Error();
    return r.json();
  }
  let owner,receipt;
  if(multi){
    owner=multiEmail(shared,vehicles,body.id,true);
    receipt=multiEmail(shared,vehicles,body.id,false);
  }else{
    const car=vehicles[0], {v,price,addOns}=car;
    const text=fields.filter(([key])=>v[key]).map(([key,label])=>label+': '+v[key]);
    if(addOns.length)text.push('Add-ons: '+addOns.join(', '));
    text.push(v.condition==='Not sure'?'Condition pending review':'Condition fee $'+fees[v.condition]);
    text.unshift(price?'Starting at $'+price+' before add-ons'+(v.condition==='Not sure'?' and condition review':''):'Photo review required');
    owner={html:orderEmail({...car,id:body.id}),text:text.join('\n')};
    receipt=receiptEmail({v,id:body.id,detail:car.detail,price,addOns});
  }
  try{
    await send('appointment',{to:[recipient],reply_to:email,subject:'TFC request • '+shared.date+' • '+shared.time+' • '+body.id.slice(0,8),...owner,attachments});
  }catch{return res.status(502).json(unavailable)}
  const result={ok:true};
  await send('receipt',{to:[email],reply_to:recipient,subject:'TFC received your appointment request',...receipt}).then(()=>result.confirmed=true,()=>result.confirmed=false);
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


// Customer-facing email. Separate from the business owner's order notification.
function receiptEmail({v,id,detail,price,addOns}) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ref = id.slice(0,8).toUpperCase();
  const firstName = v.customer.split(/\s+/)[0] || 'there';
  const date = new Date(v.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const timing = v.time+' (Pacific time)';
  const services = [v.interior,v.exterior,v.coating].filter(Boolean);
  const bundled = ['Standard Detail','Interior Focused','Exterior Focused','Full Package'].includes(detail);
  const serviceName = bundled ? detail : 'Custom detail';
  const serviceSummary = services.length ? services.join(' · ') : 'Add-on service';
  const total = price ? '$'+price.toLocaleString('en-US') : 'Pending review';
  const priceNote = price
    ? 'Starting estimate'+(addOns.length ? ' · Add-ons not included' : '')+(v.condition==='Not sure' ? ' · Condition pending review' : '')
    : 'We will confirm your estimate after reviewing the request.';
  const line = (label,value) => '<tr><td style="padding:13px 0;border-bottom:1px solid #e4e8ed;color:#657183;width:36%;vertical-align:top;font-size:13px">'+esc(label)+'</td><td style="padding:13px 0 13px 12px;border-bottom:1px solid #e4e8ed;color:#172230;font-weight:700;vertical-align:top;overflow-wrap:anywhere;word-break:break-word;font-size:14px">'+esc(value)+'</td></tr>';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TFC received your appointment request</title></head>
<body style="margin:0;padding:0;background:#edf0f3;font-family:Arial,Helvetica,sans-serif;color:#192432">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;color:#edf0f3">We've received your detail request. Here's your estimate and what happens next.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf0f3"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e0e5eb">
<tr><td style="padding:26px 24px;background:#111b26;border-top:5px solid #d52e2a;color:#ffffff">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="vertical-align:middle"><div style="font:italic 800 34px/1 Arial,Helvetica,sans-serif;letter-spacing:-2px;color:#ffffff">TFC<span style="color:#ff5b52">.</span></div><div style="font:700 10px/1.4 Arial,Helvetica,sans-serif;letter-spacing:2.1px;color:#c9d1da;margin-top:4px">MOBILE DETAILING</div></td><td align="right" style="font:700 11px/1.5 Arial,Helvetica,sans-serif;color:#c9d1da;vertical-align:middle">REQUEST #${esc(ref)}</td></tr></table>
<h1 style="font:700 29px/1.15 Arial,Helvetica,sans-serif;color:#ffffff;margin:30px 0 10px;letter-spacing:-.7px">Your request is in.</h1>
<span style="display:inline-block;border:1px solid #c98636;background:#3b2e1f;color:#ffd28d;padding:6px 10px;border-radius:5px;font-size:12px;font-weight:700">Awaiting confirmation</span></td></tr>
<tr><td style="padding:26px 24px 18px;font-size:15px;line-height:1.6">
<p style="margin:0 0 10px;font-size:17px;font-weight:bold">Hi ${esc(firstName)}!</p>
<p style="margin:0;color:#435164">Thanks for choosing TFC Mobile Detailing. I've received your appointment request and will reach out to confirm your availability and final price. Here's a copy of what you requested.</p></td></tr>
<tr><td style="padding:0 24px 18px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;border:1px solid #e4e9ee;border-radius:8px"><tr><td style="padding:17px 16px">
<div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#586679">PREFERRED APPOINTMENT</div>
<div style="font-size:19px;font-weight:800;line-height:1.35;color:#192432;margin-top:7px">${esc(date)}</div>
<div style="font-size:14px;line-height:1.5;color:#435164;margin-top:3px">${esc(timing)}</div></td></tr></table>
</td></tr>
<tr><td style="padding:0 24px 23px">
<h2 style="font:700 17px/1.3 Arial,Helvetica,sans-serif;margin:0 0 3px;color:#172230">Your detailing request</h2>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;width:100%;line-height:1.5">
${line('Vehicle',v.vehicle)}${line('Service address',v.address)}${line('Package',serviceName)}${line('Services',serviceSummary)}${line('Vehicle condition',v.condition)}${addOns.length?line('Requested add-ons',addOns.join(', ')):''}
</table></td></tr>
<tr><td style="padding:0 24px 22px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#172431;border-left:4px solid #e03b35;border-radius:7px"><tr><td style="padding:17px 18px;color:#ffffff">
<div style="font-size:11px;letter-spacing:1.5px;font-weight:700;color:#c6d0dc">YOUR ESTIMATE</div>
<div style="font-size:32px;font-weight:800;line-height:1.3;margin-top:3px;color:#ffffff">${esc(total)}</div>
<div style="font-size:12px;line-height:1.5;color:#d4dee9">${esc(priceNote)}</div></td></tr></table>
</td></tr>
<tr><td style="padding:0 24px 25px;line-height:1.6;color:#435164">
<h2 style="font:700 17px/1.3 Arial,Helvetica,sans-serif;color:#192432;margin:0 0 7px">What happens next?</h2>
<p style="margin:0 0 12px;font-size:14px">I'll personally review your request, confirm the appointment and go over the final price. Your appointment is not booked until you receive confirmation from me.</p>
<p style="margin:0 0 20px;font-size:14px">Have any questions or need to make a change? Just reply to this email or contact me below.</p>
<a href="mailto:${recipient}?subject=TFC%20appointment%20request%20%23${esc(ref)}" style="display:inline-block;background:#c92c29;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:6px;padding:13px 18px">Email Thomas</a>
<p style="margin:22px 0 0;font-size:14px">Thank you for supporting my student-owned business!<br><strong style="color:#192432">Thomas Cafarelli</strong><br><span style="color:#657183">Owner, TFC Mobile Detailing</span></p>
</td></tr>
<tr><td align="center" style="padding:20px 14px;background:#111b26;color:#bec8d3;font-size:12px;line-height:1.8">
<strong style="color:#ffffff">TFC Mobile Detailing</strong><br><a href="https://www.tfcdetails.com/" style="color:#ffffff;text-decoration:underline">tfcdetails.com</a> &nbsp;·&nbsp; <a href="tel:+15038409825" style="color:#ffffff;text-decoration:underline">(503) 840-9825</a><br><a href="mailto:${recipient}" style="color:#ffffff;text-decoration:underline">${recipient}</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    'Hi '+firstName+'!', 'Thanks for choosing TFC Mobile Detailing. Your request is in, but your appointment is not booked until Thomas confirms it.',
    'Request #'+ref, 'Preferred appointment: '+date+' — '+timing, 'Vehicle: '+v.vehicle, 'Service address: '+v.address,
    'Package: '+serviceName, 'Services: '+serviceSummary, 'Vehicle condition: '+v.condition,
    ...(addOns.length?['Requested add-ons: '+addOns.join(', ')]:[]), 'Estimate: '+total+' ('+priceNote+')',
    'Thomas will personally review your request and confirm the appointment and final price.',
    'Questions or changes? Reply to this email, email '+recipient+' or call (503) 840-9825.',
    'Thomas Cafarelli | TFC Mobile Detailing | https://www.tfcdetails.com/'
  ].join('\n\n');
  return {html,text};
}


function multiEmail(shared,vehicles,id,owner){
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
  const ref=id.slice(0,8).toUpperCase();
  const date=new Date(shared.date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const subtotal=vehicles.reduce((sum,car)=>sum+car.price,0);
  const discount=Math.round(subtotal*10)/100;
  const total=(Math.round(subtotal*100)-Math.round(discount*100))/100;
  const pending=vehicles.some(car=>!car.price||car.addOns.length||car.v.condition==='Not sure');
  const totalLabel=total?(pending?'From ':'')+money(total):'Pending review';
  const totalNote=pending?'10% multi-vehicle discount applied to priced services. Separately quoted add-ons and condition review may change the total.':'10% multi-vehicle discount included. Final price will be confirmed before booking.';
  const row=(key,value)=>'<tr><td style="padding:9px 0;border-bottom:1px solid #e4e8ed;width:34%;color:#596778;vertical-align:top">'+esc(key)+'</td><td style="padding:9px 0 9px 10px;border-bottom:1px solid #e4e8ed;font-weight:bold;color:#172230;overflow-wrap:anywhere;word-break:break-word">'+esc(value)+'</td></tr>';
  const carServices=car=>[car.v.interior,car.v.exterior,car.v.coating].filter(Boolean).join(' · ')||'Add-on service';
  const cards=vehicles.map((car,i)=>`<tr><td style="padding:0 24px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;border:1px solid #e1e6ed;border-radius:8px"><tr><td style="padding:14px 15px;background:#f4f6f8"><div style="font-size:11px;color:#647181;font-weight:bold;letter-spacing:1px">VEHICLE ${i+1}</div><div style="font-size:18px;font-weight:bold;color:#172230;margin-top:4px">${esc(car.v.vehicle)}</div></td></tr><tr><td style="padding:0 15px 13px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;font:14px/1.45 Arial,sans-serif">
${row('Package',car.rates[car.detail]?car.detail:'Custom detail')}
${row('Services',carServices(car))}
${row('Condition',car.v.condition)}
${row('Add-ons',car.addOns.join(', ')||'None')}
${owner?row('Photos',car.count+' attached'):''}
</table><div style="padding-top:12px;font-size:17px;font-weight:bold;color:#172230">${car.price?'From '+money(car.price):'Photo review needed'}</div></td></tr></table></td></tr>`).join('');
  const heading=owner?'Multi-vehicle appointment request':'Your request is in.';
  const intro=owner?'Review the details and confirm final pricing and availability with the customer.':"Thanks for choosing TFC Mobile Detailing! I'll personally review your request and confirm availability and your final price.";
  const contact=owner?`<p style="line-height:1.5;font-size:14px;color:#435164;margin:8px 0 0">${esc(shared.customer)}<br>${esc(shared.email)}<br>${esc(shared.phone||'Phone not provided')}</p>`:'';
  const action=owner?'Reply to customer':'Email Thomas';
  const mailTo=owner?shared.email:recipient;
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#edf0f3;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf0f3"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:white;border-radius:12px;border:1px solid #e1e6ed;color:#172230">
<tr><td style="padding:26px 24px;background:#111b26;border-top:5px solid #d52e2a;color:white"><table role="presentation" width="100%"><tr><td><div style="font:italic 800 34px/1 Arial;letter-spacing:-2px;color:white">TFC<span style="color:#ff6257">.</span></div><div style="font-size:10px;letter-spacing:2px;margin-top:5px;color:#c9d1da">MOBILE DETAILING</div></td><td align="right" style="font-size:11px;font-weight:bold;color:#c9d1da">REQUEST #${esc(ref)}</td></tr></table><h1 style="font-size:28px;line-height:1.2;margin:25px 0 10px;color:white">${heading}</h1><span style="display:inline-block;padding:6px 10px;border-radius:5px;border:1px solid #c98636;background:#3b2e1f;color:#ffd28d;font-size:12px;font-weight:bold">Awaiting confirmation</span></td></tr>
<tr><td style="padding:24px;color:#435164;font-size:15px;line-height:1.6">${owner?'':'<strong>Hi '+esc(shared.customer.split(/\s+/)[0])+'!</strong><br>'}${intro}${contact}</td></tr>
<tr><td style="padding:0 24px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;border:1px solid #e1e6ed;border-radius:8px"><tr><td style="padding:16px;line-height:1.55;color:#172230"><div style="color:#657183;font-size:11px;letter-spacing:1px;font-weight:bold">PREFERRED APPOINTMENT</div><strong style="font-size:17px">${esc(date)} · ${esc(shared.time)} (Pacific)</strong><br>${esc(shared.address)}<br>${vehicles.length} vehicles at one service address</td></tr></table></td></tr>
${cards}
<tr><td style="padding:0 24px 20px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#172431;border-left:4px solid #e03b35;border-radius:8px"><tr><td style="padding:17px 18px;color:white"><div style="font-size:11px;color:#c9d1da;letter-spacing:1.5px;font-weight:bold">COMBINED ESTIMATE</div><div style="font-size:32px;font-weight:bold;margin:4px 0">${esc(totalLabel)}</div><div style="font-size:13px;color:#c9d1da">Subtotal: ${money(subtotal)}</div><div style="color:#9ce2b3;font-size:14px;font-weight:bold">Multi-vehicle savings (10%): −${money(discount)}</div><div style="color:#d4dee9;font-size:13px;line-height:1.5">${esc(totalNote)}</div></td></tr></table></td></tr>
<tr><td style="padding:0 24px 24px;color:#435164;font-size:14px;line-height:1.6">${shared.notes?'<strong>Notes</strong><br>'+esc(shared.notes)+'<br><br>':''}<strong style="color:#172230">What happens next?</strong><p style="margin:5px 0 18px">Your appointment is not booked until Thomas confirms the timing and final price. Multiple vehicles may require an adjusted schedule.</p><a href="mailto:${esc(encodeURIComponent(mailTo).replace('%40','@'))}?subject=TFC%20appointment%20request%20%23${esc(ref)}" style="display:inline-block;background:#c92c29;color:white;padding:12px 18px;border-radius:6px;text-decoration:none;font-weight:bold">${action}</a>${owner?'':'<p style="margin:20px 0 0">Thank you for supporting my student-owned business!<br><strong>Thomas Cafarelli</strong><br>Owner, TFC Mobile Detailing</p>'}</td></tr>
<tr><td align="center" style="padding:19px 12px;background:#111b26;color:#c9d1da;font-size:12px;line-height:1.8"><strong style="color:white">TFC Mobile Detailing</strong><br><a href="https://www.tfcdetails.com/" style="color:white">tfcdetails.com</a> · <a href="tel:+15038409825" style="color:white">(503) 840-9825</a><br><a href="mailto:${recipient}" style="color:white">${recipient}</a></td></tr></table></td></tr></table></body></html>`;
  const text=[heading,'Request #'+ref,'Awaiting confirmation','Preferred appointment: '+date+' • '+shared.time+' (Pacific)','Service address: '+shared.address,...(owner?['Customer: '+shared.customer+' • '+shared.email+' • '+shared.phone]:[]),...vehicles.map((c,i)=>['Vehicle '+(i+1)+': '+c.v.vehicle,'Services: '+carServices(c),'Condition: '+c.v.condition,'Add-ons: '+(c.addOns.join(', ')||'None'),'Estimate: '+(c.price?'From '+money(c.price):'Pending review'),...(owner?['Photos: '+c.count]:[])].join('\n')),'Subtotal: '+money(subtotal),'Multi-vehicle savings (10%): '+money(discount),'Combined estimate: '+totalLabel,totalNote,shared.notes?'Notes: '+shared.notes:'','Your appointment is not booked until Thomas confirms it.','Questions: '+recipient+' | (503) 840-9825'].filter(Boolean).join('\n\n');
  return {html,text};
}
