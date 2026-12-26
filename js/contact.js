/**
 * SILENT MEMORY PHOTOGRAPHY - CONTACT & RESERVATION ENGINE
 * Dynamic category fields, client-side inline validation, Formspree handling,
 * and WhatsApp prefilled link generator.
 */

// Formspree endpoint placeholder constant
const FORMSPREE_ENDPOINT = "GANTI_DENGAN_ENDPOINT_ASLI"; // TODO: daftar di formspree.io, buat form baru, ganti ID di sini

// Packages per category. Names must match the ?package= links in pricelist.html.
// minutes: fixed length, the end time is filled in automatically. max: longest session the client may enter.
const CUSTOM_PACKAGE = 'Belum yakin / custom';
const PACKAGES = {
  'graduation': [
    { name: 'Only 4 U', minutes: 30 },
    { name: 'Happy Hour', minutes: 45 },
    { name: 'True Memory', minutes: 60 },
    { name: 'Lovely Time Video' },
    { name: 'Momento Photo' },
    { name: 'Momento Movie' },
    { name: 'Combo Only 4 U x Lovely Time', minutes: 45 },
    { name: 'Combo Happy Hour x Lovely Time', minutes: 60 },
    { name: 'Combo True Memory x Lovely Time', minutes: 90 }
  ],
  'private-photoshoot': [
    { name: 'Swemory Hour', minutes: 60 },
    { name: 'Swemory More', minutes: 90 },
    { name: 'Swemory Movie' },
    { name: 'Eternal Swemory', max: 300 }
  ],
  'romantic-package': [
    { name: 'Lovering Frame', sub: 'Engagement' },
    { name: 'Lovering Rolls', sub: 'Engagement' },
    { name: 'Lovering Moments', sub: 'Engagement' },
    { name: 'Lovedance Frame', sub: 'Prewedding', max: 300 },
    { name: 'Lovedance Rolls', sub: 'Prewedding' },
    { name: 'Lovedance Combo', sub: 'Prewedding', max: 300 },
    { name: 'Lovekiss Frame', sub: 'Wedding' },
    { name: 'Lovekiss Rolls', sub: 'Wedding' },
    { name: 'Lovekiss Moments', sub: 'Wedding' }
  ],
  'event-documentation': [
    { name: 'Happy Memory' },
    { name: 'Eternal Memory Package' },
    { name: 'Cinematic Moment' },
    { name: 'Bundling Mellow Memory' },
    { name: 'Bundling Never Dying Memory' }
  ],
  'commercial': []
};

document.addEventListener('DOMContentLoaded', () => {
  initContactForm();
});

function initContactForm() {
  const form = document.getElementById('booking-form');
  const categorySelect = document.getElementById('field-category');
  const successCard = document.getElementById('submit-success-card');
  const statusBanner = document.getElementById('submit-status-banner');
  const submitBtn = document.getElementById('btn-submit-form');

  if (!form || !categorySelect) return;

  // Parse URL parameters for pre-filling category and package
  const urlParams = new URLSearchParams(window.location.search);
  const paramCat = urlParams.get('category');
  const paramPkg = urlParams.get('package');

  const subcatSelect = document.getElementById('field-love-subcat');
  const packageSelect = document.getElementById('field-package');
  const startInput = document.getElementById('field-start');
  const endInput = document.getElementById('field-end');

  if (paramCat && PACKAGES[paramCat]) {
    categorySelect.value = paramCat;
    toggleDynamicFields(paramCat);

    const pkg = PACKAGES[paramCat].find(item => item.name === paramPkg);
    if (pkg?.sub) subcatSelect.value = pkg.sub;
    fillPackageOptions();
    if (pkg) packageSelect.value = pkg.name;
    syncEndTime();
  }

  subcatSelect.addEventListener('change', fillPackageOptions);
  packageSelect.addEventListener('change', syncEndTime);
  startInput.addEventListener('input', syncEndTime);
  endInput.addEventListener('input', syncEndTime);

  // Clear a field's error as soon as it is corrected; the end time can change together with the others
  const clearErrors = (e) => {
    const inputs = [startInput, packageSelect].includes(e.target) ? [e.target, endInput] : [e.target];
    inputs.forEach(input => {
      input.classList.remove('error');
      input.closest('.form-group')?.querySelector('.form-error-msg')?.classList.remove('visible');
    });
  };
  form.addEventListener('input', clearErrors);
  form.addEventListener('change', clearErrors);

  // Past dates cannot be picked
  form.querySelectorAll('input[type="date"]').forEach(input => { input.min = todayIso(); });

  // Handle category selection change to toggle dynamic fields
  categorySelect.addEventListener('change', (e) => {
    const selectedCat = e.target.value;
    toggleDynamicFields(selectedCat);
    fillPackageOptions();
  });

  // Handle Form Submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusBanner.classList.remove('error');
    statusBanner.style.display = 'none';

    // Validate client-side
    const isValid = validateForm(form, categorySelect.value);
    if (!isValid) return;

    // Set loading state
    const originalBtnText = submitBtn.innerText;
    submitBtn.innerText = 'Mengirim...';
    submitBtn.disabled = true;

    // Collect form data
    const formData = new FormData(form);
    const formObj = Object.fromEntries(formData.entries());
    formObj.portfolio_consent = form.elements.portfolio_consent.checked ? 'Bersedia' : 'Tidak bersedia';

    // Prepare WhatsApp link with data summary
    const waText = generateWhatsAppSummary(formObj);
    const waLink = `https://wa.me/6288906147574?text=${encodeURIComponent(waText)}`;

    // Open WhatsApp directly in a new tab
    window.open(waLink, '_blank');

    // Show success card on website
    showSuccessState(form, successCard, waLink);
  });
}

