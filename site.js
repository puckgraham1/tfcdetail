const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');

function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}

menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
nav.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.top')) setMenu(false);
});

document.querySelectorAll('.compare').forEach((comparison) => {
  const slider = comparison.querySelector('input');
  function updateDivider() {
    comparison.style.setProperty('--split', `${slider.value}%`);
    slider.setAttribute('aria-valuetext', `${slider.value}% edited before photo`);
  }

  function moveDivider(event) {
    const { left, width } = slider.getBoundingClientRect();
    slider.value = String(Math.round((event.clientX - left) / width * 100));
    updateDivider();
  }

  slider.addEventListener('input', updateDivider);
  slider.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    slider.focus({ preventScroll: true });
    slider.setPointerCapture(event.pointerId);
    moveDivider(event);
  });
  slider.addEventListener('pointermove', (event) => {
    if (slider.hasPointerCapture(event.pointerId)) moveDivider(event);
  });
  updateDivider();
});

const form = document.querySelector('#quote-form');
const summary = document.querySelector('#package-summary');
const status = document.querySelector('#status');
const quoteCopyFallback = document.querySelector('#quote-copy-fallback');
const sendQuote = document.querySelector('#send-quote');
const photoInput = document.querySelector('#quote-photos');
const photoList = document.querySelector('#photo-list');
const photoStatus = document.querySelector('#photo-status');
const { customer, vehicle, address: serviceLocation, interior, exterior, coating } = form.elements;
const selectedPhotos = [];
const maxPhotoBytes = 3_000_000;
let requestId;
const maxPhotos = 4;
const typeField = document.getElementById('qType');
let vehicleCount=1, activeVehicle=0, quoteStage=0;
let vehicles=[null];
const modelInputs=()=>Array.from(document.querySelectorAll('#vehicle-models input'));
const photoVehicle=document.getElementById('photo-vehicle');
const money=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
function snapshotVehicle(){
  return {type:typeField.value,interior:interior.value,exterior:exterior.value,coating:coating.value,condition:form.elements.condition.value,addOns:selectedAddOns()};
}
function saveVehicle(){vehicles[activeVehicle]=snapshotVehicle();}
function loadVehicle(index){
  activeVehicle=index;
  const v=vehicles[index]||{};
  typeField.value=v.type||'';
  interior.value=v.interior||'';exterior.value=v.exterior||'';coating.value=v.coating||'';
  form.elements.condition.value=v.condition||'';
  form.querySelectorAll('[name="addon"]').forEach(x=>x.checked=(v.addOns||[]).includes(x.value));
}
function vehiclePrice(v){
  if(!v)return 0;
  const detail=packageNames[v.interior+'|'+v.exterior]||v.interior||(v.exterior===prepWash?'':v.exterior);
  const base=(rates[detail]||0)+(rates[v.coating]||0);
  const sizes={'Sedan / Coupe':0,'Hatchback / Crossover':10,'Small SUV':20,'Midsize / Large SUV':30,'Truck / Van':45};
  return base?base+(conditionRates[v.condition]||0)+(sizes[v.type]||0):0;
}
function vehicleServices(v){return [v.interior,v.exterior,v.coating,...v.addOns].filter(Boolean).join(' · ');}
function combined(){
  const subtotal=vehicles.slice(0,vehicleCount).reduce((sum,v)=>sum+vehiclePrice(v),0);
  const discount=vehicleCount>1?Math.round(subtotal*10)/100:0;
  return {subtotal,discount,total:(Math.round(subtotal*100)-Math.round(discount*100))/100};
}
function currentCombined(){return vehicleCount>1&&activeVehicle===vehicleCount-1&&quoteStage>=6;}
function syncVehicleFields(){
  const wrap=document.getElementById('vehicle-models');
  const first=wrap.querySelector('label');
  first.firstChild.textContent=vehicleCount>1?'Vehicle 1 — year, make and model':'Year, make and model';
  const existing=modelInputs();
  for(let i=existing.length;i<vehicleCount;i++){
    const label=document.createElement('label');
    label.textContent='Vehicle '+(i+1)+' — year, make and model';
    const input=document.createElement('input');
    input.name='vehicle'+(i+1);input.required=true;input.maxLength=100;input.placeholder='2021 Toyota RAV4';
    label.append(input);wrap.append(label);
  }
  for(const input of modelInputs().slice(vehicleCount))input.closest('label').remove();
  const prev=photoVehicle.value;
  photoVehicle.replaceChildren(...Array.from({length:vehicleCount},(_,i)=>new Option('Vehicle '+(i+1),String(i))));
  photoVehicle.value=Number(prev)<vehicleCount?prev:'0';
  if(!photoVehicle.value)photoVehicle.value='0';
  document.getElementById('photo-vehicle-label').hidden=vehicleCount===1;
}
function setVehicleCount(n){
  if(n===vehicleCount)return;
  saveVehicle();
  vehicleCount=n;
  vehicles.length=n;
  for(let i=0;i<n;i++)if(!vehicles[i])vehicles[i]=null;
  for(let i=selectedPhotos.length-1;i>=0;i--)if(selectedPhotos[i].vehicleIndex>=n){
    URL.revokeObjectURL(selectedPhotos[i].url);selectedPhotos.splice(i,1);
  }
  if(activeVehicle>=n)loadVehicle(n-1);
  syncVehicleFields();
  renderPhotos();
  quoteChanged();
}
function renderCombined(){
  const {subtotal,discount,total}=combined();
  const unknown=vehicles.slice(0,vehicleCount).some(v=>!vehiclePrice(v)||v?.condition==='Not sure'||v?.addOns?.length);
  document.querySelector('#amount').textContent=total?'From '+money(total):'Photo review needed';
  const breakdown=document.getElementById('breakdown');
  breakdown.replaceChildren();
  function row(label,value,cls=''){
    const div=document.createElement('div');div.className=cls;
    const left=document.createElement('span'), right=document.createElement('span');
    left.textContent=label;right.textContent=value;div.append(left,right);breakdown.append(div);
  }
  vehicles.slice(0,vehicleCount).forEach((v,i)=>{
    if(!v)return;
    row('Vehicle '+(i+1)+' · '+v.type+' — '+vehicleServices(v),vehiclePrice(v)?money(vehiclePrice(v)):'Review','multi-row');
  });
  row('Subtotal',money(subtotal),'multi-subtotal');
  row('Multi-vehicle discount (10%)','−'+money(discount),'multi-savings');
  document.querySelector('#terms').textContent=unknown?'Discount applies to priced services. Add-ons and condition review may change the total.':'10% multi-vehicle savings included. Final price and availability will be confirmed.';
  document.querySelector('#qReview').textContent=vehicleCount+' vehicles · One appointment request';
}
function selectedVehicles(){
  saveVehicle();
  const inputs=modelInputs();
  return vehicles.slice(0,vehicleCount).map((v,i)=>({
    vehicle:(v.type+' — '+inputs[i].value.trim()).slice(0,140),
    interior:v.interior,exterior:v.exterior,coating:v.coating,condition:v.condition,addOns:v.addOns,
    package:packageNames[v.interior+'|'+v.exterior]||(v.exterior===prepWash?(v.interior||'Ceramic coating'):'Custom detail')
  }));
}
function missingHeavyPhotos(){
  saveVehicle();
  return vehicles.slice(0,vehicleCount).map((v,i)=>v?.condition==='Very heavy'&&!selectedPhotos.some(p=>p.vehicleIndex===i)?i+1:0).filter(Boolean);
}


