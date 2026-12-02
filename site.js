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
const messageBox = document.querySelector('#message-box');
const message = document.querySelector('#message');
const status = document.querySelector('#status');
const quoteSms = document.querySelector('#quote-sms');
const quoteEmail = document.querySelector('#quote-email');
const quoteRecipient = quoteEmail.dataset.recipient.trim();
const emailEnabled = /^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/.test(quoteRecipient);
quoteEmail.hidden = !emailEnabled;
messageBox.classList.toggle('has-quote-email', emailEnabled);
const sharePhotos = document.querySelector('#share-photos');
const photoInput = document.querySelector('#quote-photos');
const photoList = document.querySelector('#photo-list');
const photoStatus = document.querySelector('#photo-status');
const { customer, vehicle, condition, location: serviceLocation, interior, exterior, coating, notes } = form.elements;
const selectedPhotos = [];
const textNumber = '+15038409825';
const formattedNumber = '503-840-9825';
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

function clearPreparedMessage() {
  messageBox.hidden = true;
  message.value = '';
  status.textContent = '';
  quoteSms.href = `sms:${textNumber}`;
  quoteEmail.removeAttribute('href');
}

form.addEventListener('input', () => {
  updateSelection();
  updateRequiredFields();
  clearPreparedMessage();
});
document.querySelectorAll('[data-interior], [data-coating]').forEach((link) => {
  link.addEventListener('click', () => {
    if (link.dataset.coating) {
      coating.value = link.dataset.coating;
    } else {
      interior.value = link.dataset.interior;
      exterior.value = link.dataset.exterior;
    }
    updateSelection();
    clearPreparedMessage();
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
      URL.revokeObjectURL(url);
      selectedPhotos.splice(index, 1);
      renderPhotos('Photo removed.');
      clearPreparedMessage();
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
    if (!isSupportedImage || !file.size || file.size > 12_000_000) {
      feedback.add('Choose a JPG, PNG, WebP, or HEIC image up to 12 MB.');
      continue;
    }
    if (selectedPhotos.some(({ file: previous }) =>
      previous.name === file.name && previous.size === file.size && previous.lastModified === file.lastModified
    )) continue;
    if (selectedPhotos.length === maxPhotos) {
      feedback.add('You can add up to four photos.');
      break;
    }
    selectedPhotos.push({ file, url: URL.createObjectURL(file) });
  }
  photoInput.value = '';
  renderPhotos([...feedback].join(' '));
  clearPreparedMessage();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  updateRequiredFields();
  updateSelection();
  if (!form.reportValidity()) return;

  const addOns = selectedAddOns();
  const detailPackage = selectedPackage(addOns);
  const details = notes.value.trim();
  message.value = [
    `Hi TFC! I'm ${customer.value.trim()} and I'd like a detailing quote.`,
    `City or ZIP: ${serviceLocation.value.trim()}`,
    `Vehicle: ${vehicle.value.trim()}`,
    `Vehicle condition: ${condition.value}`,
    ...(detailPackage ? [
      `Package: ${detailPackage}`,
      `Interior: ${interior.value || 'None'}`,
      `Exterior: ${exterior.value || 'None'}`
    ] : []),
    coating.value ? `Ceramic coating: ${coating.value}` : '',
    addOns.length ? `Add-ons: ${addOns.join(', ')}` : '',
    details ? `Details: ${details}` : ''
  ].filter(Boolean).join('\n');

  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  quoteSms.href = `sms:${textNumber}${appleMobile ? '&' : '?'}body=${encodeURIComponent(message.value)}`;
  const files = selectedPhotos.map(({ file }) => file);
  const canSharePhotos = Boolean(files.length && navigator.share && navigator.canShare?.({ files }));
  sharePhotos.hidden = !canSharePhotos;
  if (emailEnabled) {
    const subject = encodeURIComponent('Detailing quote request');
    const body = encodeURIComponent(message.value.replace(/\r?\n/g, '\r\n'));
    const recipient = encodeURIComponent(quoteRecipient).replace('%40', '@');
    quoteEmail.href = `mailto:${recipient}?subject=${subject}&body=${body}`;
  }
  status.textContent = files.length
    ? 'Attach your photos in the app before sending, or use Share quote with photos if available.'
    : 'If your app doesn’t open, copy the request and send it from your preferred app.';
  messageBox.hidden = false;
  message.focus();
});

document.querySelector('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(message.value);
    status.textContent = 'Copied. Paste the request into your preferred app.';
  } catch {
    message.select();
    status.textContent = 'Copy the selected request into your preferred app.';
  }
});

sharePhotos.addEventListener('click', async () => {
  try {
    await navigator.share({ text: message.value, files: selectedPhotos.map(({ file }) => file) });
    status.textContent = `Check that the quote text and photos are included before sending to ${formattedNumber}.`;
  } catch (error) {
    if (error.name !== 'AbortError') {
      status.textContent = 'Photo sharing didn’t open. Open a draft and attach your photos there.';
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
