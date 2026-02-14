/* ====================================
   ZOWL HV GENERATOR — APP LOGIC
   ==================================== */

'use strict';

// ====== LIVE PREVIEW SYSTEM ======
const LIVE_PREVIEW_MAP = {
  'vacancy':        'live-cv-vacancy',
  'personal':       'live-cv-personal',
  'profile':        'live-cv-profile',
  'profile-result': 'live-cv-profile-result',
  'experience':     'live-cv-experience',
  'education':      'live-cv-education',
  'skills':         'live-cv-skills',
};

let liveUpdateTimer = null;

/* ── A4 SCALE ENGINE ──────────────────────────────────────────
   Strategy: the cv-doc is always 794×1123px (210×297mm at 96dpi).
   We scale it so the FULL A4 HEIGHT fits in the available panel height.
   This guarantees the preview always shows a complete page — like a
   real document viewer — regardless of screen size or template.
─────────────────────────────────────────────────────────────── */
const A4_W_PX  = 794;              // 210mm at 96dpi
const A4_H_PX  = 1123;             // 297mm at 96dpi

function scalePreview(container) {
  if (!container) return;
  const cvDoc = container.querySelector('.cv-doc');
  if (!cvDoc) return;

  // Apply color/font first
  cvDoc.style.setProperty('--cv-accent', state.design.color);
  cvDoc.style.fontFamily = "'" + state.design.font + "', Arial, sans-serif";

  // Measure the SCALER (parent), not the mini itself — scaler has reliable dimensions
  const scaler = container.closest('.live-preview-scaler') || container.parentElement;
  const panelH = scaler ? (scaler.clientHeight || scaler.offsetHeight) : 0;
  const panelW = scaler ? (scaler.clientWidth  || scaler.offsetWidth)  : 0;

  if (!panelH || !panelW) return;

  // Scale by HEIGHT so the full A4 page fits vertically
  // Then check if it also fits horizontally — use the smaller scale
  const scaleH = panelH / A4_H_PX;
  const scaleW = panelW / A4_W_PX;
  const scale  = Math.min(scaleH, scaleW);

  // Scaled dimensions
  const scaledW = Math.round(A4_W_PX * scale);
  const scaledH = Math.round(A4_H_PX * scale);

  // Size the mini to exactly the scaled A4 dimensions
  container.style.width    = scaledW + 'px';
  container.style.height   = scaledH + 'px';
  container.style.position = 'absolute';
  // Center horizontally inside scaler
  container.style.left     = Math.round((panelW - scaledW) / 2) + 'px';
  container.style.top      = '0px';

  // Apply scale to cv-doc
  cvDoc.style.width          = A4_W_PX + 'px';
  cvDoc.style.minHeight      = A4_H_PX + 'px';
  cvDoc.style.transform      = 'scale(' + scale + ')';
  cvDoc.style.transformOrigin = 'top left';
}

function liveUpdate() {
  clearTimeout(liveUpdateTimer);
  liveUpdateTimer = setTimeout(() => {
    syncStateFromFields();
    const containerId = LIVE_PREVIEW_MAP[state.currentScreen];
    if (!containerId) return;
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = buildCVHTML();
    scalePreview(container);
  }, 180);
}

function syncStateFromFields() {
  // ── Personal fields ──
  const personalMap = {
    fullname: 'p-fullname', city: 'p-city', phone: 'p-phone',
    email: 'p-email', linkedin: 'p-linkedin', portfolio: 'p-portfolio',
    birthdate: 'p-birthdate', address: 'p-address'
  };
  Object.entries(personalMap).forEach(([key, id]) => {
    const el = document.getElementById(id);
    if (el) state.personal[key] = el.value.trim();
  });
  if (state.personal.birthdate) {
    const today = new Date();
    const bd = new Date(state.personal.birthdate);
    let age = today.getFullYear() - bd.getFullYear();
    const m = today.getMonth() - bd.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--;
    state.personal.age = (age > 0 && age < 100) ? age : null;
  }

  // ── Job fields ──
  const jt = document.getElementById('job-title');
  if (jt) state.jobTitle = jt.value.trim();
  const jc = document.getElementById('job-company');
  if (jc) state.jobCompany = jc.value.trim();

  // ── Profile data ──
  const strength = document.getElementById('p-strength');
  if (strength) state.profileData.strength = strength.value.trim();
  const achievements = document.getElementById('p-achievements');
  if (achievements) state.profileData.achievements = achievements.value.trim();
  const expRadio = document.querySelector('.radio-opt.selected');
  if (expRadio) state.profileData.expYears = expRadio.textContent.trim();

  // ── Profile result custom textarea ──
  const profileCustom = document.getElementById('profile-custom');
  if (profileCustom && profileCustom.value.trim()) {
    state.finalProfile = profileCustom.value.trim();
  } else if (!state.finalProfile && (state.profileA || state.profileB)) {
    state.finalProfile = state.selectedProfile === 'A' ? state.profileA : state.profileB;
  }

  // ── Live-read experiences from DOM ──
  const expEntries = document.querySelectorAll('#exp-list .exp-entry');
  if (expEntries.length > 0) {
    const liveExps = [];
    expEntries.forEach(entry => {
      const role = entry.querySelector('.exp-role')?.value?.trim();
      const company = entry.querySelector('.exp-company')?.value?.trim();
      const start = entry.querySelector('.exp-start')?.value;
      const end = entry.querySelector('.exp-end')?.value;
      const isCurrent = entry.querySelector('.exp-current')?.checked;
      const duties = entry.querySelector('.exp-duties')?.value?.trim();
      if (role || company) {
        liveExps.push({ role: role||'', company: company||'', start, end, isCurrent,
          duties: duties ? formatDuties(duties) : '', rawDuties: duties||'' });
      }
    });
    if (liveExps.length > 0) state.experiences = liveExps;
  }

  // ── Live-read education from DOM ──
  const eduEntries = document.querySelectorAll('#edu-list .exp-entry');
  if (eduEntries.length > 0) {
    const liveEdus = [];
    eduEntries.forEach(entry => {
      const level = entry.querySelector('.edu-level')?.value;
      const program = entry.querySelector('.edu-program')?.value?.trim();
      const institution = entry.querySelector('.edu-institution')?.value?.trim();
      const status = entry.querySelector('.edu-status')?.value;
      const startY = entry.querySelector('.edu-start')?.value;
      const endY = entry.querySelector('.edu-end')?.value;
      if (program || institution) {
        liveEdus.push({ level:level||'', program:program||'', institution:institution||'', status:status||'', startY:startY||'', endY:endY||'' });
      }
    });
    if (liveEdus.length > 0) state.education = liveEdus;
  }

  // ── Live-read languages from DOM ──
  const langEntries = document.querySelectorAll('#lang-list .lang-entry');
  if (langEntries.length > 0) {
    const liveLangs = [];
    langEntries.forEach(entry => {
      const name = entry.querySelector('.lang-name')?.value;
      const level = entry.querySelector('.lang-level')?.value;
      if (name) liveLangs.push({ name, level: level||'Nativo' });
    });
    if (liveLangs.length > 0) state.languages = liveLangs;
  }
}

function updateAllLivePreviews() {
  syncStateFromFields();
  Object.values(LIVE_PREVIEW_MAP).forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.innerHTML = buildCVHTML();
      scalePreview(el);
    }
  });
}

// ====== STATE ======
const state = {
  currentScreen: 'splash',
  jobTitle: '',
  jobCompany: '',
  jobDescription: '',
  jobKeywords: [],
  jobLevel: '',
  personal: {},
  profileData: {},
  selectedProfile: 'A',
  finalProfile: '',
  experiences: [],
  education: [],
  selectedSkills: [],
  languages: [],
  design: {
    template: 'classic',
    color: '#6C47FF',
    font: 'Syne'
  }
};

// ====== STEP CONFIG ======
const STEPS = [
  { id: 'vacancy',        label: 'Vacante',       num: 1 },
  { id: 'personal',       label: 'Datos personales', num: 2 },
  { id: 'profile',        label: 'Perfil',         num: 3 },
  { id: 'profile-result', label: 'Perfil generado', num: 3, sub: true },
  { id: 'experience',     label: 'Experiencia',    num: 4 },
  { id: 'education',      label: 'Educacion',      num: 5 },
  { id: 'skills',         label: 'Habilidades',    num: 6 },
  { id: 'design',         label: 'Diseño',         num: 7 },
  { id: 'export',         label: 'Exportar',       num: 8 }
];

const PROGRESS_VISIBLE = [
  { id: 'vacancy',    label: 'Vacante',       num: 1 },
  { id: 'personal',   label: 'Datos personales', num: 2 },
  { id: 'profile',    label: 'Perfil',         num: 3 },
  { id: 'experience', label: 'Experiencia',    num: 4 },
  { id: 'education',  label: 'Educacion',      num: 5 },
  { id: 'skills',     label: 'Habilidades',    num: 6 },
  { id: 'design',     label: 'Diseño',         num: 7 },
  { id: 'export',     label: 'Exportar',       num: 8 }
];

// ====== SCREEN MANAGEMENT ======
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
    s.style.display = 'none';
  });
  const target = document.getElementById('screen-' + id);
  if (target) {
    target.style.display = 'flex';
    target.classList.add('active');
    target.scrollTop = 0;
    state.currentScreen = id;
    renderAllProgressNavs();
    // Refresh live preview for this screen
    const previewId = LIVE_PREVIEW_MAP[id];
    if (previewId) {
      setTimeout(() => {
        const el = document.getElementById(previewId);
        if (el) {
          el.innerHTML = buildCVHTML();
          scalePreview(el);
        }
      }, 80);
    }
  }
}

function renderProgressNav(containerId, activeStep) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const activeBase = activeStep.replace('-result', '');

  container.innerHTML = PROGRESS_VISIBLE.map(step => {
    const stepBase = step.id;
    const isActive = activeBase === stepBase || activeStep === step.id;
    const isDone = PROGRESS_VISIBLE.findIndex(s => s.id === stepBase) < PROGRESS_VISIBLE.findIndex(s => s.id === activeBase);
    let cls = 'progress-item';
    if (isActive) cls += ' active';
    if (isDone) cls += ' done';
    return `<div class="${cls}">
      <div class="prog-num">${isDone ? '✓' : step.num}</div>
      <span>${step.label}</span>
    </div>`;
  }).join('');
}

function renderAllProgressNavs() {
  const active = state.currentScreen;
  ['progress-nav', 'progress-nav2', 'progress-nav3', 'progress-nav4',
   'progress-nav5', 'progress-nav6', 'progress-nav7'].forEach(id => {
    renderProgressNav(id, active);
  });
}

// ====== SPLASH ======
function startApp() {
  showScreen('vacancy');
}

function loadSavedData() {
  try {
    const saved = localStorage.getItem('zowl_hv_data');
    if (!saved) {
      showError('Sin datos guardados', 'No encontramos datos guardados en este navegador. Crea tu primera hoja de vida desde cero.');
      return;
    }
    const data = JSON.parse(saved);
    Object.assign(state, data);
    // Clear job-specific data so user re-enters job
    state.jobTitle = '';
    state.jobCompany = '';
    state.jobDescription = '';
    state.jobKeywords = [];
    showScreen('vacancy');
    fillPersonalFields();
    showToast('Datos cargados. Ingresa la nueva oferta laboral.');
  } catch (e) {
    showError('Error', 'No se pudo cargar la información guardada.');
  }
}

// ====== STEP 1: VACANCY ======
function analyzeVacancy() {
  const title = document.getElementById('job-title').value.trim();
  const company = document.getElementById('job-company').value.trim();
  const desc = document.getElementById('job-description').value.trim();

  if (!title) { showError('Campo requerido', 'Por favor escribe el título del cargo al que quieres aplicar.'); return; }
  if (!desc || desc.length < 60) { showError('Oferta muy corta', 'Pega el texto completo de la vacante para que podamos personalizar bien tu hoja de vida. Entre más info, mejor resultado.'); return; }

  state.jobTitle = title;
  state.jobCompany = company;
  state.jobDescription = desc;

  showScreen('analyzing');
  runAnalysis();
}

function runAnalysis() {
  const keywords = extractKeywords(state.jobDescription);
  state.jobKeywords = keywords;
  state.jobLevel = detectJobLevel(state.jobDescription);

  const steps = [
    { id: 'as1', delay: 600 },
    { id: 'as2', delay: 1500 },
    { id: 'as3', delay: 2600 }
  ];

  steps.forEach((step, i) => {
    setTimeout(() => {
      document.querySelectorAll('.a-step').forEach(el => el.classList.remove('active'));
      const el = document.getElementById(step.id);
      if (el) {
        el.classList.add('active');
        if (i > 0) {
          const prev = document.getElementById(steps[i-1].id);
          if (prev) { prev.classList.remove('active'); prev.classList.add('done'); }
        }
      }
    }, step.delay);
  });

  setTimeout(() => {
    document.getElementById('as3').classList.remove('active');
    document.getElementById('as3').classList.add('done');
    showScreen('personal');
    setVacancyBadges();
  }, 4000);
}

function extractKeywords(text) {
  const lowerText = text.toLowerCase();
  const commonKeywords = [
    'excel', 'word', 'powerpoint', 'sql', 'python', 'javascript', 'react', 'node', 'java', 'php',
    'html', 'css', 'figma', 'photoshop', 'illustrator', 'autocad', 'sap', 'salesforce', 'hubspot',
    'marketing', 'ventas', 'sales', 'contabilidad', 'finanzas', 'recursos humanos', 'logistica',
    'diseño', 'desarrollo', 'programación', 'análisis', 'gestión', 'administración', 'servicio al cliente',
    'liderazgo', 'trabajo en equipo', 'comunicación', 'inglés', 'bilingüe', 'atención al cliente',
    'redes sociales', 'community', 'seo', 'sem', 'google ads', 'facebook ads', 'email marketing',
    'wordpress', 'shopify', 'woocommerce', 'aws', 'azure', 'git', 'agile', 'scrum', 'kanban',
    'investigación', 'análisis de datos', 'power bi', 'tableau', 'estadística',
    'ingeniería', 'manufactura', 'calidad', 'producción', 'operaciones', 'supply chain',
    'legal', 'derecho', 'jurídico', 'normatividad', 'compliance',
    'salud', 'enfermería', 'medicina', 'farmacia', 'biología', 'química',
    'educación', 'pedagogía', 'docencia', 'capacitación',
    'seguridad', 'protección', 'vigilancia', 'hse', 'sst'
  ];
  return commonKeywords.filter(kw => lowerText.includes(kw)).slice(0, 12);
}

function detectJobLevel(text) {
  const lower = text.toLowerCase();
  if (lower.includes('senior') || lower.includes('lider') || lower.includes('coordinador') || lower.includes('jefe')) return 'senior';
  if (lower.includes('junior') || lower.includes('aprendiz') || lower.includes('practicante') || lower.includes('auxiliar')) return 'junior';
  return 'mid';
}