const prepWash='Ceramic Coating Prep Wash';
const packageNames = {
  'Mini Interior|Mini Exterior': 'Standard Detail',
  'Full Interior|Mini Exterior': 'Interior Focused',
  'Mini Interior|Premium Exterior': 'Exterior Focused',
  'Full Interior|Premium Exterior': 'Full Package'
};

function selectedPackage(addOns) {
  if(exterior.value===prepWash)return interior.value||'Ceramic coating';
  const hasDetail = interior.value || exterior.value || (addOns.length && !coating.value);
  return hasDetail ? packageNames[`${interior.value}|${exterior.value}`] || 'Custom detail' : '';
}
const selectedAddOns = () => [...form.querySelectorAll('[name="addon"]:checked')].map((input) => input.value);


const conditionRates={'Light':0,'Moderate':15,'Heavy':40,'Very heavy':75,'Not sure':0};
const rates = {'Standard Detail':189,'Interior Focused':229,'Exterior Focused':219,'Full Package':259,
'Mini Interior':119,'Full Interior':159,'Mini Exterior':89,'Premium Exterior':119,
'1-Year Ceramic Coating':449,'3–5 Year Ceramic Coating':649,'5–8 Year Ceramic Coating':799};
function renderEstimate(addOns) {
  const detail = packageNames[interior.value+'|'+exterior.value] || interior.value || (exterior.value===prepWash?'':exterior.value);
  const items = [detail,coating.value].filter(Boolean);
  const fees=conditionRates;
  const level=form.elements.condition.value;
  const sizes={'Sedan / Coupe':0,'Hatchback / Crossover':10,'Small SUV':20,'Midsize / Large SUV':30,'Truck / Van':45};
  const fee=(fees[level]||0)+(sizes[document.getElementById('qType').value]||0);
  const total = items.reduce((sum,key)=>sum+rates[key],0)+(items.length?fee:0);
  const label=document.querySelector('label[for="quote-photos"] span');
  if(label){const heavy=vehicles.some(v=>v?.condition==='Very heavy')||level==='Very heavy';label.textContent=heavy?'(at least one per very heavy vehicle)':'(optional)';}
  document.querySelector('#amount').textContent = total ? 'From $'+total.toLocaleString('en-US') : addOns.length ? 'Photo review needed' : 'Select a service';
  const type=document.getElementById('qType').value;
  const money=v=>'$'+v.toLocaleString('en-US');
  const saving=packageNames[interior.value+'|'+exterior.value]?rates[interior.value]+rates[exterior.value]-rates[detail]:0;
  const deal=saving>0?'<small class="saving">'+detail+' · You save '+money(saving)+' vs. separate services</small>':'';
  const row=(label,value)=>'<div><span>'+label+'</span><span>'+value+'</span></div>';
  const pending=level==='Not sure';
  document.getElementById('breakdown').innerHTML=items.map(k=>row(k,money(rates[k]))).join('')+
    (exterior.value===prepWash&&coating.value?row('Prep wash','Included'):'')+
    (total&&type?row(type,sizes[type]?'+'+money(sizes[type]):'Included'):'')+
    (total&&level?row(pending?'Condition':level+' condition',pending?'Photo review':fees[level]?'+'+money(fees[level]):'Included'):'')+
    deal+addOns.map(k=>row(k,'Photo review')).join('');
  const live=document.getElementById('livePrice');
  const labelText=total?'From '+money(total):addOns.length?'Photo review':exterior.value===prepWash?'Choose coating':'Choose services';
  const markup='<div><span>Current estimate</span><strong>'+labelText+'</strong></div>'+deal+
    (total&&(!level||pending)?'<small>Vehicle condition pending</small>':'')+
    (addOns.length?'<small>Extras priced separately after photo review</small>':'');
  if(live.innerHTML!==markup)live.innerHTML=markup;

  document.querySelector('#terms').textContent = [
    addOns.length ? 'Priced separately after photo review: '+addOns.join(', ')+'.' : '',
    level==='Very heavy'?'Please include at least one photo.':level==='Not sure'?'Final estimate pending photo review.':'',
    total ? 'Final price depends on vehicle size and condition. We’ll confirm before booking.' : addOns.length ? '' : 'Choose a service to see pricing.'
  ].filter(Boolean).join(' ');
}
function updateSelection() {
  const addOns = selectedAddOns();
  renderEstimate(addOns);
  const services = [selectedPackage(addOns), coating.value, ...addOns].filter(Boolean);
  summary.textContent = services.join(' · ') || 'Choose detailing, a ceramic coating, or an add-on.';
  interior.setCustomValidity(services.length ? '' : 'Choose at least one service or add-on.');
  saveVehicle();
  if(currentCombined())renderCombined();
}