/**
 * Today's date in the visitor's time zone, as YYYY-MM-DD
 */
function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Session length in minutes. An end before the start means the session passes midnight.
 */
function sessionMinutes(start, end) {
  return (toMinutes(end) - toMinutes(start) + 1440) % 1440;
}

function selectedPackage() {
  const category = document.getElementById('field-category').value;
  const name = document.getElementById('field-package').value;
  return (PACKAGES[category] || []).find(item => item.name === name);
}

/**
 * Fill the package list for the chosen category (and Romantic sub-category)
 */
function fillPackageOptions() {
  const category = document.getElementById('field-category').value;
  const subcat = document.getElementById('field-love-subcat').value;
  const packageSelect = document.getElementById('field-package');
  const needsSubcat = category === 'romantic-package' && !subcat;
  const names = (PACKAGES[category] || [])
    .filter(item => category !== 'romantic-package' || item.sub === subcat)
    .map(item => item.name);

  packageSelect.innerHTML = '';
  const placeholder = new Option(needsSubcat ? '-- Pilih Sub-Kategori Dulu --' : '-- Pilih Paket --', '', true, true);
  placeholder.disabled = true;
  packageSelect.add(placeholder);
  if (!needsSubcat) {
    [...names, CUSTOM_PACKAGE].forEach(name => packageSelect.add(new Option(name, name)));
    if (names.length === 0) packageSelect.value = CUSTOM_PACKAGE;
  }
  syncEndTime();
}

/**
 * Packages with a fixed length set and lock the end time; for the others the client fills it in
 */
function syncEndTime() {
  const startInput = document.getElementById('field-start');
  const endInput = document.getElementById('field-end');
  const hint = document.getElementById('time-hint');
  const pkg = selectedPackage();

  if (endInput.readOnly && !pkg?.minutes) endInput.value = '';
  endInput.readOnly = Boolean(pkg?.minutes);
  hint.innerText = '';

  if (pkg?.minutes) {
    hint.innerText = `Durasi paket ini ${pkg.minutes} menit, jam selesai terisi otomatis.`;
    if (startInput.value) {
      const end = (toMinutes(startInput.value) + pkg.minutes) % 1440;
      endInput.value = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
    } else {
      endInput.value = '';
    }
  } else if (pkg?.max) {
    hint.innerText = `Durasi paket ini maksimal ${pkg.max / 60} jam.`;
  }
}

/**
 * Toggle dynamic fields depending on main category
 */
function toggleDynamicFields(cat) {
  const groupGradPriv = document.getElementById('group-grad-priv');
  const groupLove = document.getElementById('group-love');
  const groupEventComm = document.getElementById('group-event-comm');

  document.getElementById('group-package').classList.toggle('active', Boolean(cat));

  // Hide all dynamic groups first
  [groupGradPriv, groupLove, groupEventComm].forEach(grp => {
    if (grp) grp.classList.remove('active');
  });

  if (cat === 'graduation' || cat === 'private-photoshoot') {
    groupGradPriv?.classList.add('active');
  } else if (cat === 'love-package' || cat === 'romantic-package') {
    groupLove?.classList.add('active');
  } else if (cat === 'event-documentation' || cat === 'commercial') {
    groupEventComm?.classList.add('active');
  }
}

/**
 * Inline client-side validation without alerts
 */
