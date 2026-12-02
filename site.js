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
const { customer, vehicle, location: serviceLocation, interior, exterior, coating } = form.elements;
const selectedPhotos = [];
const maxPhotoBytes = 3_000_000;
let requestId;
const maxPhotos = 4;

const packageNames = {
  'Mini Interior|Mini Exterior': 'Standard Detail',
  'Full Interior|Mini Exterior': 'Interior Focused',
  'Mini Interior|Premium Exterior': 'Exterior Focused',
  'Full Interior|Premium Exterior': 'Full Package'
};

function selectedPackage(addOns) {
  const hasDetail = interior.value || exterior.value || (addOns.length && !coating.value);
  return hasDetail ? packageNames[`${interior.value}|${exterior.value}`] || 'Custom detail' : '';
}
const selectedAddOns = () => [...form.querySelectorAll('[name="addon"]:checked')].map((input) => input.value);

function updateSelection() {
  const addOns = selectedAddOns();
  const services = [selectedPackage(addOns), coating.value, ...addOns].filter(Boolean);
  summary.textContent = services.join(' · ') || 'Choose detailing, a ceramic coating, or an add-on.';
  interior.setCustomValidity(services.length ? '' : 'Choose at least one service or add-on.');
}

function updateRequiredFields() {
  for (const field of [customer, serviceLocation, vehicle]) {
    field.setCustomValidity(field.value && !field.value.trim() ? 'Enter a value for this field.' : '');
  }
}

function quoteChanged() {
  requestId = undefined;
  quoteCopyFallback.hidden = true;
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
    } else {
      interior.value = link.dataset.interior;
      exterior.value = link.dataset.exterior;
    }
    updateSelection();
    quoteChanged();
    customer.focus({ preventScroll: true });
  });
});
updateSelection();

function renderPhotos(feedback = '') {
  photoList.replaceChildren(...selectedPhotos.map(({ file, url }, index) => {
    const item = document.createElement('li');
    const preview = document.createElement('img');
    preview.alt = '';
    preview.addEventListener('error', () => { preview.hidden = true; });
    preview.src = url;

    const name = document.createElement('span');
    name.textContent = file.name;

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
    if (selectedPhotos.some(({ file: previous }) =>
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
    selectedPhotos.push({ file, url: URL.createObjectURL(file) });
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sendQuote.disabled) return;
  updateRequiredFields();
  updateSelection();
  if (!form.reportValidity()) return;

  const fields = Object.fromEntries(new FormData(form));
  delete fields.photos;
  const addOns = selectedAddOns();
  requestId ??= crypto.randomUUID();
  const id = requestId;
  const controls = [...form.elements].filter((control) => !control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  sendQuote.textContent = 'Sending…';
  status.textContent = 'Sending your quote request…';

  try {
    const photos = await Promise.all(selectedPhotos.map(({ file }) => encodePhoto(file)));
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, addOns, package: selectedPackage(addOns), photos, id }),
      signal: AbortSignal.timeout(25000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || 'Your quote request couldn’t be sent. Please try again.');
    }
    form.reset();
    selectedPhotos.splice(0).forEach(({ url }) => URL.revokeObjectURL(url));
    renderPhotos();
    updateSelection();
    requestId = undefined;
    status.textContent = 'Quote request sent. TFC will reply using the contact details you provided.';
  } catch (error) {
    status.textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'We couldn’t confirm your request was sent. Please try again.'
      : error.message;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    sendQuote.textContent = 'Send quote request';
  }
});

const mobileQuoteText = document.querySelector('#mobile-quote-text');
const shareQuotePhotos = document.querySelector('#share-quote-photos');
const shareQuoteHelp = document.querySelector('#share-quote-help');
const mobilePointer = window.matchMedia('(pointer: coarse)');
function updateMobileQuoteOptions() {
  mobileQuoteText.hidden = !mobilePointer.matches;
  shareQuotePhotos.hidden = !navigator.share || !navigator.canShare;
  shareQuoteHelp.hidden = mobileQuoteText.hidden || shareQuotePhotos.hidden;
}
mobilePointer.addEventListener('change', updateMobileQuoteOptions);
updateMobileQuoteOptions();

function buildQuoteText() {
  const fields = new FormData(form);
  const addOns = selectedAddOns();
  return [
    `Hi TFC! I'd like a detailing quote. My name is ${fields.get('customer').trim()}.`,
    `Vehicle: ${fields.get('vehicle').trim()} (${fields.get('condition')})`,
    `City or ZIP: ${fields.get('location').trim()}`,
    `Services: ${[selectedPackage(addOns), interior.value, exterior.value, coating.value, ...addOns].filter(Boolean).join(', ')}`,
    fields.get('notes').trim()
  ].filter(Boolean).join('\n');
}

const copyQuoteSms = document.querySelector('#copy-quote-sms');
const quoteCopyText = document.querySelector('#quote-copy-text');

copyQuoteSms.addEventListener('click', async () => {
  if (sendQuote.disabled || copyQuoteSms.disabled) return;
  updateRequiredFields();
  updateSelection();
  if (!form.reportValidity()) return;

  const text = buildQuoteText();
  quoteCopyText.value = text;
  quoteCopyFallback.hidden = true;
  copyQuoteSms.disabled = true;
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'Quote copied. Paste it into the message to TFC and attach any photos there.';
    window.location.href = 'sms:+15038409825';
  } catch {
    status.textContent = 'Automatic copying was blocked. Copy the selected text, then tap Open Messages.';
    quoteCopyFallback.hidden = false;
    quoteCopyText.focus();
    quoteCopyText.select();
  } finally {
    quoteCopyFallback.hidden = false;
    copyQuoteSms.disabled = false;
  }
});

shareQuotePhotos.addEventListener('click', async () => {
  if (sendQuote.disabled) return;
  updateRequiredFields();
  updateSelection();
  if (!form.reportValidity()) return;
  const files = selectedPhotos.map(({ file }) => file);
  if (!files.length || !navigator.canShare({ files })) {
    status.textContent = files.length
      ? 'Use the copy-and-open button and attach your photos in Messages, or send the quote online.'
      : 'Choose vehicle photos first, or use the copy-and-open button.';
    return;
  }

  const text = buildQuoteText();

  // Start both operations during the tap, before awaiting either one.
  const copyNumber = navigator.clipboard?.writeText('503-840-9825').then(
    () => true,
    () => false
  );
  try {
    await navigator.share({ text, files });
    status.textContent = await copyNumber
      ? 'Number copied. Paste it into the To field in Messages.'
      : 'Enter 503-840-9825 in the To field in Messages.';
  } catch (error) {
    if (error.name !== 'AbortError') {
      status.textContent = 'Sharing didn’t open. Use the copy-and-open button and attach photos in Messages.';
    }
  }
});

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