function setVacancyBadges() {
  const badge = state.jobTitle + (state.jobCompany ? ' — ' + state.jobCompany : '');
  document.querySelectorAll('[id^="vacancy-badge-"]').forEach(el => {
    el.textContent = badge;
  });
}

// ====== STEP 2: PERSONAL ======
function fillPersonalFields() {
  const p = state.personal;
  if (!p) return;
  const fields = { 'p-fullname': p.fullname, 'p-birthdate': p.birthdate, 'p-city': p.city,
    'p-phone': p.phone, 'p-email': p.email, 'p-address': p.address,
    'p-linkedin': p.linkedin, 'p-portfolio': p.portfolio };
  Object.entries(fields).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el && val) el.value = val;
  });
}

function savePersonalAndContinue() {
  const fullname = document.getElementById('p-fullname').value.trim();
  const phone = document.getElementById('p-phone').value.trim();
  const email = document.getElementById('p-email').value.trim();
  const city = document.getElementById('p-city').value.trim();
  const birthdate = document.getElementById('p-birthdate').value;

  if (!fullname) { showError('Nombre requerido', 'Por favor ingresa tus nombres completos como aparecen en tu documento de identidad.'); return; }
  if (!phone) { showError('Teléfono requerido', 'El teléfono de contacto es indispensable para que la empresa pueda llamarte.'); return; }
  if (!email) { showError('Correo requerido', 'El correo es el principal canal de comunicación de las empresas con candidatos.'); return; }
  if (!city) { showError('Ciudad requerida', 'Indica tu ciudad de residencia actual.'); return; }

  // Email professionality check
  const emailWarn = document.getElementById('email-warn');
  const unprofessional = /sexi|cutie|nena|lindo|papi|mami|bb|amor|gordi|bello|bella|hot|sexy/i;
  if (unprofessional.test(email)) {
    emailWarn.style.display = 'flex';
  } else {
    emailWarn.style.display = 'none';
  }

  let age = null;
  if (birthdate) {
    const today = new Date();
    const bd = new Date(birthdate);
    age = today.getFullYear() - bd.getFullYear();
    const m = today.getMonth() - bd.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < bd.getDate())) age--;
  }

  state.personal = {
    fullname, phone, email, city, birthdate, age,
    address: document.getElementById('p-address').value.trim(),
    linkedin: document.getElementById('p-linkedin').value.trim(),
    portfolio: document.getElementById('p-portfolio').value.trim()
  };

  saveToStorage();
  setVacancyBadges();
  showScreen('profile');
}

// ====== STEP 3: PROFILE ======
function generateProfile() {
  const expEl = document.querySelector('.radio-opt.selected');
  if (!expEl) { showError('Selecciona tu experiencia', 'Indica cuántos años de experiencia tienes en el área.'); return; }
  const strength = document.getElementById('p-strength').value.trim();
  const achievements = document.getElementById('p-achievements').value.trim();
  const motivation = document.getElementById('p-motivation').value.trim();
  const extra = document.getElementById('p-extra').value.trim();

  if (!strength) { showError('Fortaleza requerida', 'Cuéntanos tu mayor fortaleza o valor diferencial. Esto es la base de tu perfil profesional.'); return; }

  state.profileData = {
    expYears: expEl.textContent.trim(),
    strength,
    achievements,
    motivation,
    extra
  };

  showLoading();

  setTimeout(() => {
    const profiles = generateProfiles(state.personal, state.profileData, state.jobTitle, state.jobDescription, state.jobKeywords);
    state.profileA = profiles.A;
    state.profileB = profiles.B;

    document.getElementById('profile-text-A').textContent = profiles.A;
    document.getElementById('profile-text-B').textContent = profiles.B;

    hideLoading();
    showScreen('profile-result');
    selectProfile('A');
  }, 1500);
}

function generateProfiles(personal, pd, jobTitle, jobDesc, keywords) {
  const exp       = (pd.expYears || 'sin experiencia formal').toLowerCase();
  const strength  = (pd.strength  || '').trim();
  const achievement = (pd.achievements || '').trim();
  const motivation  = (pd.motivation   || '').trim();
  const company   = state.jobCompany || 'esta organización';
  const title     = (jobTitle || '').toLowerCase();
  const kws = (keywords || []).filter(k => k.length > 3).slice(0, 4);

  const sinExp = exp.includes('sin exp') || exp.includes('0 año') || exp.includes('ninguna');

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function endDot(s) { const t = s.trimEnd().replace(/[,;]$/, ''); return t + (t.slice(-1) === '.' ? '' : '.'); }
  function limitWords(text, max) {
    const w = text.trim().split(/\s+/);
    return w.length <= max ? text.trim() : w.slice(0, max).join(' ') + '.';
  }

  const achClean = achievement ? endDot(cap(achievement.split(/[.!\n]/)[0].trim())) : '';
  const motClean = motivation  ? endDot(cap(motivation.split(/[.!\n]/)[0].trim()))  : '';
  const kwLine   = kws.length > 0 ? `Posee conocimientos en ${kws.join(', ')}.` : '';

  // PERFIL A — Ejecutivo, directo, orientado a resultados
  let A = '';
  if (sinExp) {
    A += `Profesional en formación con orientación hacia el área de ${title}, con motivación para desarrollarse en entornos dinámicos y aportar desde el primer día.`;
  } else {
    A += `Profesional con ${exp} de experiencia en ${title}.`;
  }
  if (strength) A += ` Destaca por ${endDot(strength.charAt(0).toLowerCase() + strength.slice(1))}`;
  if (achClean) A += ` ${achClean}`;
  if (kwLine)   A += ` ${kwLine}`;
  A += ` Orientado/a a resultados con capacidad para generar impacto positivo en ${company}.`;
  A = limitWords(A, 130);

  // PERFIL B — Humano, narrativo, conecta con la empresa
  let B = '';
  if (sinExp) {
    B += `Apasionado/a por el área de ${title}, con sólida formación y disposición para aprender en cada proyecto.`;
  } else {
    B += `Con ${exp} de trayectoria profesional en ${title}, he desarrollado una carrera enfocada en ${strength ? endDot(strength.toLowerCase()) : 'la excelencia y el trabajo en equipo.'}`;
  }
  if (achClean && achClean.toLowerCase().trim() !== endDot(strength.toLowerCase()).trim()) {
    B += ` ${achClean}`;
  }
  if (motClean) B += ` ${motClean}`;
  if (kwLine)   B += ` ${kwLine}`;
  B += ` Comprometido/a con cada proyecto que emprendo y listo/a para contribuir al éxito de ${company}.`;
  B = limitWords(B, 130);

  return { A, B };
}
function selectProfile(option) {
  state.selectedProfile = option;
  document.getElementById('profile-opt-A').classList.toggle('selected', option === 'A');
  document.getElementById('profile-opt-B').classList.toggle('selected', option === 'B');
  // Update state and live preview
  const base = option === 'A' ? state.profileA : state.profileB;
  const custom = document.getElementById('profile-custom');
  if (custom && !custom.value.trim()) state.finalProfile = base;
  liveUpdate();
}

function saveProfileAndContinue() {
  const custom = document.getElementById('profile-custom').value.trim();
  const base = state.selectedProfile === 'A' ? state.profileA : state.profileB;
  state.finalProfile = custom || base;
  saveToStorage();
  showScreen('experience');
  renderExpAdvice();
  // Restore exp entries if coming back
  if (state.experiences.length > 0) restoreExperiences();
  else addExperience();
}

// ====== STEP 4: EXPERIENCE ======
function renderExpAdvice() {
  const desc = state.jobDescription.toLowerCase();
  const title = state.jobTitle.toLowerCase();
  let advice = `<strong>Consejo para este cargo:</strong> `;

  if (desc.includes('1 año') || desc.includes('1 year') || state.jobLevel === 'junior') {
    advice += `Para este rol, incluye todas tus experiencias relevantes, incluso prácticas, trabajos freelance o proyectos universitarios. Resalta el aprendizaje y los resultados obtenidos aunque sean en etapas tempranas.`;
  } else if (state.jobLevel === 'senior') {
    advice += `Este cargo busca experiencia sólida. Incluye solo los 3-4 empleos más relevantes y recientes. Elimina trabajos de hace más de 10 años o que no aporten a este perfil. Enfócate en logros medibles.`;
  } else {
    advice += `Incluye tus experiencias más relevantes para el cargo de ${state.jobTitle}. Si tienes más de 4 trabajos, prioriza los más recientes y relacionados con esta área. Sé específico en las funciones y logros.`;
  }

  const adviceEl = document.getElementById('exp-advice-text');
  if (adviceEl) adviceEl.innerHTML = advice;
  
  // Set vacancy badge
  const badge = state.jobTitle + (state.jobCompany ? ' — ' + state.jobCompany : '');
  const b = document.getElementById('vacancy-badge-exp');
  if (b) b.textContent = badge;
}

let expCount = 0;

function addExperience() {
  expCount++;
  const id = 'exp-' + expCount;
  const container = document.getElementById('exp-list');
  const div = document.createElement('div');
  div.className = 'exp-entry';
  div.id = id;
  div.innerHTML = `
    <div class="exp-entry-header">
      <div class="exp-entry-title">Experiencia laboral #${expCount}</div>
      <button class="btn-remove" onclick="removeExp('${id}')">Eliminar</button>
    </div>
    <div class="exp-grid">
      <div class="mini-field">
        <label>Cargo / Posicion *</label>
        <input type="text" class="field-input exp-role"
          placeholder="Ej: Asesor Comercial, Diseñador Grafico..."
          oninput="liveUpdate()"
          onblur="renderDutySuggestions('${id}', this.value)">
      </div>
      <div class="mini-field">
        <label>Empresa *</label>
        <input type="text" class="field-input exp-company" placeholder="Nombre de la empresa" oninput="liveUpdate()">
      </div>
      <div class="mini-field">
        <label>Fecha de inicio</label>
        <input type="month" class="field-input exp-start" onchange="checkDateConflicts('${id}');liveUpdate()">
      </div>
      <div class="mini-field">
        <label>Fecha de fin</label>
        <input type="month" class="field-input exp-end" onchange="checkDateConflicts('${id}');liveUpdate()">
      </div>
    </div>
    <div class="still-working-row">
      <input type="checkbox" class="toggle-check exp-current" id="cur-${id}" onchange="toggleCurrentJob('${id}')">
      <label for="cur-${id}">Actualmente trabajo aqui</label>
    </div>
    <div class="date-error" id="date-err-${id}" style="display:none">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <span id="date-err-msg-${id}"></span>
    </div>
    <div id="duty-suggest-${id}" class="duty-suggest-box" style="display:none"></div>
    <div class="mini-field" style="margin-top:10px">
      <label>¿Qué hacías en este cargo?
        <button class="help-btn" onclick="showHelp('functions')">? Ayuda</button>
      </label>
      <textarea class="field-textarea exp-duties" rows="4"
        placeholder="Escribe tus funciones o elige de las sugerencias de arriba. Ej: atención clientes, manejo inventarios, elaboración informes ventas..."
        oninput="liveUpdate()"></textarea>
      <div class="field-hint">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        ZOWL convierte tus palabras clave en texto profesional para la hoja de vida
      </div>
    </div>
  `;
  container.appendChild(div);
}