function validateForm(form, currentCategory) {
  let valid = true;

  // Helper to mark field error
  const checkField = (inputEl, errorEl, isAllowed = () => true) => {
    if (!inputEl) return true;
    const value = inputEl.value.trim();
    if (!value || !isAllowed(value)) {
      inputEl.classList.add('error');
      if (errorEl) errorEl.classList.add('visible');
      return false;
    } else {
      inputEl.classList.remove('error');
      if (errorEl) errorEl.classList.remove('visible');
      return true;
    }
  };

  const notPast = value => value >= todayIso();

  // Base required fields
  const nameOk = checkField(
    document.getElementById('field-name'),
    document.getElementById('error-name')
  );
  const waOk = checkField(
    document.getElementById('field-wa'),
    document.getElementById('error-wa'),
    value => /^\+?[\d\s().-]+$/.test(value) && /^\d{9,15}$/.test(value.replace(/\D/g, ''))
  );
  const catOk = checkField(
    document.getElementById('field-category'),
    document.getElementById('error-category')
  );

  valid = nameOk && waOk && catOk;

  // Dynamic required fields based on category
  if (currentCategory === 'graduation' || currentCategory === 'private-photoshoot') {
    const dateOk = checkField(document.getElementById('field-grad-date'), document.getElementById('error-grad-date'), notPast);
    const locOk = checkField(document.getElementById('field-grad-loc'), document.getElementById('error-grad-loc'));
    valid = valid && dateOk && locOk;
  } else if (currentCategory === 'love-package' || currentCategory === 'romantic-package') {
    const dateOk = checkField(document.getElementById('field-love-date'), document.getElementById('error-love-date'), notPast);
    const locOk = checkField(document.getElementById('field-love-loc'), document.getElementById('error-love-loc'));
    const subOk = checkField(document.getElementById('field-love-subcat'), document.getElementById('error-love-subcat'));
    valid = valid && dateOk && locOk && subOk;
  } else if (currentCategory === 'event-documentation' || currentCategory === 'commercial') {
    const dateOk = checkField(document.getElementById('field-event-date'), document.getElementById('error-event-date'), notPast);
    const locOk = checkField(document.getElementById('field-event-loc'), document.getElementById('error-event-loc'));
    const descOk = checkField(document.getElementById('field-event-desc'), document.getElementById('error-event-desc'));
    valid = valid && dateOk && locOk && descOk;
  }

  // Package and session time
  if (currentCategory) {
    const startInput = document.getElementById('field-start');
    const endInput = document.getElementById('field-end');
    const endError = document.getElementById('error-end');
    const max = selectedPackage()?.max;
    const packageOk = checkField(document.getElementById('field-package'), document.getElementById('error-package'));
    const startOk = checkField(startInput, document.getElementById('error-start'));

    endError.innerText = 'Jam selesai wajib diisi.';
    const endOk = checkField(endInput, endError, value => {
      if (!startInput.value) return true;
      const length = sessionMinutes(startInput.value, value);
      if (length === 0) endError.innerText = 'Jam selesai tidak boleh sama dengan jam mulai.';
      else if (max && length > max) endError.innerText = `Paket ini maksimal ${max / 60} jam.`;
      else return true;
      return false;
    });
    valid = valid && packageOk && startOk && endOk;
  }

  if (!valid) [...form.querySelectorAll('.error')].find(input => input.offsetParent)?.focus();

  return valid;
}

/**
 * Format structured WhatsApp summary text from form inputs
 */
function generateWhatsAppSummary(data) {
  let text = `Halo Silent Memory, saya ingin reservasi/konsultasi:\n\n`;
  text += `• Nama: ${data.name || '-'}\n`;
  text += `• WhatsApp: ${data.wa || '-'}\n`;
  text += `• Kategori: ${(data.category || '').toUpperCase().replace('-', ' ')}\n`;

  if (data.category === 'graduation' || data.category === 'private-photoshoot') {
    text += `• Tanggal: ${data.grad_date || '-'}\n`;
    text += `• Lokasi: ${data.grad_loc || '-'}\n`;
  } else if (data.category === 'love-package' || data.category === 'romantic-package') {
    text += `• Sub-Kategori: ${data.love_subcat || '-'}\n`;
    text += `• Tanggal Acara: ${data.love_date || '-'}\n`;
    text += `• Lokasi Acara: ${data.love_loc || '-'}\n`;
  } else if (data.category === 'event-documentation' || data.category === 'commercial') {
    text += `• Tanggal Acara: ${data.event_date || '-'}\n`;
    text += `• Lokasi Acara: ${data.event_loc || '-'}\n`;
    text += `• Deskripsi Kebutuhan: ${data.event_desc || '-'}\n`;
  }

  text += `• Paket: ${data.package || '-'}\n`;
  text += `• Jam: ${data.start}-${data.end}\n`;

  if (data.notes) {
    text += `• Catatan: ${data.notes}\n`;
  }
  text += `• Persetujuan portofolio: ${data.portfolio_consent || 'Tidak bersedia'}\n`;

  return text;
}

function showSuccessState(form, successCard, waLink) {
  form.style.display = 'none';
  if (successCard) {
    successCard.classList.add('active');
    const waBtn = document.getElementById('btn-success-wa');
    if (waBtn) {
      waBtn.setAttribute('href', waLink);
    }
  }
}

function showErrorState(statusBanner, msg, submitBtn, originalText) {
  if (statusBanner) {
    statusBanner.innerText = msg;
    statusBanner.style.display = 'block';
    statusBanner.classList.add('error');
  }
  if (submitBtn) {
    submitBtn.innerText = originalText;
    submitBtn.disabled = false;
  }
}