function updateRequiredFields() {
  for (const field of [customer, serviceLocation, ...modelInputs()]) {
    field.setCustomValidity(field.value && !field.value.trim() ? 'Enter a value for this field.' : '');
  }
}

function quoteChanged() {
  requestId = undefined;
  quoteCopyFallback.hidden = true;
  document.getElementById('copy-quote-sms').href='sms:+15038409825';
  status.textContent = '';
}

form.addEventListener('input', () => {
  updateSelection();
  updateRequiredFields();
  quoteChanged();
});
document.querySelectorAll('[data-interior], [data-coating]').forEach((link) => {
  link.addEventListener('click', () => {
    if (sendQuote.disabled) return;
    if (link.dataset.coating) {
      coating.value = link.dataset.coating;
      if(!exterior.value)exterior.value=prepWash;
    } else {
      interior.value = link.dataset.interior;
      exterior.value = link.dataset.exterior;
    }
    updateSelection();
    quoteChanged();
    restartSteps();
  });
});
updateSelection();

function renderPhotos(feedback = '') {
  photoList.replaceChildren(...selectedPhotos.map(({ file, url, vehicleIndex }, index) => {
    const item = document.createElement('li');
    const preview = document.createElement('img');
    preview.alt = '';
    preview.addEventListener('error', () => { preview.hidden = true; });
    preview.src = url;

    const name = document.createElement('span');
    name.textContent = (vehicleCount>1?'Vehicle '+(vehicleIndex+1)+' · ':'')+file.name;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${file.name}`);
    remove.addEventListener('click', () => {
      if (sendQuote.disabled) return;
      URL.revokeObjectURL(url);
      selectedPhotos.splice(index, 1);
      renderPhotos('Photo removed.');
      quoteChanged();
      const remaining = photoList.querySelectorAll('button');
      (remaining[index] || remaining[index - 1] || photoInput).focus();
    });

    item.append(preview, name, remove);
    return item;
  }));
  photoList.hidden = !selectedPhotos.length;
  const count = selectedPhotos.length;
  const total = count ? `${count} of ${maxPhotos} photos selected.` : '';
  if(checkingRequest)showIssues();
  photoStatus.textContent = [feedback, total].filter(Boolean).join(' ');
}

photoInput.addEventListener('change', () => {
  const feedback = new Set();
  for (const file of photoInput.files) {
    const isSupportedImage = /^(image\/(jpeg|png|webp|hei[cf]))$/i.test(file.type)
      || (!file.type && /\.(jpe?g|png|webp|hei[cf])$/i.test(file.name));
    if (!isSupportedImage || !file.size) {
      feedback.add('Choose a JPG, PNG, WebP, or HEIC image.');
      continue;
    }
    const vehicleIndex=vehicleCount>1?Number(photoVehicle.value):0;
    if (selectedPhotos.some(({ file: previous,vehicleIndex:previousIndex }) =>
      previousIndex===vehicleIndex &&
      previous.name === file.name && previous.size === file.size && previous.lastModified === file.lastModified
    )) continue;
    if (selectedPhotos.length === maxPhotos) {
      feedback.add('You can add up to four photos.');
      break;
    }
    const totalBytes = selectedPhotos.reduce((total, photo) => total + photo.file.size, file.size);
    if (totalBytes > maxPhotoBytes) {
      feedback.add('Photos must be 3 MB or less in total. Try a smaller image.');
      continue;
    }
    selectedPhotos.push({ file, url: URL.createObjectURL(file),vehicleIndex });
  }
  photoInput.value = '';
  renderPhotos([...feedback].join(' '));
  quoteChanged();
});

function encodePhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, content: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error('A photo couldn’t be read. Try selecting it again.'));
    reader.readAsDataURL(file);
  });
}

const errorSummary=document.getElementById('request-errors');
const requestFields=()=>Array.from(document.querySelectorAll('#qContact [required]'));
const fieldMessages={
 customer:'Please enter your name.',
 email:'Please enter a valid email address.',
 date:'Please choose today or a future date.',
 time:'Please select morning, afternoon, or night.',
 address:'Please enter your service address, including city and ZIP.',
 vehicle:'Please enter your vehicle’s year, make and model.',
 photos:'Please add a vehicle photo for very heavy cleaning.'
};
let checkingRequest=false;
function showIssues(moveFocus=false){
  let first=null;
  for(const field of [...requestFields(),photoInput]){
    const invalid=field===photoInput
      ? missingHeavyPhotos().length>0
      : !field.validity.valid;
    const id='issue-'+field.name;
    let message=document.getElementById(id);
    if(invalid){
      if(!first)first=field;
      if(!message){
        message=document.createElement('span');
        message.id=id;
        message.className='field-error';
        message.textContent=field===photoInput?'Please add a photo for '+(vehicleCount>1?'vehicle '+missingHeavyPhotos().join(', '):'very heavy cleaning')+'.':fieldMessages[field.name]||'Please complete this field.';
        (field===photoInput?field.nextElementSibling:field).after(message);
      }
      if(field===photoInput)message.textContent='Please add a photo for '+(vehicleCount>1?'vehicle '+missingHeavyPhotos().join(', '):'very heavy cleaning')+'.';
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-describedby',field===photoInput? 'photo-help photo-status '+id:id);
    }else if(message){
      message.remove();
      field.removeAttribute('aria-invalid');
      if(field===photoInput)field.setAttribute('aria-describedby','photo-help photo-status');
      else field.removeAttribute('aria-describedby');
    }
  }
  errorSummary.hidden=!first;
  if(first&&moveFocus){
    errorSummary.textContent='Please complete the highlighted fields before sending your request.';
    first.focus({preventScroll:true});
    const target=first===photoInput?first.nextElementSibling:first.closest('label');
    target.scrollIntoView({block:'center',behavior:'instant'});
  }
  return !first;
}
function validateRequest(){
  updateRequiredFields();
  updateSelection();
  checkingRequest=true;
  return showIssues(true);
}
form.addEventListener('input',()=>{if(checkingRequest)showIssues()});
form.addEventListener('change',()=>{if(checkingRequest)showIssues()});
form.noValidate=true;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sendQuote.disabled) return;
  if(!validateRequest())return;
  const fields = Object.fromEntries(new FormData(form));
  delete fields.photos;
  const cars=selectedVehicles();
  fields.vehicle=cars[0].vehicle;
  for(let i=2;i<=4;i++)delete fields['vehicle'+i];
  requestId ??= crypto.randomUUID();
  const id = requestId;
  const controls = [...form.elements].filter((control) => !control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  sendQuote.textContent = 'Sending…';
  status.textContent = 'Sending your appointment request…';

  try {
    const photos = await Promise.all(selectedPhotos.map(async ({file,vehicleIndex})=>({...await encodePhoto(file),vehicleIndex})));
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, ...cars[0], photos, id, ...(vehicleCount>1?{vehicles:cars}:{}) }),
      signal: AbortSignal.timeout(40000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Your quote request couldn’t be sent. Please try again.');
    }
    completeRequest(result);
    form.reset();
    quoteCopyFallback.hidden = true;
    selectedPhotos.splice(0).forEach(({ url }) => URL.revokeObjectURL(url));
    renderPhotos();
    updateSelection();
    requestId = undefined;
    status.textContent = 'Appointment request received.';
  } catch (error) {
    status.textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'We couldn’t confirm your request was sent. Please try again.'
      : error.message;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    sendQuote.textContent = 'Request appointment by email';
  }
});

function buildQuoteText() {
  const fields=new FormData(form), cars=selectedVehicles(), pricing=combined();
  const rows=(items)=>items.map(([label,value])=>label+': '+(String(value??'').trim()||'N/A')).join('\n');
  const sections=cars.map((car,i)=>['VEHICLE '+(i+1),rows([
    ['Vehicle',car.vehicle],['Package',car.package],['Interior',car.interior],['Exterior',car.exterior],['Ceramic coating',car.coating],['Add-ons',car.addOns.join(', ')],['Condition',car.condition],
    ['Starting estimate',vehiclePrice(vehicles[i])?money(vehiclePrice(vehicles[i])):'Photo review needed'],
    ['Photos',selectedPhotos.some(p=>p.vehicleIndex===i)?'To be attached in Messages':'N/A']
  ])]);
  const total=pricing.total?money(pricing.total):'Photo review needed';
  sections.push(['ESTIMATE',rows([['Subtotal',money(pricing.subtotal)],...(vehicleCount>1?[['Multi-vehicle discount (10%)','−'+money(pricing.discount)]]:[]),['Starting total (excludes separately quoted add-ons)',total]])]);
  sections.push(['CONTACT',rows([['Name',fields.get('customer')],['Email',fields.get('email')],['Phone',fields.get('phone')]])],
    ['PREFERRED APPOINTMENT (PACIFIC)',rows([['Date',fields.get('date')],['Time',fields.get('time')],['Address',fields.get('address')]])],
    ['OTHER DETAILS',rows([['Notes',fields.get('notes')]])]);
  return ['TFC APPOINTMENT REQUEST',...sections.map(([title,details])=>title+'\n'+details)].join('\n\n');
}

const copyQuoteSms = document.querySelector('#copy-quote-sms');
const quoteCopyText = document.querySelector('#quote-copy-text');
const openQuoteSms = document.querySelector('#open-quote-sms');

function quoteSmsUrl(text) {
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const separator = appleMobile ? '&' : '?';
  return `sms:+15038409825${separator}body=${encodeURIComponent(text)}`;
}

function copyDraft(text, manual=false) {
  function selectDraft(){
    if(!manual)return;
    quoteCopyText.focus();
    quoteCopyText.select();
    quoteCopyText.setSelectionRange(0,text.length);
    status.textContent='Choose Copy, then paste the quote into Messages.';
  }
  try {
    navigator.clipboard.writeText(text).then(()=>{
      if(manual)status.textContent='Quote copied. Paste it into Messages and tap Send.';
    },selectDraft);
  } catch { selectDraft(); }
}
document.getElementById('copy-draft').addEventListener('click',()=>copyDraft(quoteCopyText.value,true));
copyQuoteSms.addEventListener('click', event => {
  if(sendQuote.disabled){event.preventDefault();return;}
  if(!validateRequest()){event.preventDefault();return;}
  const text=buildQuoteText();
  // Use the tapped link's native navigation without awaiting clipboard permissions.
  copyQuoteSms.href=openQuoteSms.href=quoteSmsUrl(text);
  quoteCopyText.value=text;
  quoteCopyFallback.hidden=false;
  status.textContent='If the draft is blank, paste your quote or use Copy quote below. Attach photos in Messages, then tap Send.';
  copyDraft(text);
});
form.elements.date.min=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'});
function completeRequest(result){
 const done=document.createElement('section');
 done.tabIndex=-1;
 done.innerHTML='<h2>Request received</h2><p>Thanks for choosing TFC Mobile Detailing! Thomas will reach out to confirm your appointment and final pricing. Your time is still pending.</p><p></p>';
 done.lastChild.textContent=(result.confirmed?'Check your email for a copy.':'We received your request, but could not confirm email delivery.');
 form.after(done);form.hidden=true;form.style.display='none';done.focus();
}

function setupSteps(){
 const condition=form.elements.condition;
 const $=id=>document.getElementById(id);
 const typeField=$('qType');
 const steps=[
 ['What do you drive?',typeField,['Sedan / Coupe','Hatchback / Crossover','Small SUV','Midsize / Large SUV','Truck / Van'],['Camry, Civic, Mustang','Golf, Mazda3 Hatchback, Crosstrek','RAV4, CR-V, Forester','Highlander, Tahoe, Pilot','F-150, Ridgeline, Odyssey']],
 ['What does the interior need?',interior,['Skip interior','Mini Interior','Full Interior'],['Exterior or coating only','A refresh for everyday dirt','A deeper interior clean']],
 ['How about the exterior?',exterior,['Skip exterior','Mini Exterior','Premium Exterior',prepWash],['No exterior detail','A maintenance wash','Our most thorough exterior wash','Free with ceramic coating']],
 ['Want ceramic protection?',coating,['No coating','1 year','3–5 years','5–8 years'],['Skip ceramic protection','$449 starting price','$649 starting price','$799 starting price']],
 ['Any extras?',null,['No extras','Pet hair removal','Sap removal','Stain removal','Sand removal'],['Continue without add-ons',...Array(4).fill('Quoted separately')]],
 ['What condition is your vehicle in?',condition,['Light','Moderate','Heavy','Very heavy','Not sure?'],[
 'A little dust, a few crumbs or a thin film of road grime.',
 'Dirt on one or two mats, crumbs under seats or grime along the lower doors.',
 'Packed dirt on several mats, sticky surfaces or dried mud around the wheels.',
 'Ground-in mud across the carpets or heavy buildup across most panels. Photo required to book.',
 'Send photos with your request and we’ll confirm the price.']],
 ['Your personalized estimate'],['Request an appointment']
 ];
 const extras=Array.from(form.querySelectorAll('[name=addon]'));
 const next=$('qNext'), back=$('qBack'), title=$('qTitle'), choices=$('qChoices');
 const offer=$('qAddVehicle'), removeVehicle=$('qRemoveVehicle');
 let step=0;
 function art(n,i){
   if(n===0){
     const roof=['M5 35L9 23L27 20L42 10H67L83 21L104 25L109 35','M10 35L11 23L17 10L24 8H62L82 21L101 25L107 35','M5 35V16L12 10H65L83 22L104 24L109 35','M4 35V9L11 5H68L85 20L106 22L110 35','M3 35V19H40V6H70L85 20L107 22L110 35'][i];
     return '<svg aria-hidden="true" viewBox="0 0 115 49"><path d="'+roof+'Z" fill="#46586a" stroke="#dce8ef" stroke-width="2"/><path fill="#10151c" d="'+['M33 20L44 12H66L78 20Z','M17 20L21 11H61L76 20Z','M13 13H64L77 21H13Z','M10 8H67L79 19H10Z','M44 9H69L80 19H44Z'][i]+'"/><path d="M56 8V21M5 26H13" stroke="#dce8ef" stroke-width="2"/><path d="M5 25H14" stroke="#ff6257" stroke-width="4"/>'+[24,88].map(x=>'<circle cx="'+x+'" cy="35" r="9" fill="#11171f" stroke="#bbc8d2" stroke-width="2"/><circle cx="'+x+'" cy="35" r="4" fill="#a3acb6"/>').join('')+'</svg>';
   }
   const key=({1:['','Toyota dashboard','Tan Acura front'],2:['','White Volkswagen exterior','Black Infiniti SUV']})[n]?.[i];
   const img=key&&document.querySelector('img[alt^="'+key+'"]');
   return img?'<img alt="" src="'+img.src+'">':'';
 }
 function refresh(){
   const field=steps[step][1];
   Array.from(choices.children).forEach((button,i)=>{
     const on=field?field.selectedIndex===i+Number(field===condition||field===typeField):i===0?!extras.some(x=>x.checked):extras[i-1].checked;
     button.setAttribute('aria-pressed',String(on));
   });
   const empty=!interior.value&&!exterior.value&&!coating.value&&!selectedAddOns().length;
   const needsCoating=step===3&&exterior.value===prepWash;
   next.disabled=(needsCoating&&!coating.value)||(step===0&&!typeField.value)||(step===4&&empty)||(step===5&&!condition.value);
   $('qHint').textContent=needsCoating?'Choose a coating to include the prep wash at no extra cost. Selecting No coating removes the prep wash.':step===5?'Rate only the areas you want cleaned. Extras are priced separately.':step===4&&empty?'Choose an extra or go back to select a service.':'';
 }
 function show(n,focus=true){
   step=n;quoteStage=n;
   $('qReview').textContent=[typeField.value,interior.value,exterior.value,coating.value,...selectedAddOns(),'Condition: '+condition.value].filter(Boolean).join(' · ');
   $('livePrice').hidden=n>=6;
   const [label,field,names,notes]=steps[n];
   title.textContent=n===6&&currentCombined()?'Your combined estimate':n===6&&vehicleCount>1?'Vehicle '+(activeVehicle+1)+' estimate':label;
   $('qCount').textContent=n<6?(vehicleCount>1?'VEHICLE '+(activeVehicle+1)+' OF '+vehicleCount+' · ':'')+'STEP '+(n+1)+' OF 6':n===6?(currentCombined()?'COMBINED ESTIMATE':vehicleCount>1?'VEHICLE '+(activeVehicle+1)+' ESTIMATE':'ESTIMATE'):'APPOINTMENT DETAILS';
   $('qFill').style.width=Math.min(100,(n+1)*100/6)+'%';
   $('qContact').hidden=n!==7;
   $('instant').hidden=n<6;
   $('qReview').hidden=n!==6;

   back.hidden=n===0&&activeVehicle===0;
   offer.hidden=n!==6||activeVehicle!==vehicleCount-1||vehicleCount>=4;
   removeVehicle.hidden=n!==6||vehicleCount===1;
   if(!removeVehicle.hidden)removeVehicle.textContent=activeVehicle===vehicleCount-1?'Remove vehicle '+vehicleCount:(vehicleCount-activeVehicle-1===1?'Remove additional vehicle':'Remove additional vehicles');
   next.hidden=n===7;
   next.textContent=n===5?'See my estimate →':n===6?(activeVehicle<vehicleCount-1?'Customize vehicle '+(activeVehicle+2)+' →':'Request an appointment →'):'Continue →';
   choices.replaceChildren();
   names?.forEach((name,i)=>{
     const button=document.createElement('button');
     button.type='button';
     const visual=art(n,i);
     if(visual)button.className='visual';
     button.innerHTML='<b></b><small></small>';
     button.firstChild.textContent=name;
     button.lastChild.textContent=step===3&&i===0&&exterior.value===prepWash?'Remove the prep wash':notes[i];
     if(n===1||n===2){if(rates[name])button.firstChild.textContent+=' · $'+rates[name]}
     if(n===3&&i===3)button.firstChild.insertAdjacentHTML('beforeend','<em>Best Value</em>');
     if(n===5){
       button.className='conditionChoice';
       const scale=i===4?'':'<span aria-hidden="true" class="level">'+[0,1,2,3].map(j=>'<i class="'+(j<=i?'filled':'')+'"></i>').join('')+'</span>';
       button.firstChild.innerHTML=scale+'<span>' +name+'</span>';
     }
     if(visual)button.insertAdjacentHTML('afterbegin',visual);
     button.onclick=()=>{
       if(field)field.selectedIndex=i+Number(field===condition||field===typeField);
       else if(i===0)extras.forEach(x=>x.checked=false);
       else extras[i-1].checked=!extras[i-1].checked;
       if(field===coating){
         if(!i&&exterior.value===prepWash)exterior.selectedIndex=0;
         if(i&&!exterior.value)exterior.value=prepWash;
         choices.children[0].lastChild.textContent=exterior.value===prepWash?'Remove the prep wash':'Skip ceramic protection';
       }
       (field||extras[i-1]||form).dispatchEvent(new Event('input',{bubbles:true}));
       refresh();
     };
     choices.append(button);
   });
   refresh();
   updateSelection();
   if(n===7)syncVehicleFields();
   if(focus)title.focus({preventScroll:true});
   if(focus&&(title.getBoundingClientRect().top<94||$('qBox').getBoundingClientRect().bottom>window.innerHeight))$('qBox').scrollIntoView({block:'start'});
 }
 back.onclick=()=>{
   if(step===0&&activeVehicle>0){saveVehicle();loadVehicle(activeVehicle-1);show(6);}
   else if(step>0)show(step-1);
 };
 offer.onclick=()=>{
   if(step!==6||activeVehicle!==vehicleCount-1||vehicleCount>=4)return;
   setVehicleCount(vehicleCount+1);
   loadVehicle(vehicleCount-1);
   show(0);
 };
 removeVehicle.onclick=()=>{
   if(step!==6||vehicleCount===1)return;
   setVehicleCount(activeVehicle===vehicleCount-1?vehicleCount-1:activeVehicle+1);
   show(6);
 };
 next.onclick=()=>{
   if(next.disabled||step===7)return;
   if(step===6&&activeVehicle<vehicleCount-1){saveVehicle();loadVehicle(activeVehicle+1);show(0);}
   else show(step+1);
 };
 form.addEventListener('submit',e=>{if(step!==7){e.preventDefault();e.stopImmediatePropagation()}},true);
 form.addEventListener('reset',()=>setTimeout(()=>{vehicleCount=1;activeVehicle=0;vehicles=[null];loadVehicle(0);syncVehicleFields();updateSelection();show(0,false)},0));
 syncVehicleFields();show(0,false);
 return ()=>show(0,false);
}
const restartSteps=setupSteps();
document.getElementById('quote-help').hidden=true;
document.getElementById('qBox').hidden=false;

const gallery = document.querySelector('#detail-photos');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const firstPhoto = gallery.firstElementChild;
// Six cards cover the widest gallery viewport after the final photo.
const repeatPhotos = Array.from(gallery.children).slice(0, 6).map((photo) => {
  const repeat = photo.cloneNode(true);
  repeat.classList.add('gallery-repeat');
  repeat.inert = true;
  repeat.setAttribute('aria-hidden', 'true');
  return repeat;
});
gallery.append(...repeatPhotos);

let galleryVisible = false;
let galleryFrame = 0;
let previousFrame = 0;
let loopWidth = 0;
let offset = gallery.scrollLeft;
let lastScrollLeft = offset;
let resumeAt = 0;

function glideGallery(now) {
  const currentScroll = gallery.scrollLeft;
  if (currentScroll !== lastScrollLeft) {
    offset = currentScroll;
    resumeAt = now + 850;
  }

  const beingUsed = gallery.matches(':active, :focus-visible, :has(:focus-visible)');
  if (now >= resumeAt && !beingUsed) {
    const elapsed = previousFrame ? Math.min(now - previousFrame, 50) : 0;
    offset = (Math.max(0, offset) + elapsed * 0.06) % loopWidth;
    gallery.scrollLeft = offset;
  }

  lastScrollLeft = gallery.scrollLeft;
  previousFrame = now;
  galleryFrame = window.requestAnimationFrame(glideGallery);
}

function syncGallery() {
  window.cancelAnimationFrame(galleryFrame);
  gallery.classList.toggle('is-looping', !reducedMotion.matches);
  if (!galleryVisible || reducedMotion.matches) return;

  loopWidth = repeatPhotos[0].getBoundingClientRect().left - firstPhoto.getBoundingClientRect().left;
  previousFrame = 0;
  offset = gallery.scrollLeft;
  lastScrollLeft = offset;
  if (loopWidth > 0) galleryFrame = window.requestAnimationFrame(glideGallery);
}

new IntersectionObserver(([entry]) => {
  galleryVisible = entry.isIntersecting;
  syncGallery();
}).observe(gallery);
new ResizeObserver(syncGallery).observe(gallery);
reducedMotion.addEventListener('change', syncGallery);
;(()=>{
 const topBar=document.querySelector('.top');
 function progress(){
  const max=document.documentElement.scrollHeight-innerHeight;
  topBar.style.setProperty('--read',max>0?Math.max(0,Math.min(1,scrollY/max)):0);
 }
 addEventListener('scroll',progress,{passive:true});addEventListener('resize',progress);progress();
 if('IntersectionObserver' in window){
 const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  entry.target.classList.add('in-view');
  reveal.unobserve(entry.target);
 }),{threshold:.06});
 document.querySelectorAll('main h2,.package-card,.review-card,.about-photo,.compare').forEach(el=>reveal.observe(el));
 }
})();

;(()=>{
 const desktop=matchMedia('(min-width: 901px)');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const strip=document.querySelector('.make-strip');
 const track=strip.querySelector('.make-track');
 const list=track.querySelector('.make-list');
 const control=strip.querySelector('.logo-control');
 let playing=!reduced.matches, frame=0, previous=null, x=0, width=0;
 function measure(){
   width=list.getBoundingClientRect().width;
   const repeat=track.children[1];
   if(!desktop.matches||!width)return;
   const needed=Math.max(2,Math.ceil(strip.clientWidth/width)+1);
   while(track.children.length<needed)track.append(repeat.cloneNode(true));
   while(track.children.length>needed)track.lastElementChild.remove();
 }
 function tick(now){
   if(previous!==null&&width>0)x=(x+Math.min(now-previous,80)*width/54000)%width;
   previous=now;
   track.style.transform='translate3d('+-x+'px,0,0)';
   frame=requestAnimationFrame(tick);
 }
 function sync(){
   cancelAnimationFrame(frame);previous=null;
   control.hidden=!desktop.matches;
   control.textContent=playing?'Ⅱ':'▶';
   control.title=playing?'Pause vehicle logos':'Play vehicle logos';
   control.setAttribute('aria-label',control.title);
   if(!desktop.matches){
     while(track.children.length>2)track.lastElementChild.remove();
     track.style.removeProperty('transform');x=0;return;
   }
   measure();
   if(playing&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 control.addEventListener('click',()=>{playing=!playing;sync()});
 reduced.addEventListener('change',()=>{playing=!reduced.matches;sync()});
 desktop.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('resize',measure);
 sync();
})();