function removeExp(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function toggleCurrentJob(id) {
  const checkbox = document.querySelector(`#${id} .exp-current`);
  const endInput = document.querySelector(`#${id} .exp-end`);
  if (checkbox.checked) {
    endInput.value = '';
    endInput.disabled = true;
    endInput.placeholder = 'Actual';
  } else {
    endInput.disabled = false;
    endInput.placeholder = '';
  }
  checkDateConflicts(id);
}

function checkDateConflicts(id) {
  const startEl = document.querySelector(`#${id} .exp-start`);
  const endEl = document.querySelector(`#${id} .exp-end`);
  const currentEl = document.querySelector(`#${id} .exp-current`);
  const errEl = document.getElementById(`date-err-${id}`);
  const errMsg = document.getElementById(`date-err-msg-${id}`);
  if (!errEl) return;

  const start = startEl.value;
  const end = endEl.value;
  const isCurrent = currentEl.checked;

  if (!start) { errEl.style.display = 'none'; return; }
  if (!end && !isCurrent) { errEl.style.display = 'none'; return; }

  const startDate = new Date(start + '-01');
  const today = new Date();

  if (startDate > today) {
    errEl.style.display = 'flex';
    errMsg.textContent = 'La fecha de inicio no puede ser en el futuro.';
    return;
  }

  if (end) {
    const endDate = new Date(end + '-01');
    if (endDate < startDate) {
      errEl.style.display = 'flex';
      errMsg.textContent = 'La fecha de fin no puede ser anterior a la fecha de inicio.';
      return;
    }
    if (endDate > today) {
      errEl.style.display = 'flex';
      errMsg.textContent = 'La fecha de fin no puede ser en el futuro. Si aun trabajas aqui, activa "Actualmente trabajo aqui".';
      return;
    }
  }

  errEl.style.display = 'none';
}

function checkAllDateConflicts() {
  let hasError = false;
  document.querySelectorAll('.exp-entry').forEach(entry => {
    // Only validate entries that have at least a role or company filled
    const role = entry.querySelector('.exp-role')?.value?.trim();
    const company = entry.querySelector('.exp-company')?.value?.trim();
    if (!role && !company) return; // skip empty entries

    const err = entry.querySelector('[id^="date-err-"]');
    if (err && err.style.display !== 'none') hasError = true;
  });
  return hasError;
}

function saveExperienceAndContinue() {
  // Collect from DOM entries if they exist
  const domEntries = document.querySelectorAll('#exp-list .exp-entry');
  let domHasData = false;

  if (domEntries.length > 0) {
    const collected = [];
    domEntries.forEach(entry => {
      const role    = entry.querySelector('.exp-role')?.value?.trim();
      const company = entry.querySelector('.exp-company')?.value?.trim();
      const start   = entry.querySelector('.exp-start')?.value;
      const end     = entry.querySelector('.exp-end')?.value;
      const isCurrent = entry.querySelector('.exp-current')?.checked;
      const duties  = entry.querySelector('.exp-duties')?.value?.trim();
      if (role && company) {
        domHasData = true;
        collected.push({ role, company, start, end, isCurrent,
          duties: formatDuties(duties, role), rawDuties: duties || '' });
      }
    });
    if (domHasData) state.experiences = collected;
  }

  // If DOM is empty but state already has saved experiences (e.g. "aplicar en otra oferta"), allow pass-through
  const hasSavedExps = state.experiences && state.experiences.length > 0;

  if (!domHasData && !hasSavedExps) {
    showError('Agrega tu experiencia', 'Por favor completa al menos un cargo y empresa. Si no tienes experiencia formal, puedes agregar prácticas, trabajos freelance o proyectos personales.');
    return;
  }

  if (checkAllDateConflicts()) {
    showError('Error en fechas', 'Por favor corrige los errores en las fechas antes de continuar.');
    return;
  }

  saveToStorage();
  showScreen('education');
  renderEduAdvice();
  if (state.education.length > 0) restoreEducation();
  else addEducation();
}

// ── DUTY SUGGESTIONS ENGINE ─────────────────────────────────────
const ROLE_DB = [
  { tags: ['regente','regente de farmacia','regente farmacia','regente farmaceutico','regente en farmacia'],
    duties: ['dispensación y control de medicamentos según prescripción médica','vigilancia del cumplimiento de BPM (Buenas Prácticas de Manufactura)','asesoría farmacológica a pacientes sobre uso correcto de medicamentos','control de inventario, vencimientos y cadena de frío de medicamentos','gestión de farmacovigilancia y reporte de eventos adversos al INVIMA'] },
  { tags: ['auxiliar de farmacia','auxiliar farmacia','aux farmacia'],
    duties: ['dispensación de medicamentos bajo supervisión del regente o químico','recepción y organización de medicamentos en bodega y góndola','verificación de fechas de vencimiento y control de inventario','atención al cliente y orientación básica sobre productos OTC','manejo de caja y facturación de fórmulas médicas'] },
  { tags: ['enfermero','enfermera','auxiliar de enfermeria','aux enfermeria','auxiliar enfermeria','tecnico en enfermeria','tecnico enfermeria'],
    duties: ['atención y cuidado integral de pacientes en área asignada','administración de medicamentos y tratamientos según indicación médica','toma y registro de signos vitales en historia clínica','curación de heridas, aplicación de sueros y procedimientos de enfermería','coordinación con el equipo médico para seguimiento al plan de cuidado'] },
  { tags: ['medico','médico','medico general','médico general'],
    duties: ['consulta médica, diagnóstico y formulación a pacientes','registro de historia clínica y seguimiento a evolución del paciente','remisión a especialistas según criterio clínico','participación en actividades de medicina preventiva y salud pública','reporte de eventos de interés en salud pública según normatividad'] },
  { tags: ['fisioterapeuta','fisioterapia','terapeuta fisico','terapia fisica'],
    duties: ['evaluación y diagnóstico funcional de pacientes','diseño y ejecución de planes de rehabilitación física','aplicación de técnicas de electroterapia, ultrasonido y termoterapia','orientación al paciente y su familia en ejercicios terapéuticos domiciliarios','registro de evolución clínica en historia de rehabilitación'] },
  { tags: ['optometrista','optico','optometria'],
    duties: ['realización de exámenes visuales completos (agudeza, campo visual, refracción)','formulación de lentes correctivos y adaptación de lentes de contacto','detección temprana de patologías oculares y remisión a oftalmología','asesoría al paciente sobre higiene visual y cuidado ocular','manejo de equipos de diagnóstico visual (autorefractómetro, lensómetro)'] },
  { tags: ['odontologo','odontóloga','dentista','odontologia'],
    duties: ['diagnóstico y tratamiento de patologías bucodentales','realización de procedimientos restaurativos, extracciones y endodoncias','toma e interpretación de radiografías periapicales y panorámicas','educación al paciente en higiene oral y prevención','manejo y diligenciamiento de historia clínica odontológica'] },
  { tags: ['bacteriologo','bacterióloga','laboratorista','laboratorio clinico'],
    duties: ['análisis de muestras biológicas (sangre, orina, cultivos)','operación y calibración de equipos de laboratorio','reporte oportuno de resultados al médico tratante','garantía de calidad en procesos analíticos del laboratorio','gestión de reactivos, insumos y control de bioseguridad'] },
  { tags: ['vendedor','vendedora','asesor comercial','asesora comercial','ejecutivo comercial','ejecutivo de ventas','agente de ventas'],
    duties: ['asesoría y atención personalizada a clientes en punto de venta o campo','cumplimiento de metas y presupuesto mensual de ventas','seguimiento postventa y fidelización de la cartera de clientes','manejo de caja, facturación y recaudo de cartera','reporte diario de gestión comercial al supervisor'] },
  { tags: ['asesor de credito','asesor credito','analista de credito','oficial de credito','asesor financiero'],
    duties: ['análisis y estudio de solicitudes de crédito según políticas de la entidad','verificación de documentos, referencias y centrales de riesgo (DataCrédito)','asesoría al cliente sobre productos financieros disponibles','seguimiento a cartera en mora y gestión de cobro preventivo','cumplimiento de indicadores de colocación y calidad de cartera'] },
  { tags: ['mercaderista','mercaderismo','impulsadora','impulso'],
    duties: ['exhibición, surtido y rotación de productos en puntos de venta','verificación de precios, material POP y fechas de vencimiento','toma y transmisión de pedidos a través de herramienta digital','seguimiento a sell-out y participación de categoría en el punto','reporte fotográfico de exhibiciones y novedades al supervisor de zona'] },
  { tags: ['secretaria','secretario','secretaria ejecutiva','asistente de gerencia','asistente ejecutivo'],
    duties: ['gestión de agenda, citas y reuniones del directivo a cargo','redacción y distribución de comunicados, actas e informes','atención de llamadas, correos y correspondencia interna y externa','coordinación de viajes, tiquetes y logística para el equipo directivo','manejo de archivo físico y digital de documentos confidenciales'] },
  { tags: ['recepcionista','recepcion','front desk','atención al cliente','atencion al cliente'],
    duties: ['recepción y orientación de visitantes, clientes y proveedores','atención de líneas telefónicas y transferencia de llamadas','manejo de correspondencia y mensajería','control de acceso y registro de visitantes en bitácora','apoyo en tareas administrativas básicas del área'] },
  { tags: ['administrador','administradora','gerente administrativo','jefe administrativo'],
    duties: ['planificación y supervisión de procesos administrativos y operativos','control de presupuesto, costos e indicadores de gestión','coordinación entre áreas y seguimiento a proyectos transversales','gestión de proveedores, contratos y relaciones institucionales','elaboración de informes de gestión para la alta dirección'] },
  { tags: ['auxiliar administrativo','aux administrativo','asistente administrativo','asistente de oficina'],
    duties: ['apoyo en procesos administrativos y operativos del área','organización, archivo y control de documentos y correspondencia','atención a clientes internos y externos de manera presencial y telefónica','manejo de herramientas ofimáticas (Excel, Word, correo corporativo)','elaboración de informes, cuadros y reportes de gestión'] },
  { tags: ['coordinador','coordinadora','lider de area','líder de área','jefe de area'],
    duties: ['planificación, asignación y seguimiento de actividades del equipo','seguimiento a indicadores y metas del área asignada','comunicación entre áreas y reporte a la gerencia','identificación de mejoras en procesos y propuesta de soluciones','elaboración de cronogramas, planes de acción e informes de gestión'] },
  { tags: ['supervisor','supervisora','lider de turno','líder de turno','jefe de turno'],
    duties: ['supervisión directa del equipo de trabajo durante el turno','asignación de tareas y seguimiento al cumplimiento de metas','resolución de novedades operativas y conflictos del equipo','reporte de indicadores de producción, calidad o servicio a jefatura','evaluación de desempeño y retroalimentación al personal a cargo'] },
  { tags: ['contador','contadora','contador publico','contabilidad'],
    duties: ['registro y conciliación de transacciones contables en el sistema','elaboración de estados financieros (balance, P&G, flujo de caja)','liquidación y presentación de impuestos (IVA, retención, ICA, renta)','manejo de nómina, prestaciones sociales y seguridad social','atención a auditorías internas y externas con soporte documental'] },
  { tags: ['auxiliar contable','aux contable','asistente contable'],
    duties: ['causación de facturas de compra y venta en el sistema contable','conciliación de cuentas bancarias y cuentas por pagar/cobrar','archivo y organización de soportes contables y tributarios','apoyo en liquidación de nómina y planillas de seguridad social','reporte de inconsistencias contables al contador responsable'] },
  { tags: ['cajero','cajera','operador de caja'],
    duties: ['cobro a clientes mediante efectivo, tarjetas y medios digitales','facturación de ventas y expedición de soportes de pago','cuadre de caja al inicio y cierre del turno','reporte de faltantes, sobrantes e inconsistencias al supervisor','atención cordial al cliente en el punto de pago'] },
  { tags: ['recursos humanos','talento humano','gestion humana','gestión humana'],
    duties: ['reclutamiento, selección y contratación de personal según perfiles','proceso de inducción, entrenamiento y onboarding de nuevos empleados','liquidación de nómina, prestaciones y novedades de personal','gestión de bienestar, clima laboral y programas de beneficios','administración de bases de datos de empleados y archivo de hojas de vida'] },
  { tags: ['logistica','logístico','coordinador de logistica','jefe de logistica'],
    duties: ['planificación y coordinación de despachos, entregas y recepción de mercancía','control de inventarios y conciliación de existencias en bodega o sistema','gestión de proveedores de transporte y cumplimiento de tiempos de entrega','trazabilidad de pedidos y seguimiento a indicadores de entrega perfecta','optimización de rutas, costos de distribución y procesos de almacenamiento'] },
  { tags: ['bodeguero','auxiliar de bodega','aux bodega','almacenista'],
    duties: ['recepción, verificación y ubicación de mercancía en bodega','alistamiento y despacho de pedidos según órdenes de salida','control de inventario y realización de conteos cíclicos','manejo de montacargas, transpaleta o estibador según requerimiento','registro de entradas y salidas en sistema de inventarios'] },
  { tags: ['conductor','conductora','chofer','transportador','domiciliario','mensajero'],
    duties: ['transporte seguro de pasajeros o mercancía en las rutas asignadas','cumplimiento del plan de ruta y tiempos de entrega establecidos','revisión preoperacional diaria del vehículo (aceite, llantas, frenos)','manejo de documentos de tránsito, carga y entregas al destinatario','reporte de novedades, incidentes y kilometraje al coordinador'] },
  { tags: ['desarrollador','developer','programador','programadora','ingeniero de software','diseñador web','diseño web'],
    duties: ['desarrollo y mantenimiento de funcionalidades en frontend y/o backend','identificación y corrección de bugs en ambientes de desarrollo y producción','participación en ceremonias ágiles (sprint planning, daily, retrospectiva)','integración de APIs externas y servicios de terceros','documentación técnica de módulos, endpoints y base de datos'] },
  { tags: ['soporte tecnico','soporte ti','mesa de ayuda','helpdesk','tecnico de sistemas'],
    duties: ['atención y solución de incidentes técnicos reportados por usuarios','instalación, configuración y actualización de equipos y software','gestión de usuarios, contraseñas y permisos en directorio activo','mantenimiento preventivo y correctivo de infraestructura tecnológica','documentación de incidencias y soluciones en sistema de tickets'] },
  { tags: ['diseñador grafico','diseño grafico','diseñadora grafica','designer'],
    duties: ['diseño de piezas gráficas para redes sociales, impresos y digital','desarrollo y aplicación de identidad visual de marca','edición y retoque fotográfico para campañas y materiales','coordinación con el equipo de marketing para materiales de comunicación','manejo de Adobe Suite (Illustrator, Photoshop, InDesign) y Figma'] },
  { tags: ['community manager','community','gestor de redes','social media'],
    duties: ['creación y publicación de contenido para redes sociales según estrategia','gestión activa de comentarios, mensajes y comunidades digitales','análisis de métricas de engagement, alcance y crecimiento de audiencia','elaboración del calendario editorial mensual con el equipo de marketing','apoyo en pauta digital y seguimiento a resultados de campañas'] },
  { tags: ['docente','profesor','profesora','maestro','maestra','instructor'],
    duties: ['planificación y ejecución de clases según malla curricular','elaboración de material didáctico, guías y evaluaciones','seguimiento al desempeño académico y convivencial de los estudiantes','comunicación permanente con padres de familia o tutores','participación en reuniones pedagógicas y procesos de formación docente'] },
  { tags: ['chef','cocinero','cocinera','jefe de cocina'],
    duties: ['preparación y presentación de platos según estándares del restaurante','supervisión de normas de higiene y manipulación de alimentos (HACCP)','control de inventario de insumos y reducción de mermas en cocina','coordinación del equipo de cocina durante los servicios','diseño y actualización de menús según temporada y costos'] },
  { tags: ['mesero','mesera','camarero','camarera','servidor de alimentos'],
    duties: ['atención y asesoría al cliente sobre el menú y recomendaciones del día','toma de pedidos y entrega oportuna de alimentos y bebidas','mise en place y preparación del salón antes del servicio','manejo de comanda, POS y cobro al cliente','cumplimiento de protocolos de higiene y presentación personal'] },
  { tags: ['operario','operaria','operario de produccion','operador de maquinaria'],
    duties: ['operación de maquinaria o línea de producción asignada','control de calidad visual y dimensional de piezas o productos','reporte de fallas, paros y anomalías en el proceso productivo','cumplimiento de metas de producción y OEE del turno','orden y aseo del puesto de trabajo bajo filosofía 5S'] },
  { tags: ['tecnico de mantenimiento','técnico mantenimiento','electricista','mecanico'],
    duties: ['ejecución de mantenimiento preventivo y correctivo de equipos e instalaciones','diagnóstico de fallas eléctricas, mecánicas o electrónicas','registro de intervenciones en hoja de vida de equipos y órdenes de trabajo','seguimiento al plan de mantenimiento y cumplimiento de tiempos de respuesta','coordinación con producción para minimizar tiempos de parada'] },
  { tags: ['inspector de calidad','analista de calidad','control de calidad'],
    duties: ['inspección y verificación de productos terminados según especificaciones técnicas','aplicación de planes de muestreo y métodos estadísticos de control','documentación de no conformidades y seguimiento a acciones correctivas','calibración y manejo de instrumentos de medición (pie de rey, micrómetro)','participación en auditorías internas de sistemas de gestión (ISO 9001)'] },
  { tags: ['vigilante','guarda de seguridad','guarda','celador','seguridad privada'],
    duties: ['control de acceso de personas y vehículos a las instalaciones','rondas de vigilancia periódicas por puntos críticos del perímetro','registro y reporte de novedades en bitácora de turno','atención y orientación a visitantes según protocolos del cliente','monitoreo de cámaras de seguridad y alarmas del sistema CCTV'] },
  { tags: ['esteticista','estilista','peluquero','peluquera','cosmetologa','cosmetólogo'],
    duties: ['realización de tratamientos estéticos faciales y corporales','asesoría al cliente sobre tratamientos recomendados según su tipo de piel','aplicación de técnicas de coloración, corte y tratamientos capilares','manejo higiénico de insumos, equipos y área de trabajo','seguimiento a clientes y agendamiento de próximas citas'] },
  { tags: ['abogado','abogada','juridico','asesor juridico'],
    duties: ['asesoría jurídica a clientes en las áreas civil, laboral o comercial','redacción de demandas, recursos, contratos y conceptos legales','representación y defensa de los intereses del cliente en procesos judiciales','seguimiento a expedientes judiciales y administrativos','actualización permanente en legislación, jurisprudencia y decretos vigentes'] },
  { tags: ['marketing','mercadeo','jefe de marketing','director de marketing'],
    duties: ['diseño y ejecución del plan de marketing y comunicación de la marca','gestión de campañas digitales y tradicionales (Google Ads, Meta, TV, OOH)','análisis de resultados de campañas, ROI y métricas de brand awareness','coordinación con agencias de publicidad, medios y proveedores creativos','investigación de mercado y análisis de competencia para toma de decisiones'] },
  { tags: ['__default__'],
    duties: ['cumplimiento de las funciones asignadas por el jefe inmediato','reporte periódico de avances, resultados y novedades del área','atención oportuna a clientes internos y externos del proceso','elaboración de informes y registros propios del cargo','cumplimiento de las normas internas y el reglamento de trabajo'] }
];

function normalizeText(str) {
  return (str||'').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ')
    .replace(/\s+/g,' ').trim();
}

function suggestDutiesForRole(role, jobTitle) {
  const combined = normalizeText(role) + ' ' + normalizeText(jobTitle);
  let bestMatch = null, bestScore = 0;
  for (const entry of ROLE_DB) {
    if (entry.tags[0] === '__default__') continue;
    for (const tag of entry.tags) {
      const t = normalizeText(tag);
      if (combined.includes(t) && t.length > bestScore) {
        bestScore = t.length; bestMatch = entry;
      }
    }
  }
  if (!bestMatch) bestMatch = ROLE_DB[ROLE_DB.length - 1];
  return [...bestMatch.duties];
}

function renderDutySuggestions(id, role) {
  const container = document.getElementById(`duty-suggest-${id}`);
  if (!container) return;

  const suggestions = suggestDutiesForRole(role, state.jobTitle);
  container.innerHTML = `
    <div class="duty-suggest-label">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
      ZOWL sugiere para <strong>${role || 'este cargo'}</strong>:
    </div>
    <div class="duty-tags">
      ${suggestions.map(s => `<span class="duty-tag" onclick="addDutyTag(this,'${id}')">${s}</span>`).join('')}
    </div>
    <div class="duty-suggest-hint">Toca las sugerencias para agregarlas al campo de funciones</div>
  `;
  container.style.display = 'block';
}

function addDutyTag(tagEl, id) {
  const textarea = document.querySelector(`#${id} .exp-duties`);
  if (!textarea) return;
  const current = textarea.value.trim();
  const tag = tagEl.textContent.trim();
  textarea.value = current ? current + ', ' + tag : tag;
  tagEl.classList.add('used');
  tagEl.onclick = null;
  liveUpdate();
}

// ── FORMAT DUTIES (clean, no repetitive suffix) ──────────────────
function formatDuties(rawText, role) {
  if (!rawText || !rawText.trim()) return '';

  const parts = rawText
    .split(/[,\n;]+/)
    .map(s => s.trim().replace(/\.$/, ''))
    .filter(s => s.length > 2);

  if (parts.length === 0) return rawText.trim();

  return parts.map(part => {
    // Capitalize first letter, rest as-is
    const clean = part.charAt(0).toUpperCase() + part.slice(1);
    // Avoid adding prefix if it already starts with a verb
    const startsWithVerb = /^(Responsable|Encargado|Realiz|Apoyo|Gestion|Coordin|Supervis|Elabor|Ejecut|Apoy|Manejar|Manejo|Atenci|Atencion|Soporte|Desarro|Control)/i.test(clean);
    if (startsWithVerb) return clean;
    return clean;
  }).join('. ') + '.';
}

function restoreExperiences() {
  expCount = 0;
  const container = document.getElementById('exp-list');
  container.innerHTML = '';
  state.experiences.forEach(exp => {
    expCount++;
    const id = 'exp-' + expCount;
    const div = document.createElement('div');
    div.className = 'exp-entry';
    div.id = id;
    const safeRole    = (exp.role    || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeCompany = (exp.company || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeDuties  = (exp.rawDuties || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    div.innerHTML = `
      <div class="exp-entry-header">
        <div class="exp-entry-title">Experiencia laboral #${expCount}</div>
        <button class="btn-remove" onclick="removeExp('${id}')">Eliminar</button>
      </div>
      <div class="exp-grid">
        <div class="mini-field"><label>Cargo / Posicion *</label>
          <input type="text" class="field-input exp-role" value="${safeRole}"
            placeholder="Ej: Asesor Comercial..."
            oninput="liveUpdate()"
            onblur="renderDutySuggestions('${id}', this.value)"></div>
        <div class="mini-field"><label>Empresa *</label>
          <input type="text" class="field-input exp-company" value="${safeCompany}"
            placeholder="Nombre de la empresa" oninput="liveUpdate()"></div>
        <div class="mini-field"><label>Fecha de inicio</label>
          <input type="month" class="field-input exp-start" value="${exp.start||''}"
            onchange="checkDateConflicts('${id}');liveUpdate()"></div>
        <div class="mini-field"><label>Fecha de fin</label>
          <input type="month" class="field-input exp-end" value="${exp.end||''}"
            ${exp.isCurrent ? 'disabled' : ''}
            onchange="checkDateConflicts('${id}');liveUpdate()"></div>
      </div>
      <div class="still-working-row">
        <input type="checkbox" class="toggle-check exp-current" id="cur-${id}"
          ${exp.isCurrent ? 'checked' : ''} onchange="toggleCurrentJob('${id}')">
        <label for="cur-${id}">Actualmente trabajo aqui</label>
      </div>
      <div class="date-error" id="date-err-${id}" style="display:none">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <span id="date-err-msg-${id}"></span>
      </div>
      <div id="duty-suggest-${id}" class="duty-suggest-box" style="display:none"></div>
      <div class="mini-field" style="margin-top:10px">
        <label>¿Qué hacías en este cargo?
          <button class="help-btn" onclick="showHelp('functions')">? Ayuda</button>
        </label>
        <textarea class="field-textarea exp-duties" rows="4"
          placeholder="Escribe tus funciones o elige de las sugerencias arriba..."
          oninput="liveUpdate()">${safeDuties}</textarea>
        <div class="field-hint">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
          </svg>
          ZOWL convierte tus palabras clave en texto profesional
        </div>
      </div>`;
    container.appendChild(div);
    if (exp.role) setTimeout(() => renderDutySuggestions(id, exp.role), 80);
  });
}

function restoreEducation() {
  eduCount = 0;
  const container = document.getElementById('edu-list');
  container.innerHTML = '';
  const levels = ['','Bachiller','Técnico','Tecnólogo','Universitario','Especialización','Maestría','Doctorado','Certificación'];
  const statuses = ['Graduado','En proceso','En curso','Incompleto'];
  state.education.forEach(edu => {
    eduCount++;
    const id = 'edu-' + eduCount;
    const div = document.createElement('div');
    div.className = 'exp-entry';
    div.id = id;
    div.innerHTML = `
      <div class="exp-entry-header">
        <div class="exp-entry-title">Formacion academica #${eduCount}</div>
        <button class="btn-remove" onclick="document.getElementById('${id}').remove();liveUpdate()">Eliminar</button>
      </div>
      <div class="exp-grid">
        <div class="mini-field"><label>Nivel educativo *</label>
          <select class="field-input edu-level" onchange="liveUpdate()">
            <option value="">Seleccionar...</option>
            ${levels.slice(1).map(l=>`<option value="${l}" ${l===edu.level?'selected':''}>${l === 'Universitario' ? 'Universitario / Profesional' : l}</option>`).join('')}
          </select></div>
        <div class="mini-field"><label>Programa / Titulo *</label>
          <input type="text" class="field-input edu-program" value="${edu.program||''}" placeholder="Ej: Administración de Empresas..." oninput="liveUpdate()"></div>
        <div class="mini-field"><label>Institución *</label>
          <input type="text" class="field-input edu-institution" value="${edu.institution||''}" placeholder="Universidad o institución" oninput="liveUpdate()"></div>
        <div class="mini-field"><label>Estado</label>
          <select class="field-input edu-status" onchange="liveUpdate()">
            ${statuses.map(s=>`<option value="${s}" ${s===edu.status?'selected':''}>${s === 'En proceso' ? 'En proceso de grado' : s}</option>`).join('')}
          </select></div>
        <div class="mini-field"><label>Año de inicio</label>
          <input type="number" class="field-input edu-start" value="${edu.startY||''}" placeholder="2018" min="1980" max="2030" oninput="liveUpdate()"></div>
        <div class="mini-field"><label>Año de fin (o esperado)</label>
          <input type="number" class="field-input edu-end" value="${edu.endY||''}" placeholder="2022" min="1980" max="2030" oninput="liveUpdate()"></div>
      </div>
      <div class="mini-field" style="margin-top:14px">
        <div class="field-hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        Consejo: Lleva tus diplomas y certificados a la entrevista.</div>
      </div>`;
    container.appendChild(div);
  });
}

// ====== STEP 5: EDUCATION ======
function renderEduAdvice() {
  const desc = state.jobDescription.toLowerCase();
  let advice = `<strong>Formación requerida para ${state.jobTitle}:</strong> `;

  const hasPro = desc.includes('profesional') || desc.includes('licenciado') || desc.includes('ingeniero');
  const hasTech = desc.includes('tecnico') || desc.includes('tecnólogo') || desc.includes('técnico');
  const hasMaster = desc.includes('maestría') || desc.includes('máster') || desc.includes('posgrado');

  if (hasMaster) advice += `Para este cargo se valora formación de posgrado. Incluye tu especialización o maestría si la tienes.`;
  else if (hasPro) advice += `Se requiere título profesional universitario. Incluye tu carrera y la institución. Si estás en proceso de grado, inclúyelo indicando "En proceso de grado".`;
  else if (hasTech) advice += `Para este rol se acepta formación técnica o tecnológica. Incluye tu programa y la institución educativa.`;
  else advice += `Incluye tu nivel de educación más alto. No olvides agregar cursos o certificados relevantes para el cargo.`;

  advice += ` Tip: No es necesario incluir bachillerato si tienes estudios superiores.`;

  const adviceEl = document.getElementById('edu-advice-text');
  if (adviceEl) adviceEl.innerHTML = advice;

  const badge = state.jobTitle + (state.jobCompany ? ' — ' + state.jobCompany : '');
  const b = document.getElementById('vacancy-badge-edu');
  if (b) b.textContent = badge;
}

let eduCount = 0;

function addEducation() {
  eduCount++;
  const id = 'edu-' + eduCount;
  const container = document.getElementById('edu-list');
  const div = document.createElement('div');
  div.className = 'exp-entry';
  div.id = id;
  div.innerHTML = `
    <div class="exp-entry-header">
      <div class="exp-entry-title">Formacion academica #${eduCount}</div>
      <button class="btn-remove" onclick="document.getElementById('${id}').remove();liveUpdate()">Eliminar</button>
    </div>
    <div class="exp-grid">
      <div class="mini-field">
        <label>Nivel educativo *</label>
        <select class="field-input edu-level" onchange="liveUpdate()">
          <option value="">Seleccionar...</option>
          <option value="Bachiller">Bachiller</option>
          <option value="Técnico">Técnico</option>
          <option value="Tecnólogo">Tecnólogo</option>
          <option value="Universitario">Universitario / Profesional</option>
          <option value="Especialización">Especialización</option>
          <option value="Maestría">Maestría / Máster</option>
          <option value="Doctorado">Doctorado</option>
          <option value="Certificación">Certificación / Curso</option>
        </select>
      </div>
      <div class="mini-field">
        <label>Programa / Titulo *</label>
        <input type="text" class="field-input edu-program" placeholder="Ej: Administración de Empresas, Ingeniería de Sistemas..." oninput="liveUpdate()">
      </div>
      <div class="mini-field">
        <label>Institución *</label>
        <input type="text" class="field-input edu-institution" placeholder="Nombre de la universidad o institución" oninput="liveUpdate()">
      </div>
      <div class="mini-field">
        <label>Estado</label>
        <select class="field-input edu-status" onchange="liveUpdate()">
          <option value="Graduado">Graduado</option>
          <option value="En proceso">En proceso de grado</option>
          <option value="En curso">En curso</option>
          <option value="Incompleto">Incompleto</option>
        </select>
      </div>
      <div class="mini-field">
        <label>Año de inicio</label>
        <input type="number" class="field-input edu-start" placeholder="2018" min="1980" max="2030" oninput="liveUpdate()">
      </div>
      <div class="mini-field">
        <label>Año de fin (o esperado)</label>
        <input type="number" class="field-input edu-end" placeholder="2022" min="1980" max="2030" oninput="liveUpdate()">
      </div>
    </div>
    <div class="mini-field" style="margin-top:14px">
      <div class="field-hint">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        Consejo: Lleva físicamente o en digital tus diplomas y certificados a la entrevista, el reclutador puede pedirlos.
      </div>
    </div>
  `;
  container.appendChild(div);
}

function saveEducationAndContinue() {
  const domEntries = document.querySelectorAll('#edu-list .exp-entry');
  if (domEntries.length > 0) {
    const collected = [];
    domEntries.forEach(entry => {
      const level = entry.querySelector('.edu-level')?.value || '';
      const program = entry.querySelector('.edu-program')?.value?.trim() || '';
      const institution = entry.querySelector('.edu-institution')?.value?.trim() || '';
      const status = entry.querySelector('.edu-status')?.value || '';
      const startY = entry.querySelector('.edu-start')?.value || '';
      const endY = entry.querySelector('.edu-end')?.value || '';
      if (program && institution) collected.push({ level, program, institution, status, startY, endY });
    });
    if (collected.length > 0) state.education = collected;
  }

  // Pass-through if state already has education (e.g. "aplicar en otra oferta")
  saveToStorage();
  showScreen('skills');
  renderSkillsSection();
  const badge = state.jobTitle + (state.jobCompany ? ' — ' + state.jobCompany : '');
  const b = document.getElementById('vacancy-badge-skills');
  if (b) b.textContent = badge;
}

// ====== STEP 6: SKILLS ======
const SKILLS_DB = {
  tech: ['JavaScript','React','Node.js','Python','HTML/CSS','SQL','Git','Figma','WordPress','PHP','Java','Excel avanzado','Power BI','Tableau','Google Analytics','AutoCAD','SAP','Salesforce','AWS','Docker'],
  soft: ['Trabajo en equipo','Liderazgo','Comunicación efectiva','Resolución de conflictos','Gestión del tiempo','Adaptabilidad','Orientación al detalle','Pensamiento analítico','Creatividad','Proactividad','Manejo de presión','Escucha activa'],
  business: ['Ventas','Atención al cliente','Negociación','Gestión de proyectos','Planificación estratégica','Análisis financiero','Marketing digital','SEO','SEM','Gestión de inventarios','Logística','Scrum / Agile'],
  design: ['Photoshop','Illustrator','InDesign','After Effects','Premiere','UX/UI','Prototipado','Branding','Motion graphics','Canva'],
  admin: ['Facturación','Nómina','Contabilidad básica','Manejo de RRHH','Gestión documental','Archivo','Redacción de informes','Atención al público','Agenda ejecutiva','Manejo de caja']
};

function renderSkillsSection() {
  const desc = state.jobDescription.toLowerCase();
  const title = state.jobTitle.toLowerCase();

  // Build skill advice
  let advice = `<strong>Habilidades clave para ${state.jobTitle}:</strong> Basándonos en la oferta, estas son las habilidades que más valora la empresa. Agrega solo las que realmente tienes — la honestidad en este punto es crucial para pasar el filtro de entrevistas técnicas.`;
  const adviceEl = document.getElementById('skills-advice');
  if (adviceEl) adviceEl.innerHTML = advice;

  // Generate suggested skills based on job description + keywords
  let suggested = new Set();
  state.jobKeywords.forEach(kw => {
    const clean = kw.charAt(0).toUpperCase() + kw.slice(1);
    suggested.add(clean);
  });

  // Add skills from DB that match job desc
  Object.values(SKILLS_DB).flat().forEach(skill => {
    if (desc.includes(skill.toLowerCase()) && suggested.size < 20) {
      suggested.add(skill);
    }
  });

  // Fill up with relevant generic skills
  if (desc.includes('diseño') || desc.includes('design')) {
    SKILLS_DB.design.forEach(s => suggested.size < 18 && suggested.add(s));
  }
  if (desc.includes('ventas') || desc.includes('comercial')) {
    SKILLS_DB.business.forEach(s => suggested.size < 18 && suggested.add(s));
  }
  if (desc.includes('programaci') || desc.includes('desarrollo') || desc.includes('software')) {
    SKILLS_DB.tech.forEach(s => suggested.size < 18 && suggested.add(s));
  }
  if (suggested.size < 10) {
    SKILLS_DB.soft.forEach(s => suggested.size < 14 && suggested.add(s));
  }

  const suggestedContainer = document.getElementById('suggested-skills');
  suggestedContainer.innerHTML = '';
  [...suggested].slice(0, 20).forEach(skill => {
    const tag = document.createElement('div');
    tag.className = 'skill-tag';
    tag.textContent = skill;
    tag.onclick = () => toggleSuggestedSkill(tag, skill);
    // Mark if already selected
    if (state.selectedSkills.includes(skill)) {
      tag.classList.add('added');
    }
    suggestedContainer.appendChild(tag);
  });

  renderSelectedSkills();

  // Render languages
  if (state.languages.length === 0) addLanguage();
  else renderLanguages();
}

function toggleSuggestedSkill(tagEl, skill) {
  const idx = state.selectedSkills.indexOf(skill);
  if (idx === -1) {
    state.selectedSkills.push(skill);
    tagEl.classList.add('added');
  } else {
    state.selectedSkills.splice(idx, 1);
    tagEl.classList.remove('added');
  }
  renderSelectedSkills();
  liveUpdate();
}

function renderSelectedSkills() {
  const container = document.getElementById('selected-skills');
  container.innerHTML = '';
  state.selectedSkills.forEach(skill => {
    const tag = document.createElement('div');
    tag.className = 'selected-tag';
    tag.innerHTML = `${skill} <button onclick="removeSkill('${skill}')">×</button>`;
    container.appendChild(tag);
  });
}

function removeSkill(skill) {
  state.selectedSkills = state.selectedSkills.filter(s => s !== skill);
  document.querySelectorAll('.skill-tag').forEach(tag => {
    if (tag.textContent.trim() === skill) tag.classList.remove('added');
  });
  renderSelectedSkills();
  liveUpdate();
}

function addCustomSkill() {
  const input = document.getElementById('custom-skill-input');
  const val = input.value.trim();
  if (!val) return;
  if (!state.selectedSkills.includes(val)) {
    state.selectedSkills.push(val);
    renderSelectedSkills();
    liveUpdate();
  }
  input.value = '';
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement.id === 'custom-skill-input') {
    addCustomSkill();
  }
});

// Languages
let langCount = 0;
function addLanguage() {
  langCount++;
  const id = 'lang-' + langCount;
  const container = document.getElementById('lang-list');
  const div = document.createElement('div');
  div.className = 'lang-entry';
  div.id = id;
  div.innerHTML = `
    <div class="lang-grid">
      <div class="mini-field">
        <label>Idioma</label>
        <select class="field-input lang-name" onchange="liveUpdate()">
          <option value="Español">Español</option>
          <option value="Inglés">Inglés</option>
          <option value="Francés">Francés</option>
          <option value="Portugués">Portugués</option>
          <option value="Alemán">Alemán</option>
          <option value="Italiano">Italiano</option>
          <option value="Chino Mandarín">Chino Mandarín</option>
          <option value="Otro">Otro</option>
        </select>
      </div>
      <div class="mini-field">
        <label>Nivel</label>
        <select class="field-input lang-level" onchange="liveUpdate()">
          <option value="Nativo">Nativo / Materno</option>
          <option value="Avanzado">Avanzado (C1/C2)</option>
          <option value="Intermedio">Intermedio (B1/B2)</option>
          <option value="Básico">Básico (A1/A2)</option>
        </select>
      </div>
      <button class="btn-remove" style="align-self:flex-end;margin-bottom:2px" onclick="document.getElementById('${id}').remove();liveUpdate()">×</button>
    </div>
  `;
  container.appendChild(div);
}

function renderLanguages() {
  const container = document.getElementById('lang-list');
  container.innerHTML = '';
  langCount = 0;
  state.languages.forEach(lang => {
    langCount++;
    const id = 'lang-' + langCount;
    const div = document.createElement('div');
    div.className = 'lang-entry';
    div.id = id;
    div.innerHTML = `
      <div class="lang-grid">
        <div class="mini-field">
          <label>Idioma</label>
          <select class="field-input lang-name">
            ${['Español','Inglés','Francés','Portugués','Alemán','Italiano','Chino Mandarín','Otro'].map(l => `<option ${l === lang.name ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="mini-field">
          <label>Nivel</label>
          <select class="field-input lang-level">
            ${['Nativo','Avanzado','Intermedio','Básico'].map(l => `<option ${l === lang.level ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <button class="btn-remove" style="align-self:flex-end" onclick="document.getElementById('${id}').remove()">×</button>
      </div>`;
    container.appendChild(div);
  });
}

function saveSkillsAndContinue() {
  // Collect languages
  state.languages = [];
  document.querySelectorAll('.lang-entry').forEach(entry => {
    const name = entry.querySelector('.lang-name').value;
    const level = entry.querySelector('.lang-level').value;
    if (name) state.languages.push({ name, level });
  });

  saveToStorage();
  showScreen('design');
  initDesignSection();
  renderDesignPreview();
}

// ====== STEP 7: DESIGN ======
const COLORS = [
  { hex: '#6C47FF', name: 'Violeta profesional' },
  { hex: '#2563EB', name: 'Azul corporativo' },
  { hex: '#0F766E', name: 'Verde ejecutivo' },
  { hex: '#DC2626', name: 'Rojo impacto' },
  { hex: '#D97706', name: 'Ámbar premium' },
  { hex: '#1E293B', name: 'Negro elegante' },
  { hex: '#7C3AED', name: 'Púrpura creativo' },
  { hex: '#0369A1', name: 'Azul marino' },
  { hex: '#059669', name: 'Esmeralda' },
  { hex: '#9D174D', name: 'Rosa ejecutivo' },
  { hex: '#374151', name: 'Gris neutro' },
  { hex: '#92400E', name: 'Chocolate' }
];

function initDesignSection() {
  const colorGrid = document.getElementById('color-picker');
  if (!colorGrid || colorGrid.innerHTML !== '') return;
  colorGrid.innerHTML = '';
  COLORS.forEach(c => {
    const sw = document.createElement('div');
    sw.className = 'color-swatch' + (c.hex === state.design.color ? ' active' : '');
    sw.style.background = c.hex;
    sw.title = c.name;
    sw.onclick = () => {
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      sw.classList.add('active');
      state.design.color = c.hex;
      document.documentElement.style.setProperty('--cv-accent', c.hex);
      renderDesignPreview();
      updateAllLivePreviews();
      // Update impact template preview bar color
      const bar = document.getElementById('tpl-impact-bar');
      if (bar) bar.style.background = c.hex;
    };
    colorGrid.appendChild(sw);
  });
  // Set initial impact bar color
  const bar = document.getElementById('tpl-impact-bar');
  if (bar) bar.style.background = state.design.color;
}

function selectTemplate(tpl) {
  state.design.template = tpl;
  document.querySelectorAll('.template-opt').forEach(t => t.classList.remove('active'));
  document.querySelector(`[data-tpl="${tpl}"]`).classList.add('active');
  renderDesignPreview();
  updateAllLivePreviews();
}

function selectFont(font) {
  state.design.font = font;
  document.querySelectorAll('.font-opt').forEach(f => f.classList.remove('active'));
  document.querySelector(`[data-font="${font}"]`).classList.add('active');
  document.documentElement.style.setProperty('--cv-font', `'${font}', sans-serif`);
  renderDesignPreview();
  updateAllLivePreviews();
}

function renderDesignPreview() {
  const container = document.getElementById('cv-preview-design');
  if (container) {
    container.innerHTML = buildCVHTML();
    // Design preview uses cv-preview-wrapper (large), just set color
    const cvDoc = container.querySelector('.cv-doc');
    if (cvDoc) {
      cvDoc.style.setProperty('--cv-accent', state.design.color);
      cvDoc.style.fontFamily = "'" + state.design.font + "', Arial, sans-serif";
    }
  }
}

function goToPreview() {
  saveCurrentStepState();
  showScreen('export');
  renderFinalCV();
  renderFinalTips();
  renderCompatibilityPanel();
}

function renderFinalCV() {
  const container = document.getElementById('cv-final');
  if (container) {
    container.innerHTML = buildCVHTML();
    const cvDoc = container.querySelector('.cv-doc');
    if (cvDoc) {
      cvDoc.style.setProperty('--cv-accent', state.design.color);
      cvDoc.style.fontFamily = "'" + state.design.font + "', Arial, sans-serif";
      cvDoc.style.width = '794px';
    }
  }
}

// ====== CV HTML BUILDER ======
function buildCVHTML() {
  const { template, color, font } = state.design;
  const p = state.personal;
  const profile = state.finalProfile;
  const exps = state.experiences;
  const edus = state.education;
  const skills = state.selectedSkills;
  const langs = state.languages;

  const fontStack = `'${font}', Arial, sans-serif`;
  const accent = color;

  const name = p.fullname || 'Tu Nombre Completo';
  const jobTitle = state.jobTitle || 'Profesional';
  const age = p.age ? `${p.age} años` : '';
  const city = p.city || '';
  const phone = p.phone || '';
  const email = p.email || '';
  const linkedin = p.linkedin || '';
  const portfolio = p.portfolio || '';

  const contactItems = [
    phone, email, city,
    age ? `${age}` : '',
    linkedin ? linkedin.replace('https://', '').replace('http://', '') : '',
    portfolio ? portfolio.replace('https://', '').replace('http://', '') : ''
  ].filter(Boolean);

  const formatDate = (ym) => {
    if (!ym) return '';
    const [y, m] = ym.split('-');
    const months = ['','Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    return `${months[parseInt(m)] || m} ${y}`;
  };

  const profileSection = profile ? `
    <div class="cv-section">
      <div class="cv-section-title">Perfil Profesional</div>
      <p class="cv-profile">${profile}</p>
    </div>` : '';

  const expSection = exps.length ? `
    <div class="cv-section">
      <div class="cv-section-title">Experiencia Laboral</div>
      ${exps.map(exp => `
        <div class="cv-exp-item">
          <div class="cv-exp-header">
            <div class="cv-exp-role">${exp.role}</div>
            <div class="cv-exp-dates">${formatDate(exp.start)} — ${exp.isCurrent ? 'Presente' : formatDate(exp.end)}</div>
          </div>
          <div class="cv-exp-company">${exp.company}</div>
          ${exp.duties ? `<div class="cv-exp-duties">${exp.duties}</div>` : ''}
        </div>
      `).join('')}
    </div>` : '';

  const eduSection = edus.length ? `
    <div class="cv-section">
      <div class="cv-section-title">Formacion Academica</div>
      ${edus.map(edu => `
        <div class="cv-edu-item">
          <div class="cv-edu-header">
            <div class="cv-edu-title">${edu.program}${edu.level ? ` — ${edu.level}` : ''}</div>
            <div class="cv-edu-dates">${edu.startY ? edu.startY : ''}${edu.endY ? ' — ' + edu.endY : ''}</div>
          </div>
          <div class="cv-edu-inst">${edu.institution}${edu.status ? ` · ${edu.status}` : ''}</div>
        </div>
      `).join('')}
    </div>` : '';

  const skillsSection = skills.length ? `
    <div class="cv-section">
      <div class="cv-section-title">Habilidades</div>
      <div class="cv-skills-row">
        ${skills.map(s => `<span class="cv-skill-tag">${s}</span>`).join('')}
      </div>
    </div>` : '';

  const langsSection = langs.length ? `
    <div class="cv-section">
      <div class="cv-section-title">Idiomas</div>
      <div class="cv-lang-row">
        ${langs.map(l => `<div class="cv-lang-item"><strong>${l.name}</strong> — ${l.level}</div>`).join('')}
      </div>
    </div>` : '';

  // ---- CLASSIC ----
  if (template === 'classic') {
    return `
      <div class="cv-doc cv-classic" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-header">
          <div class="cv-name">${name}</div>
          <div class="cv-jobtitle">${jobTitle}</div>
          <div class="cv-contact-row">${contactItems.map(i => `<span>${i}</span>`).join(' &bull; ')}</div>
        </div>
        <div class="cv-body">
          ${profileSection}
          ${expSection}
          ${eduSection}
          ${skillsSection}
          ${langsSection}
        </div>
      </div>`;
  }

  // ---- MODERN ----
  if (template === 'modern') {
    const skillBars = skills.slice(0, 8).map(s => `
      <div class="cv-skill-bar">
        <div class="cv-skill-name">${s}</div>
        <div class="cv-skill-track"><div class="cv-skill-fill" style="width:${60 + Math.random() * 35}%"></div></div>
      </div>`).join('');

    return `
      <div class="cv-doc cv-modern" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-sidebar" style="background:${accent}">
          <div class="cv-name">${name}</div>
          <div class="cv-jobtitle">${jobTitle}</div>
          <div class="cv-sidebar-section">
            <div class="cv-sidebar-label">Contacto</div>
            ${contactItems.map(i => `<div class="cv-contact-item">${i}</div>`).join('')}
          </div>
          ${skills.length ? `
          <div class="cv-sidebar-section">
            <div class="cv-sidebar-label">Habilidades</div>
            ${skillBars}
          </div>` : ''}
          ${langs.length ? `
          <div class="cv-sidebar-section">
            <div class="cv-sidebar-label">Idiomas</div>
            ${langs.map(l => `<div class="cv-contact-item"><strong>${l.name}</strong> — ${l.level}</div>`).join('')}
          </div>` : ''}
        </div>
        <div class="cv-main-area">
          ${profileSection}
          ${expSection}
          ${eduSection}
        </div>
      </div>`;
  }

  // ---- EXECUTIVE ----
  if (template === 'executive') {
    return `
      <div class="cv-doc cv-executive" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-header">
          <div class="cv-name">${name}</div>
          <div class="cv-jobtitle">${jobTitle}</div>
          <div class="cv-contact-row">${contactItems.map(i => `<span>${i}</span>`).join(' | ')}</div>
        </div>
        <div class="cv-body">
          <div class="cv-main-col">
            ${profileSection}
            ${expSection}
          </div>
          <div class="cv-side-col">
            ${eduSection}
            ${skillsSection}
            ${langsSection}
          </div>
        </div>
      </div>`;
  }

  // ---- MINIMAL ----
  if (template === 'minimal') {
    return `
      <div class="cv-doc cv-minimal" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-header-min">
          <div class="cv-name-min">${name}</div>
          <div class="cv-jobtitle-min">${jobTitle}</div>
          <div class="cv-contact-min">
            ${contactItems.map((item, i) => `<span class="${i > 0 ? 'cv-contact-dot' : ''}">${item}</span>`).join('')}
          </div>
        </div>
        <div class="cv-body-min">
          ${profile ? `<div class="cv-section-min"><div class="cv-section-title-min">Perfil Profesional</div><p class="cv-profile-min">${profile}</p></div>` : ''}
          ${exps.length ? `
          <div class="cv-section-min">
            <div class="cv-section-title-min">Experiencia Laboral</div>
            ${exps.map(exp => `
              <div class="cv-exp-item-min">
                <div class="cv-exp-row-min">
                  <div class="cv-exp-role-min">${exp.role}</div>
                  <div class="cv-exp-dates-min">${formatDate(exp.start)} — ${exp.isCurrent ? 'Presente' : formatDate(exp.end)}</div>
                </div>
                <div class="cv-exp-company-min">${exp.company}</div>
                ${exp.duties ? `<div class="cv-exp-duties-min">${exp.duties}</div>` : ''}
              </div>`).join('')}
          </div>` : ''}
          ${edus.length ? `
          <div class="cv-section-min">
            <div class="cv-section-title-min">Formacion Academica</div>
            ${edus.map(edu => `
              <div class="cv-edu-min">
                <div class="cv-edu-row-min">
                  <div class="cv-edu-title-min">${edu.program}${edu.level ? ` — ${edu.level}` : ''}</div>
                  <div class="cv-edu-dates-min">${edu.startY || ''}${edu.endY ? ' — ' + edu.endY : ''}</div>
                </div>
                <div class="cv-edu-inst-min">${edu.institution}${edu.status ? ` · ${edu.status}` : ''}</div>
              </div>`).join('')}
          </div>` : ''}
          ${skills.length ? `
          <div class="cv-section-min">
            <div class="cv-section-title-min">Habilidades</div>
            <div>${skills.map(s => `<span class="cv-skill-min">${s}</span>`).join('')}</div>
          </div>` : ''}
          ${langs.length ? `
          <div class="cv-section-min">
            <div class="cv-section-title-min">Idiomas</div>
            <div class="cv-lang-min">${langs.map(l => `<div class="cv-lang-item-min"><strong>${l.name}</strong> — ${l.level}</div>`).join('')}</div>
          </div>` : ''}
        </div>
      </div>`;
  }

  // ---- TIMELINE ----
  if (template === 'timeline') {
    return `
      <div class="cv-doc cv-timeline" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-tl-header">
          <div class="cv-tl-name">${name}</div>
          <div class="cv-tl-job">${jobTitle}</div>
          <div class="cv-tl-contact">${contactItems.map(i => `<span>${i}</span>`).join(' &middot; ')}</div>
        </div>
        <div class="cv-tl-body">
          <div class="cv-tl-sidebar">
            ${skills.length ? `
            <div class="cv-tl-section">
              <div class="cv-tl-stitle">Habilidades</div>
              <div>${skills.slice(0,10).map(s => `<span class="cv-tl-skill">${s}</span>`).join('')}</div>
            </div>` : ''}
            ${langs.length ? `
            <div class="cv-tl-section">
              <div class="cv-tl-stitle">Idiomas</div>
              ${langs.map(l => `<div class="cv-tl-lang"><strong>${l.name}</strong><br>${l.level}</div>`).join('')}
            </div>` : ''}
            ${edus.length ? `
            <div class="cv-tl-section">
              <div class="cv-tl-stitle">Educacion</div>
              ${edus.map(edu => `
                <div class="cv-tl-edu">
                  <div class="cv-tl-edu-title">${edu.program}</div>
                  <div class="cv-tl-edu-inst">${edu.institution}</div>
                  <div style="font-size:9.5px;color:#aaa">${edu.startY || ''}${edu.endY ? ' — ' + edu.endY : ''}</div>
                </div>`).join('')}
            </div>` : ''}
          </div>
          <div class="cv-tl-main">
            ${profile ? `<p class="cv-tl-profile">${profile}</p>` : ''}
            ${exps.length ? `
            <div class="cv-tl-section">
              <div class="cv-tl-stitle">Experiencia Laboral</div>
              ${exps.map(exp => `
                <div class="cv-tl-entry">
                  <div class="cv-tl-role">${exp.role}</div>
                  <div class="cv-tl-co">${exp.company}</div>
                  <div class="cv-tl-dates">${formatDate(exp.start)} — ${exp.isCurrent ? 'Presente' : formatDate(exp.end)}</div>
                  ${exp.duties ? `<div class="cv-tl-duties">${exp.duties}</div>` : ''}
                </div>`).join('')}
            </div>` : ''}
          </div>
        </div>
      </div>`;
  }

  // ---- IMPACT ----
  if (template === 'impact') {
    return `
      <div class="cv-doc cv-impact" style="font-family:${fontStack};--cv-accent:${accent}">
        <div class="cv-imp-header" style="background:${accent}">
          <div>
            <div class="cv-imp-name">${name}</div>
            <div class="cv-imp-job">${jobTitle}</div>
          </div>
          <div class="cv-imp-contact-col">
            ${contactItems.slice(0,3).map(i => `<div class="cv-imp-ci">${i}</div>`).join('')}
          </div>
        </div>
        <div class="cv-imp-body">
          ${profile ? `
          <div class="cv-imp-section">
            <div class="cv-imp-stitle">Perfil Profesional</div>
            <p class="cv-imp-profile">${profile}</p>
          </div>` : ''}
          ${exps.length ? `
          <div class="cv-imp-section">
            <div class="cv-imp-stitle">Experiencia Laboral</div>
            ${exps.map(exp => `
              <div class="cv-imp-exp">
                <div class="cv-imp-role">${exp.role}</div>
                <div class="cv-imp-co">${exp.company}</div>
                <div class="cv-imp-dates">${formatDate(exp.start)} — ${exp.isCurrent ? 'Presente' : formatDate(exp.end)}</div>
                ${exp.duties ? `<div class="cv-imp-duties">${exp.duties}</div>` : ''}
              </div>`).join('')}
          </div>` : ''}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
            ${edus.length ? `
            <div class="cv-imp-section">
              <div class="cv-imp-stitle">Educacion</div>
              ${edus.map(edu => `
                <div class="cv-imp-edu">
                  <div class="cv-imp-edu-title">${edu.program}${edu.level ? ` · ${edu.level}` : ''}</div>
                  <div class="cv-imp-edu-inst">${edu.institution}${edu.status ? ` · ${edu.status}` : ''}</div>
                  <div style="font-size:10px;color:#888">${edu.startY || ''}${edu.endY ? ' — ' + edu.endY : ''}</div>
                </div>`).join('')}
            </div>` : ''}
            <div>
              ${skills.length ? `
              <div class="cv-imp-section">
                <div class="cv-imp-stitle">Habilidades</div>
                <div>${skills.map(s => `<span class="cv-imp-skill">${s}</span>`).join('')}</div>
              </div>` : ''}
              ${langs.length ? `
              <div class="cv-imp-section">
                <div class="cv-imp-stitle">Idiomas</div>
                ${langs.map(l => `<div class="cv-imp-lang"><strong>${l.name}</strong> — ${l.level}</div>`).join('')}
              </div>` : ''}
            </div>
          </div>
        </div>
      </div>`;
  }

  return '<p>Plantilla no encontrada</p>';
}

// ====== FINAL TIPS ======
function renderFinalTips() {
  const tips = [
    `Guarda la hoja de vida como PDF con tu nombre: "${state.personal.fullname ? state.personal.fullname.replace(/ /g, '_') : 'Mi_HV'}_${state.jobTitle.replace(/ /g, '_')}.pdf"`,
    `Personaliza el asunto del correo al enviar tu HV: "Aplicacion a ${state.jobTitle}${state.jobCompany ? ' en ' + state.jobCompany : ''}"`,
    `Revisa que tu correo y teléfono estén correctos. El 23% de candidatos pierden oportunidades por datos de contacto erroneos.`,
    `Si tienes LinkedIn, actualízalo antes de enviar tu HV. Los reclutadores siempre lo buscan.`
  ];

  const container = document.getElementById('final-tips');
  if (!container) return;
  container.innerHTML = tips.map(t => `<div style="padding:4px 0;border-bottom:1px solid rgba(0,200,150,0.1);font-size:12.5px">${t}</div>`).join('');
}

// ====== EXPORT PDF ======
function exportPDF() {
  const cvHTML  = buildCVHTML();
  const { font, color } = state.design;
  const name    = (state.personal.fullname || 'Hoja_de_Vida').replace(/\s+/g,'_');
  const jobSlug = (state.jobTitle || 'CV').replace(/\s+/g,'_');
  const fontFace = "'" + font + "', 'Segoe UI', Arial, Helvetica, sans-serif";

  /* ── PRINT STRATEGY ──────────────────────────────────────────────
     • @page margin: 12mm 15mm  → safe zone, browser headers won't clip content
     • body width: 100%          → browser controls the printable width
     • .cv-doc width: 100%       → fills whatever the browser gives
     • no min-height             → no blank space below content
     • font-size: 10.5px         → slightly smaller = fits safely in safe zone
     • all colors forced exact   → print-color-adjust:exact on everything
  ─────────────────────────────────────────────────────────────────── */
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>${name}_${jobSlug}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600&display=swap" rel="stylesheet">
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

@page{size:A4 portrait;margin:12mm 15mm}

html,body{
  width:100%;
  margin:0;padding:0;
  background:#fff;
  font-family:` + fontFace + `;
  font-size:10.5px;
  color:#1a1a1a;
  -webkit-print-color-adjust:exact;
  print-color-adjust:exact;
  color-adjust:exact;
}
@media print{
  *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}
}

.cv-doc{
  width:100%;
  min-height:0;
  font-family:` + fontFace + `;
  color:#1a1a1a;
  line-height:1.5;
  font-size:10.5px;
  background:#fff;
  --cv-accent:` + color + `;
}

.cv-section,.cv-section-min,.cv-tl-section,.cv-imp-section,.cv-sidebar-section,
.cv-exp-item,.cv-exp-item-min,.cv-tl-entry,.cv-imp-exp,
.cv-edu-item,.cv-edu-min,.cv-tl-edu,.cv-imp-edu{break-inside:avoid;page-break-inside:avoid}
.cv-section-title,.cv-section-title-min,.cv-tl-stitle,.cv-imp-stitle{break-after:avoid;page-break-after:avoid}

/* CLASSIC */
.cv-classic .cv-header{background:` + color + `!important;color:#fff;padding:22px 28px}
.cv-classic .cv-name{font-size:22px;font-weight:700;letter-spacing:-.5px;margin-bottom:3px}
.cv-classic .cv-jobtitle{font-size:11.5px;opacity:.9;margin-bottom:10px}
.cv-classic .cv-contact-row{display:flex;flex-wrap:wrap;gap:10px;font-size:10px;opacity:.9}
.cv-classic .cv-body{padding:20px 28px}
.cv-classic .cv-section{margin-bottom:16px}
.cv-classic .cv-section-title{font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:` + color + `;border-bottom:2px solid ` + color + `;padding-bottom:5px;margin-bottom:9px}
.cv-classic .cv-profile{font-size:10.5px;line-height:1.6;color:#333}
.cv-classic .cv-exp-item{margin-bottom:11px}
.cv-classic .cv-exp-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:2px}
.cv-classic .cv-exp-role{font-weight:700;font-size:11px;color:#1a1a1a}
.cv-classic .cv-exp-dates{font-size:10px;color:#666;white-space:nowrap}
.cv-classic .cv-exp-company{font-size:10px;color:` + color + `;font-weight:600;margin-bottom:3px}
.cv-classic .cv-exp-duties{font-size:10px;color:#333;line-height:1.55}
.cv-classic .cv-skills-row{display:flex;flex-wrap:wrap;gap:4px}
.cv-classic .cv-skill-tag{background:rgba(0,0,0,.06);border:1px solid rgba(0,0,0,.12);color:` + color + `;padding:2px 8px;border-radius:100px;font-size:9px;font-weight:600}
.cv-classic .cv-edu-item{margin-bottom:8px}
.cv-classic .cv-edu-header{display:flex;justify-content:space-between}
.cv-classic .cv-edu-title{font-weight:700;font-size:10.5px}
.cv-classic .cv-edu-dates{font-size:9.5px;color:#666}
.cv-classic .cv-edu-inst{font-size:10px;color:#555}
.cv-classic .cv-lang-row{display:flex;gap:12px;flex-wrap:wrap}
.cv-classic .cv-lang-item{font-size:10px}

/* MODERN */
.cv-modern{display:grid!important;grid-template-columns:185px 1fr!important}
.cv-modern .cv-sidebar{background:` + color + `!important;color:#fff;padding:22px 16px}
.cv-modern .cv-main-area{padding:22px 20px}
.cv-modern .cv-name{font-size:16px;font-weight:700;margin-bottom:3px}
.cv-modern .cv-jobtitle{font-size:10px;opacity:.8;margin-bottom:16px}
.cv-modern .cv-sidebar-section{margin-bottom:14px}
.cv-modern .cv-sidebar-label{font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;opacity:.7;margin-bottom:7px;border-bottom:1px solid rgba(255,255,255,.25);padding-bottom:3px}
.cv-modern .cv-contact-item{font-size:9px;margin-bottom:4px;opacity:.9;word-break:break-all}
.cv-modern .cv-skill-bar{margin-bottom:5px}
.cv-modern .cv-skill-name{font-size:9px;margin-bottom:2px;opacity:.9}
.cv-modern .cv-skill-track{height:3px;background:rgba(255,255,255,.25);border-radius:2px}
.cv-modern .cv-skill-fill{height:3px;background:rgba(255,255,255,.85);border-radius:2px}
.cv-modern .cv-section{margin-bottom:14px}
.cv-modern .cv-section-title{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:` + color + `;margin-bottom:7px}
.cv-modern .cv-exp-item{margin-bottom:9px;padding-left:8px;border-left:2px solid ` + color + `}
.cv-modern .cv-exp-role{font-weight:700;font-size:11px}
.cv-modern .cv-exp-company{font-size:9.5px;color:` + color + `}
.cv-modern .cv-exp-dates{font-size:9px;color:#888;margin-bottom:3px}
.cv-modern .cv-exp-duties{font-size:9.5px;color:#333;line-height:1.5}
.cv-modern .cv-lang-row{display:flex;gap:7px;flex-wrap:wrap}
.cv-modern .cv-lang-item{font-size:9.5px;background:#f0f0f0;padding:2px 6px;border-radius:100px}
.cv-modern .cv-edu-item{margin-bottom:8px}
.cv-modern .cv-edu-title{font-weight:700;font-size:10px}
.cv-modern .cv-edu-inst{font-size:9.5px;color:#555}

/* EXECUTIVE */
.cv-executive .cv-header{border-top:5px solid ` + color + `!important;padding:16px 28px 14px}
.cv-executive .cv-name{font-size:22px;font-weight:700;letter-spacing:-1px;color:#1a1a1a}
.cv-executive .cv-jobtitle{font-size:11.5px;color:` + color + `;font-weight:600;margin-bottom:7px}
.cv-executive .cv-contact-row{display:flex;flex-wrap:wrap;gap:10px;font-size:9.5px;color:#555;border-top:1px solid #e0e0e0;padding-top:6px}
.cv-executive .cv-body{display:grid!important;grid-template-columns:1fr 195px!important;padding:0}
.cv-executive .cv-main-col{padding:16px 18px 16px 28px}
.cv-executive .cv-side-col{padding:16px 14px 16px 10px;border-left:1px solid #e8e8e8;background:#fafafa!important}
.cv-executive .cv-section{margin-bottom:14px}
.cv-executive .cv-section-title{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:` + color + `;margin-bottom:8px;padding-bottom:3px;border-bottom:1.5px solid ` + color + `}
.cv-executive .cv-exp-item{margin-bottom:9px}
.cv-executive .cv-exp-role{font-weight:700;font-size:11px}
.cv-executive .cv-exp-company{font-size:10px;color:` + color + `;font-weight:600}
.cv-executive .cv-exp-dates{font-size:9px;color:#888;margin-bottom:3px}
.cv-executive .cv-exp-duties{font-size:10px;line-height:1.5;color:#333}
.cv-executive .cv-skill-tag{display:inline-block;border:1px solid #ddd;padding:2px 7px;border-radius:3px;font-size:9px;margin:2px 2px 0 0;color:#333}
.cv-executive .cv-lang-item{font-size:10px;margin-bottom:4px}
.cv-executive .cv-edu-item{margin-bottom:8px}
.cv-executive .cv-edu-title{font-weight:700;font-size:10px}
.cv-executive .cv-edu-inst{font-size:9.5px;color:#555}
.cv-executive .cv-edu-dates{font-size:9px;color:#888}

/* MINIMAL */
.cv-minimal .cv-header-min{padding:24px 32px 16px;border-bottom:1px solid #e8e8e8}
.cv-minimal .cv-name-min{font-size:24px;font-weight:700;letter-spacing:-.5px;color:#111;margin-bottom:3px}
.cv-minimal .cv-jobtitle-min{font-size:11.5px;color:` + color + `;font-weight:600;margin-bottom:9px}
.cv-minimal .cv-contact-min{display:flex;flex-wrap:wrap;gap:10px;font-size:10px;color:#666}
.cv-minimal .cv-contact-dot::before{content:' · ';color:#ccc}
.cv-minimal .cv-body-min{padding:14px 32px}
.cv-minimal .cv-section-min{margin-bottom:14px}
.cv-minimal .cv-section-title-min{font-size:9px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:#999;margin-bottom:9px;padding-bottom:4px;border-bottom:1px solid #f0f0f0}
.cv-minimal .cv-profile-min{font-size:10.5px;line-height:1.6;color:#333}
.cv-minimal .cv-exp-item-min{margin-bottom:11px}
.cv-minimal .cv-exp-row-min{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}
.cv-minimal .cv-exp-role-min{font-weight:700;font-size:11px;color:#111}
.cv-minimal .cv-exp-dates-min{font-size:9px;color:#999}
.cv-minimal .cv-exp-company-min{font-size:10px;color:` + color + `;font-weight:600;margin-bottom:3px}
.cv-minimal .cv-exp-duties-min{font-size:10px;color:#444;line-height:1.5}
.cv-minimal .cv-skill-min{display:inline-block;background:#f5f5f5!important;color:#333;padding:2px 9px;border-radius:3px;font-size:9px;font-weight:600;margin:2px 3px 0 0;border-left:2.5px solid ` + color + `!important}
.cv-minimal .cv-edu-min{margin-bottom:8px}
.cv-minimal .cv-edu-row-min{display:flex;justify-content:space-between}
.cv-minimal .cv-edu-title-min{font-weight:700;font-size:10.5px;color:#111}
.cv-minimal .cv-edu-dates-min{font-size:9.5px;color:#999}
.cv-minimal .cv-edu-inst-min{font-size:10px;color:#666}
.cv-minimal .cv-lang-min{display:flex;gap:12px;flex-wrap:wrap}
.cv-minimal .cv-lang-item-min{font-size:10px;color:#333}

/* TIMELINE */
.cv-timeline .cv-tl-header{background:#111!important;color:#fff;padding:20px 28px}
.cv-timeline .cv-tl-name{font-size:22px;font-weight:700;margin-bottom:3px}
.cv-timeline .cv-tl-job{font-size:10.5px;color:rgba(255,255,255,.65);margin-bottom:10px}
.cv-timeline .cv-tl-contact{display:flex;flex-wrap:wrap;gap:10px;font-size:9.5px;color:rgba(255,255,255,.7)}
.cv-timeline .cv-tl-body{display:grid!important;grid-template-columns:180px 1fr!important}
.cv-timeline .cv-tl-sidebar{background:#fafafa!important;padding:16px 14px;border-right:1px solid #eee}
.cv-timeline .cv-tl-main{padding:16px 22px}
.cv-timeline .cv-tl-section{margin-bottom:14px}
.cv-timeline .cv-tl-stitle{font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:` + color + `;margin-bottom:7px}
.cv-timeline .cv-tl-skill{display:inline-block;background:#fff!important;border:1px solid #e5e5e5;padding:2px 6px;border-radius:100px;font-size:8.5px;margin:2px 2px 0 0;color:#333}
.cv-timeline .cv-tl-entry{padding-left:12px;border-left:2px solid ` + color + `!important;margin-bottom:10px;position:relative}
.cv-timeline .cv-tl-role{font-weight:700;font-size:11px;color:#111}
.cv-timeline .cv-tl-co{font-size:9.5px;color:#555;margin-bottom:1px}
.cv-timeline .cv-tl-dates{font-size:8.5px;color:#999;margin-bottom:2px}
.cv-timeline .cv-tl-duties{font-size:9.5px;color:#333;line-height:1.5}
.cv-timeline .cv-tl-profile{font-size:10px;line-height:1.6;color:#333;margin-bottom:10px}
.cv-timeline .cv-tl-lang{font-size:9.5px;color:#333;margin-bottom:3px}
.cv-timeline .cv-tl-edu{margin-bottom:7px}
.cv-timeline .cv-tl-edu-title{font-weight:700;font-size:9.5px;color:#111}
.cv-timeline .cv-tl-edu-inst{font-size:9px;color:#777}

/* IMPACT */
.cv-impact .cv-imp-header{background:` + color + `!important;padding:18px 28px;display:grid!important;grid-template-columns:1fr auto!important;gap:10px;align-items:center}
.cv-impact .cv-imp-name{font-size:20px;font-weight:800;color:#fff;letter-spacing:-.5px}
.cv-impact .cv-imp-job{font-size:10px;color:rgba(255,255,255,.85);margin-top:2px}
.cv-impact .cv-imp-contact-col{text-align:right}
.cv-impact .cv-imp-ci{font-size:9px;color:rgba(255,255,255,.85);margin-bottom:3px}
.cv-impact .cv-imp-body{padding:16px 28px}
.cv-impact .cv-imp-section{margin-bottom:14px}
.cv-impact .cv-imp-stitle{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:2px;color:` + color + `;margin-bottom:8px;display:flex;align-items:center;gap:6px}
.cv-impact .cv-imp-stitle::after{content:'';flex:1;height:1.5px;background:` + color + `;opacity:.2}
.cv-impact .cv-imp-profile{font-size:10.5px;line-height:1.6;color:#222}
.cv-impact .cv-imp-exp{padding:6px 10px;background:#f8f8ff!important;border-radius:4px;border-left:3px solid ` + color + `!important;margin-bottom:6px}
.cv-impact .cv-imp-role{font-weight:700;font-size:11px}
.cv-impact .cv-imp-co{font-size:9.5px;color:#555}
.cv-impact .cv-imp-dates{font-size:9px;color:#888;margin-bottom:2px}
.cv-impact .cv-imp-duties{font-size:9.5px;color:#333;line-height:1.5}
.cv-impact .cv-imp-skill{display:inline-flex;align-items:center;gap:3px;background:#fff!important;border:1px solid #e0e0e0;color:#222;padding:3px 8px;border-radius:100px;font-size:9px;font-weight:600;margin:2px 3px 0 0}
.cv-impact .cv-imp-skill::before{content:'';width:5px;height:5px;border-radius:50%;background:` + color + `!important;flex-shrink:0}
.cv-impact .cv-imp-lang{font-size:10px;margin-bottom:4px;color:#333}
.cv-impact .cv-imp-edu{margin-bottom:6px}
.cv-impact .cv-imp-edu-title{font-weight:700;font-size:10px}
.cv-impact .cv-imp-edu-inst{font-size:9.5px;color:#666}
.cv-impact .cv-imp-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
</style>
</head>
<body>
${cvHTML}
<script>
(function(){
  function doPrint(){ window.focus(); window.print(); }
  if(document.fonts && document.fonts.ready){
    document.fonts.ready.then(function(){ setTimeout(doPrint, 700); });
  } else {
    window.addEventListener('load', function(){ setTimeout(doPrint, 900); });
  }
})();
<\/script>
</body>
</html>`;

  try {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const win  = window.open(url, '_blank');
    if (!win) { _printViaIframe(html); }
    else { setTimeout(() => URL.revokeObjectURL(url), 90000); }
  } catch(e) { _printViaIframe(html); }
}

function _printViaIframe(html) {
  /* Hidden iframe fallback — works even when popups are blocked */
  let iframe = document.getElementById('_zowl_print_frame');
  if (iframe) iframe.remove();
  iframe = document.createElement('iframe');
  iframe.id = '_zowl_print_frame';
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:210mm;height:297mm;border:none;opacity:0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  iframe.contentWindow.document.fonts.ready.then(() => {
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }, 400);
  });
}


// ====== COMPATIBILITY SCORE ENGINE ======
function computeScore() {
  const desc = (state.jobDescription || '').toLowerCase();
  const title = (state.jobTitle || '').toLowerCase();

  const scores = {
    perfil:      { label: 'Perfil profesional',   peso: 25, val: 0, tip: '' },
    experiencia: { label: 'Experiencia laboral',  peso: 25, val: 0, tip: '' },
    habilidades: { label: 'Habilidades clave',    peso: 20, val: 0, tip: '' },
    educacion:   { label: 'Formación académica',  peso: 15, val: 0, tip: '' },
    contacto:    { label: 'Datos de contacto',    peso: 10, val: 0, tip: '' },
    idiomas:     { label: 'Idiomas requeridos',   peso: 5,  val: 0, tip: '' }
  };

  // Perfil — base mínima 80% si perfil existe y tiene keywords de la oferta
  const profile = (state.finalProfile || '').toLowerCase();
  const wordCount = profile.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount >= 30) {
    const kwMatches = (state.jobKeywords || []).filter(kw => profile.includes(kw.toLowerCase())).length;
    const titleMatchBonus = (state.jobTitle || '').toLowerCase().split(/\s+/).filter(w => w.length > 3 && profile.includes(w)).length;
    // Base 80 + bonus por keywords de oferta (máx +18)
    const bonus = Math.min(18, (kwMatches + titleMatchBonus) * 4);
    scores.perfil.val = Math.min(100, 80 + bonus);
    scores.perfil.tip = kwMatches >= 2
      ? `Excelente — tu perfil incluye ${kwMatches} términos clave de la oferta. Esto mejora tu visibilidad en filtros ATS.`
      : 'Tu perfil está bien redactado. Verifica que incluya el nombre del cargo y tus competencias clave.';
  } else if (wordCount > 0) {
    scores.perfil.val = 55;
    scores.perfil.tip = 'Tu perfil está muy corto. Regresa al paso 3 y usa el generador para obtener un perfil completo.';
  } else {
    scores.perfil.val = 0;
    scores.perfil.tip = 'No tienes perfil profesional. Regresa al paso 3 y genéralo — es el elemento más leído por reclutadores.';
  }

  // Experiencia
  const exps = state.experiences || [];
  if (exps.length === 0) {
    scores.experiencia.val = 10;
    scores.experiencia.tip = 'Sin experiencia registrada. Si tienes algo, aunque sea prácticas, inclúyela.';
  } else {
    const expYears = state.profileData?.expYears || '';
    const titleWords = title.split(' ').filter(w => w.length > 3);
    const roleMatch = exps.some(e => titleWords.some(w => (e.role||'').toLowerCase().includes(w)));
    const hasDuties = exps.filter(e => e.duties && e.duties.length > 20).length;
    let ev = 40 + (exps.length > 1 ? 15 : 0) + (roleMatch ? 25 : 0) + (hasDuties > 0 ? 20 : 0);
    scores.experiencia.val = Math.min(100, ev);
    scores.experiencia.tip = roleMatch
      ? 'Tus cargos anteriores son relevantes para esta oferta.'
      : 'Tus cargos no parecen directamente relacionados. Asegúrate de resaltar funciones similares.';
  }

  // Habilidades
  const skills = state.selectedSkills || [];
  if (skills.length === 0) {
    scores.habilidades.val = 5;
    scores.habilidades.tip = 'Sin habilidades registradas. Regresa al paso 6 y agrega al menos 5.';
  } else {
    const kwMatches = (state.jobKeywords || []).filter(kw => skills.some(s => s.toLowerCase().includes(kw.toLowerCase()))).length;
    const skillScore = Math.min(100, 30 + skills.length * 5 + kwMatches * 10);
    scores.habilidades.val = skillScore;
    scores.habilidades.tip = kwMatches >= 3
      ? `Tienes ${kwMatches} habilidades que coinciden exactamente con la oferta.`
      : `Agrega más habilidades técnicas mencionadas en la oferta para subir tu score.`;
  }

  // Educación
  const edus = state.education || [];
  const needsPro = desc.includes('profesional') || desc.includes('licenciado') || desc.includes('ingeniero') || desc.includes('universitario');
  const needsMaster = desc.includes('maestría') || desc.includes('posgrado') || desc.includes('especialización');
  if (edus.length === 0) {
    scores.educacion.val = 20;
    scores.educacion.tip = 'Sin formación registrada. El reclutador espera ver esto.';
  } else {
    const highestEdu = edus.find(e => ['Universitario','Especialización','Maestría','Doctorado'].includes(e.level));
    let eduScore = 50 + (edus.length > 1 ? 15 : 0);
    if (needsMaster && highestEdu?.level === 'Maestría') eduScore = 100;
    else if (needsPro && highestEdu) eduScore = 85;
    else if (!needsPro && edus.length > 0) eduScore = 75;
    scores.educacion.val = Math.min(100, eduScore);
    scores.educacion.tip = highestEdu ? `Tu nivel educativo cumple con lo solicitado.` : 'Verifica que tu nivel educativo cumple con los requisitos de la oferta.';
  }

  // Contacto
  const p = state.personal || {};
  const hasContact = [p.fullname, p.phone, p.email, p.city].filter(Boolean).length;
  scores.contacto.val = hasContact * 25;
  scores.contacto.tip = hasContact === 4
    ? 'Datos de contacto completos. El reclutador puede comunicarse fácilmente.'
    : `Faltan datos de contacto. Completa: ${[!p.fullname && 'nombre', !p.phone && 'teléfono', !p.email && 'correo', !p.city && 'ciudad'].filter(Boolean).join(', ')}.`;

  // Idiomas
  const langs = state.languages || [];
  const needsEnglish = desc.includes('inglés') || desc.includes('english') || desc.includes('bilingüe') || desc.includes('bilingual');
  const hasEnglish = langs.some(l => l.name === 'Inglés');
  if (!needsEnglish) {
    scores.idiomas.val = 80;
    scores.idiomas.tip = 'La oferta no exige idioma específico.';
  } else if (hasEnglish) {
    const engLevel = langs.find(l => l.name === 'Inglés')?.level || '';
    scores.idiomas.val = ['Avanzado','Nativo'].includes(engLevel) ? 100 : 60;
    scores.idiomas.tip = ['Avanzado','Nativo'].includes(engLevel)
      ? 'Tu nivel de inglés es competitivo para esta oferta.'
      : 'La oferta puede requerir inglés avanzado. Verifica el nivel exigido.';
  } else {
    scores.idiomas.val = 10;
    scores.idiomas.tip = 'La oferta requiere inglés pero no lo registraste. Regresa al paso 6 y agrégalo.';
  }

  // Total ponderado
  const total = Object.values(scores).reduce((acc, s) => acc + (s.val * s.peso / 100), 0);

  return { scores, total: Math.round(total) };
}

function getScoreColor(val) {
  if (val >= 80) return '#00C896';
  if (val >= 60) return '#FFB020';
  if (val >= 40) return '#FF8C42';
  return '#FF4758';
}

function getScoreLabel(total) {
  if (total >= 85) return { emoji: '', label: 'Excelente match', desc: 'Tu perfil encaja muy bien con esta oferta. Alta probabilidad de ser contactado.' };
  if (total >= 70) return { emoji: '', label: 'Buen perfil', desc: 'Tienes una base sólida. Pequeños ajustes pueden llevarte al tope.' };
  if (total >= 50) return { emoji: '', label: 'Perfil en desarrollo', desc: 'Hay áreas clave que mejorar antes de enviar. Sigue las recomendaciones.' };
  return { emoji: '', label: 'Perfil incompleto', desc: 'Completa las secciones pendientes para mejorar tus probabilidades.' };
}

function renderCompatibilityPanel() {
  const { scores, total } = computeScore();
  const scoreInfo = getScoreLabel(total);
  const container = document.getElementById('compatibility-panel');
  if (!container) return;

  const circumference = 2 * Math.PI * 42;
  const dashOffset = circumference - (total / 100) * circumference;
  const totalColor = getScoreColor(total);

  container.innerHTML = `
    <div class="compat-header">
      <div class="compat-title">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
        Compatibilidad con la oferta
      </div>
      <div class="compat-gauge">
        <svg width="100" height="100" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="10"/>
          <circle cx="50" cy="50" r="42" fill="none" stroke="${totalColor}" stroke-width="10"
            stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}"
            stroke-linecap="round" transform="rotate(-90 50 50)"
            style="transition: stroke-dashoffset 1s ease, stroke 0.5s ease"/>
          <text x="50" y="46" text-anchor="middle" fill="white" font-size="20" font-weight="800" font-family="Syne,sans-serif">${total}%</text>
          <text x="50" y="60" text-anchor="middle" fill="rgba(255,255,255,0.5)" font-size="8" font-family="Syne,sans-serif">MATCH</text>
        </svg>
        <div class="compat-label-wrap">
          <div class="compat-score-label" style="color:${totalColor}">${scoreInfo.label}</div>
          <div class="compat-score-desc">${scoreInfo.desc}</div>
        </div>
      </div>
    </div>
    <div class="compat-bars">
      ${Object.entries(scores).map(([key, s]) => `
        <div class="compat-row">
          <div class="compat-row-top">
            <span class="compat-row-label">${s.label}</span>
            <span class="compat-row-pct" style="color:${getScoreColor(s.val)}">${s.val}%</span>
          </div>
          <div class="compat-bar-track">
            <div class="compat-bar-fill" style="width:${s.val}%;background:${getScoreColor(s.val)}"></div>
          </div>
          <div class="compat-row-tip">${s.tip}</div>
        </div>
      `).join('')}
    </div>
  `;
}

// ====== FREE NAVIGATION — Save state on every "back" or step click ======
function saveCurrentStepState() {
  syncStateFromFields();
  saveToStorage();
}

function goToStep(id) {
  saveCurrentStepState();
  showScreen(id);
  if (id === 'design') { renderDesignPreview(); initDesignSection(); }
  if (id === 'export') { renderFinalCV(); renderFinalTips(); renderCompatibilityPanel(); }
  if (id === 'experience') {
    renderExpAdvice();
    if (state.experiences.length > 0) restoreExperiences();
    else if (document.querySelectorAll('#exp-list .exp-entry').length === 0) addExperience();
  }
  if (id === 'education') {
    renderEduAdvice();
    if (state.education.length > 0) restoreEducation();
    else if (document.querySelectorAll('#edu-list .exp-entry').length === 0) addEducation();
  }
  if (id === 'skills') renderSkillsSection();
  if (id === 'profile-result' && (state.profileA || state.profileB)) {
    document.getElementById('profile-text-A').textContent = state.profileA || '';
    document.getElementById('profile-text-B').textContent = state.profileB || '';
    const customEl = document.getElementById('profile-custom');
    if (customEl && state.finalProfile && state.finalProfile !== state.profileA && state.finalProfile !== state.profileB) {
      customEl.value = state.finalProfile;
    }
    selectProfile(state.selectedProfile);
  }
  if (id === 'vacancy') {
    const jt = document.getElementById('job-title');
    if (jt && state.jobTitle) jt.value = state.jobTitle;
    const jc = document.getElementById('job-company');
    if (jc && state.jobCompany) jc.value = state.jobCompany;
    const jd = document.getElementById('job-description');
    if (jd && state.jobDescription) jd.value = state.jobDescription;
  }
  if (id === 'personal') fillPersonalFields();
}
function startNewWithSaved() {
  state.jobTitle = '';
  state.jobCompany = '';
  state.jobDescription = '';
  state.jobKeywords = [];
  state.finalProfile = '';
  state.profileA = '';
  state.profileB = '';
  document.getElementById('job-title').value = '';
  document.getElementById('job-company').value = '';
  document.getElementById('job-description').value = '';
  showScreen('vacancy');
}

// ====== STORAGE ======
function saveToStorage() {
  try {
    const data = {
      personal: state.personal,
      profileData: state.profileData,
      experiences: state.experiences,
      education: state.education,
      selectedSkills: state.selectedSkills,
      languages: state.languages,
      design: state.design
    };
    localStorage.setItem('zowl_hv_data', JSON.stringify(data));
  } catch(e) { /* silently fail */ }
}

// ====== HELP MODALS ======
const HELP_CONTENT = {
  address: {
    title: '¿Qué dirección poner?',
    content: `<p>No es obligatorio poner tu dirección exacta en la hoja de vida. La mayoría de reclutadores solo necesitan saber en qué ciudad vives para evaluar la distancia al trabajo.</p>
    <p style="margin-top:10px"><strong>Recomendado:</strong> Solo escribe tu ciudad o municipio. Ej: "Bogotá D.C." o "Medellín, Antioquia"</p>
    <p style="margin-top:10px"><strong>Evita:</strong> Poner dirección exacta con número de casa o apartamento en la HV.</p>`
  },
  linkedin: {
    title: 'LinkedIn — Por qué importa',
    content: `<p>El 87% de los reclutadores revisan LinkedIn antes de contactar a un candidato. Tener un perfil actualizado puede ser la diferencia entre recibir o no la llamada.</p>
    <p style="margin-top:10px"><strong>Cómo encontrar tu URL:</strong><br>1. Ve a tu perfil de LinkedIn<br>2. Clic en "Editar perfil público y URL"<br>3. Copia la URL que comienza con linkedin.com/in/</p>
    <p style="margin-top:10px"><strong>Consejo:</strong> Personaliza tu URL de LinkedIn para que sea corta y con tu nombre.</p>`
  },
  'exp-years': {
    title: '¿Cómo contar tu experiencia?',
    content: `<p>Cuenta solo la experiencia relacionada con el cargo al que aplicas, no necesariamente toda tu vida laboral.</p>
    <p style="margin-top:10px"><strong>Recuerda incluir:</strong></p>
    <ul style="margin-top:8px;padding-left:20px;line-height:1.8">
      <li>Contratos formales</li>
      <li>Trabajo independiente / freelance</li>
      <li>Prácticas empresariales</li>
      <li>Proyectos universitarios relevantes</li>
      <li>Voluntariados en áreas relacionadas</li>
    </ul>
    <p style="margin-top:10px">Si eres recién graduado, la experiencia en proyectos académicos cuenta.</p>`
  },
  strength: {
    title: 'Tu fortaleza diferencial',
    content: `<p>Tu fortaleza diferencial es lo que te hace destacar por encima de los demás candidatos. Es la respuesta a: <em>"¿Por qué deberían contratarte a ti y no a otro?"</em></p>
    <p style="margin-top:10px"><strong>Ejemplos concretos:</strong></p>
    <ul style="margin-top:8px;padding-left:20px;line-height:1.8">
      <li>Capacidad de resolver problemas bajo presión</li>
      <li>Liderazgo natural y empatía con equipos</li>
      <li>Orientación al detalle y perfeccionismo técnico</li>
      <li>Habilidad para conectar con clientes y cerrar ventas</li>
      <li>Creatividad aplicada a soluciones de negocio</li>
    </ul>`
  },
  achievements: {
    title: 'Logros que impactan',
    content: `<p>Los logros con números tienen 40% más probabilidades de llamar la atención del reclutador. Si puedes, usa datos concretos.</p>
    <p style="margin-top:10px"><strong>Ejemplos de logros bien expresados:</strong></p>
    <ul style="margin-top:8px;padding-left:20px;line-height:1.8">
      <li>"Aumenté las ventas del territorio en un 35% en 6 meses"</li>
      <li>"Reduje el tiempo de respuesta al cliente de 48h a 12h"</li>
      <li>"Lideré un equipo de 8 personas para lanzar el producto en tiempo récord"</li>
      <li>"Desarrollé una landing page que generó 200 leads en el primer mes"</li>
    </ul>
    <p style="margin-top:10px">Si no tienes números exactos, usa aproximaciones: "Aproximadamente", "alrededor del 20%".</p>`
  },
  functions: {
    title: 'Cómo describir tus funciones',
    content: `<p>Escribe tus funciones como palabras clave o frases cortas. ZOWL HV Generator las convertirá en texto profesional y bien redactado.</p>
    <p style="margin-top:10px"><strong>En lugar de escribir:</strong><br>"Yo atendía a los clientes cuando llegaban y les ayudaba con lo que necesitaban"</p>
    <p style="margin-top:10px"><strong>Escribe simplemente:</strong><br>"atención clientes, manejo quejas, asesoría productos, cobros"</p>
    <p style="margin-top:10px"><strong>El sistema transformará eso en texto profesional automáticamente.</strong></p>
    <p style="margin-top:10px">Separa las funciones con comas o escribe cada una en una línea.</p>`
  }
};

function showHelp(topic) {
  const content = HELP_CONTENT[topic];
  if (!content) return;
  document.getElementById('modal-title').textContent = content.title;
  document.getElementById('modal-content').innerHTML = content.content;
  document.getElementById('modal-help').classList.add('open');
}

function closeHelpModal() {
  document.getElementById('modal-help').classList.remove('open');
}

function closeErrorModal() {
  document.getElementById('modal-error').classList.remove('open');
}

function closeModal(event) {
  if (event.target === event.currentTarget) {
    event.currentTarget.classList.remove('open');
  }
}

function showError(title, message) {
  document.getElementById('error-title').textContent = title;
  document.getElementById('error-message').textContent = message;
  document.getElementById('modal-error').classList.add('open');
}

// ====== LOADING ======
function showLoading() {
  document.getElementById('loading-overlay').style.display = 'flex';
}
function hideLoading() {
  document.getElementById('loading-overlay').style.display = 'none';
}

function showToast(msg) {
  const t = document.createElement('div');
  t.style.cssText = `position:fixed;bottom:30px;left:50%;transform:translateX(-50%);background:#1A2235;border:1px solid rgba(255,255,255,0.1);color:#EDF0F7;padding:12px 24px;border-radius:100px;font-size:14px;font-family:'Syne',sans-serif;font-weight:600;z-index:9999;animation:fadeSlideIn 0.3s ease;`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ====== RADIO OPTIONS INTERACTION ======
document.addEventListener('click', e => {
  const opt = e.target.closest('.radio-opt');
  if (opt) {
    opt.closest('.radio-group').querySelectorAll('.radio-opt').forEach(o => o.classList.remove('selected'));
    opt.classList.add('selected');
  }
});

// ====== INIT ======
document.addEventListener('DOMContentLoaded', () => {
  showScreen('splash');
  renderAllProgressNavs();
});