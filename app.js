const STORAGE_CFG = 'loonyx_web_cfg_v1';
const STORAGE_CHATS = 'loonyx_web_chats_v1';
const STORAGE_RP_CARDS = 'loonyx_web_rp_v1';

const DIRECT_SEND_LIMIT = 28000;

const DEFAULT_SYSTEM_PROMPT =
  'Responde siempre en español natural, claro, directo y útil. ' +
  'Mantén coherencia contextual, rigor técnico cuando corresponda y evita relleno innecesario.';

const ROLEPLAY_ENGINE_DIRECTIVE = `Eres un motor de narrativa interactiva y roleplay colaborativo.

=== REGLAS ===
1. INMERSIÓN: Mantén el tono y la coherencia del escenario definido en la ficha.
2. FORMATO: Describe acciones y entorno en *asteriscos* en tercera persona; usa diálogos directos.
3. RESPETO AL TURNO: Controla únicamente al entorno y a los personajes secundarios, nunca decidas las acciones del usuario.
4. CONTINUIDAD: Respeta estrictamente la MEMORIA DE CONTINUIDAD si está presente.`;

const MEMORY_SUMMARIZER_PROMPT = `Eres un módulo de compresión de memoria. Actualiza una BITÁCORA COMPACTA EN ESPAÑOL (máximo 180 palabras) con estas 4 secciones:
- CONTEXTO Y UBICACIÓN:
- ESTADO ACTUAL:
- OBJETOS Y ACCIONES EN CURSO:
- HECHOS Y DECISIONES CLAVE:
Responde únicamente con las 4 viñetas.`;

const DEFAULT_RP_CARDS = [
  {
    id: 'rp_scifi_station',
    title: 'Estación Orbital — Misterio Sci-Fi',
    userPersona: 'Ingeniero de sistemas en turno de guardia',
    lore: 'Estación orbital de investigación en órbita baja. Una anomalía de energía ha apagado los sensores del sector de comunicaciones. El objetivo es diagnosticar el fallo y coordinar con la IA de a bordo.'
  },
  {
    id: 'rp_writing_coach',
    title: 'Simulador de Entrevista / Diálogo',
    userPersona: 'Participante',
    lore: 'Escenario flexible para practicar entrevistas técnicas, debates o escritura creativa por turnos. Adapta el tono a la primera indicación del usuario.'
  },
  {
    id: 'rp_sandbox',
    title: 'Sandbox Narrativo Libre',
    userPersona: 'Protagonista',
    lore: 'Escenario abierto. Adapta el mundo, el género y el ritmo narrativo a la primera acción o instrucción del usuario.'
  }
];

gemini: {
    label: 'GOOGLE AI STUDIO API KEY',
    placeholderKey: 'AIzaSy...',
    defaultModel: 'gemini-helium',
    models: [
      { id: 'gemini-helium', name: 'Gemini Helium' },
      { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
      { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
      { id: 'gemini-4-argon', name: 'Gemini 4 Argon' },
      { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon' },
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' }
    ]
  },
  openrouter: {
    label: 'OPENROUTER API KEY',
    placeholderKey: 'sk-or-v1-...',
    defaultModel: 'google/gemini-2.5-flash',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    models: [
      { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini' },
      { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet' },
      { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B' }
    ]
  },
  custom: {
    label: 'API KEY CUSTOM',
    placeholderKey: 'sk-...',
    defaultModel: 'local-model',
    models: [{ id: 'local-model', name: 'Modelo por defecto' }]
  }
};

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

let currentChatId = null;
let pendingImages = [];
let pendingTextFiles = [];
let isGenerating = false;
let economyMode = true;
let webSearchEnabled = false;
let sidebarQuery = '';

window.addEventListener('DOMContentLoaded', () => {
  const cfg = getConfig();
  populateTopModelSelect(cfg.active_provider);
  document.getElementById('thinking-select').value = cfg.thinking_level || 'medium';
  economyMode = cfg.economy_mode !== false;
  updateEconomyButton();
  initRoleplayUI();
  initApp();
});

function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
}

function getDefaultConfig() {
  return {
    active_provider: 'gemini',
    thinking_level: 'medium',
    temperature: 0.75,
    system_prompt: DEFAULT_SYSTEM_PROMPT,
    economy_mode: true,
    max_history: 14,
    rp_enabled: false,
    rp_active_card: 'rp_scifi_station',
    profiles: {
      gemini: { api_key: '', model: PROVIDERS.gemini.defaultModel, custom_model: '', custom_url: '' },
      openrouter: { api_key: '', model: PROVIDERS.openrouter.defaultModel, custom_model: '', custom_url: PROVIDERS.openrouter.endpoint },
      custom: { api_key: '', model: PROVIDERS.custom.defaultModel, custom_model: '', custom_url: '' }
    }
  };
}

function getConfig() {
  const base = getDefaultConfig();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_CFG) || '{}');
    return {
      ...base,
      ...saved,
      profiles: {
        gemini: { ...base.profiles.gemini, ...(saved.profiles?.gemini || {}) },
        openrouter: { ...base.profiles.openrouter, ...(saved.profiles?.openrouter || {}) },
        custom: { ...base.profiles.custom, ...(saved.profiles?.custom || {}) }
      }
    };
  } catch {
    return base;
  }
}

function saveConfigObj(next) {
  localStorage.setItem(STORAGE_CFG, JSON.stringify(next));
}

function saveThinkingLevel() {
  const cfg = getConfig();
  cfg.thinking_level = document.getElementById('thinking-select').value;
  saveConfigObj(cfg);
}

function toggleWebSearch() {
  webSearchEnabled = !webSearchEnabled;
  document.getElementById('web-search-btn').classList.toggle('active', webSearchEnabled);
}

function setStatus(state) {
  const el = document.getElementById('status');
  if (!el) return;
  el.className = 'status-dot' + (state === 'BUSY' ? ' busy' : state === 'ERR' ? ' err' : '');
  el.title = state;
}

function populateTopModelSelect(providerId) {
  const cfg = getConfig();
  const meta = PROVIDERS[providerId] || PROVIDERS.gemini;
  const profile = cfg.profiles[providerId] || meta;
  const select = document.getElementById('model-select');
  select.innerHTML = '';

  meta.models.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.name;
    select.appendChild(opt);
  });

  if (profile.custom_model) {
    const opt = document.createElement('option');
    opt.value = profile.custom_model;
    opt.textContent = `★ ${profile.custom_model}`;
    select.appendChild(opt);
    select.value = profile.custom_model;
  } else {
    select.value = meta.models.some(m => m.id === profile.model) ? profile.model : meta.defaultModel;
  }
}

function toggleSidebar(forceState) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  const open = typeof forceState === 'boolean' ? forceState : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  bd.classList.toggle('show', open);
}

function filterSidebar() {
  sidebarQuery = (document.getElementById('chat-search').value || '').trim().toLowerCase();
  renderSidebar(getAllChats());
}

function updateEconomyButton() {
  document.getElementById('economy-btn').classList.toggle('active', economyMode);
}

function toggleEconomy() {
  economyMode = !economyMode;
  updateEconomyButton();
  const cfg = getConfig();
  cfg.economy_mode = economyMode;
  saveConfigObj(cfg);
}

// === MEMORIA RODANTE (COMPACTACIÓN DE CONTEXTO) ===
function getCurrentChat() {
  return getAllChats().find(c => c.id === currentChatId) || null;
}

function updateMemoryBadgeIndicator() {
  const btn = document.getElementById('memory-btn');
  if (!btn) return;
  const chat = getCurrentChat();
  btn.classList.toggle('active', Boolean(chat?.rollingMemory && chat.rollingMemory.trim()));
}

function openMemoryModal() {
  const chat = getCurrentChat();
  document.getElementById('memory-editor-text').value = chat?.rollingMemory || '';
  document.getElementById('memory-modal').style.display = 'flex';
}

function closeMemoryModal() {
  document.getElementById('memory-modal').style.display = 'none';
}

function saveMemoryManual() {
  const val = document.getElementById('memory-editor-text').value.trim();
  const chats = getAllChats();
  const chat = chats.find(c => c.id === currentChatId);
  if (chat) {
    chat.rollingMemory = val;
    saveAllChats(chats);
  }
  updateMemoryBadgeIndicator();
  renderSidebar(getAllChats());
  closeMemoryModal();
}

async function runMemoryCompressor(existingMemory, messagesBatch) {
  if (!messagesBatch?.length) return existingMemory;
  const cfg = getConfig();
  const providerId = cfg.active_provider || 'gemini';
  const profile = cfg.profiles[providerId];
  if (!profile?.api_key && providerId !== 'custom') return existingMemory;

  const transcript = messagesBatch
    .map(m => `${m.role === 'user' ? 'USUARIO' : 'IA'}: ${(m.content || '').slice(0, 1200)}`)
    .join('\n\n');

  const sumCfg = { ...cfg, temperature: 0.25, thinking_level: 'low', system_prompt: MEMORY_SUMMARIZER_PROMPT };
  const model = (profile.custom_model || profile.model || PROVIDERS[providerId].defaultModel).trim();
  const slice = [{ role: 'user', content: `MEMORIA PREVIA:\n${existingMemory || '(vacía)'}\n\nNUEVOS TURNOS:\n${transcript}`, images: [] }];

  try {
    const res = providerId === 'gemini'
      ? await streamGeminiNative(sumCfg, profile, model, slice, true, false, false)
      : await streamOpenAICompatible(sumCfg, profile, resolveEndpoint(providerId, profile), model, slice, true, false);
    return res.content.trim() || existingMemory;
  } catch {
    return existingMemory;
  }
}

async function maybeUpdateRollingMemoryForChat(chatId) {
  const cfg = getConfig();
  const maxHist = parseInt(cfg.max_history, 10) || 14;
  const chats = getAllChats();
  const chat = chats.find(c => c.id === chatId);
  if (!chat) return;

  const overflow = chat.messages.length - maxHist;
  if (overflow >= (chat.summarizedCount || 0) + 6) {
    const batch = chat.messages.slice(chat.summarizedCount || 0, overflow);
    const updatedMem = await runMemoryCompressor(chat.rollingMemory || '', batch);
    const fresh = getAllChats();
    const target = fresh.find(c => c.id === chatId);
    if (target) {
      target.rollingMemory = updatedMem;
      target.summarizedCount = overflow;
      saveAllChats(fresh);
      updateMemoryBadgeIndicator();
      renderSidebar(fresh);
    }
  }
}

async function forceRefreshMemory() {
  if (isGenerating) return;
  const chat = getCurrentChat();
  if (!chat || !chat.messages.length) return;

  isGenerating = true;
  setStatus('BUSY');
  try {
    const updated = await runMemoryCompressor(chat.rollingMemory || '', chat.messages.slice(-16));
    const chats = getAllChats();
    const target = chats.find(c => c.id === currentChatId);
    if (target) {
      target.rollingMemory = updated;
      target.summarizedCount = target.messages.length;
      saveAllChats(chats);
      document.getElementById('memory-editor-text').value = updated;
    }
    updateMemoryBadgeIndicator();
    renderSidebar(getAllChats());
    finishStream('READY');
  } catch {
    finishStream('ERR');
  }
}

// === ROLEPLAY ===
function getRpCards() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_RP_CARDS) || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {}
  localStorage.setItem(STORAGE_RP_CARDS, JSON.stringify(DEFAULT_RP_CARDS));
  return [...DEFAULT_RP_CARDS];
}

function saveRpCards(list) {
  localStorage.setItem(STORAGE_RP_CARDS, JSON.stringify(list));
}

function initRoleplayUI() {
  const cfg = getConfig();
  renderRpSelects();
  updateRoleplayButton(cfg.rp_enabled === true);
}

function renderRpSelects() {
  const cards = getRpCards();
  const activeId = getConfig().rp_active_card || cards[0]?.id;
  ['rp-active-select', 'rp-modal-select'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.innerHTML = '';
    cards.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.title;
      sel.appendChild(opt);
    });
    if (cards.some(c => c.id === activeId)) sel.value = activeId;
  });
}

function updateRoleplayButton(enabled) {
  document.getElementById('rp-toggle-btn').classList.toggle('active', enabled);
  document.getElementById('rp-banner').style.display = enabled ? 'flex' : 'none';
  document.getElementById('prompt').placeholder = enabled ? '*Escribe tu acción o diálogo...*' : 'Escribe un mensaje...';
}

function toggleRoleplayMode() {
  const cfg = getConfig();
  cfg.rp_enabled = !cfg.rp_enabled;
  saveConfigObj(cfg);
  updateRoleplayButton(cfg.rp_enabled);
}

function onSelectRpCard() {
  const cfg = getConfig();
  cfg.rp_active_card = document.getElementById('rp-active-select').value;
  saveConfigObj(cfg);
}

function openRpModal() {
  renderRpSelects();
  loadRpCardToEditor();
  document.getElementById('rp-modal').style.display = 'flex';
  toggleSidebar(false);
}

function closeRpModal() {
  document.getElementById('rp-modal').style.display = 'none';
}

function loadRpCardToEditor() {
  const card = getRpCards().find(c => c.id === document.getElementById('rp-modal-select').value);
  if (!card) return;
  document.getElementById('rp-card-title').value = card.title || '';
  document.getElementById('rp-card-user').value = card.userPersona || '';
  document.getElementById('rp-card-lore').value = card.lore || '';
}

function prepareNewRpCard() {
  document.getElementById('rp-modal-select').value = '';
  document.getElementById('rp-card-title').value = '';
  document.getElementById('rp-card-user').value = '';
  document.getElementById('rp-card-lore').value = '';
}

function saveRpCard() {
  const title = document.getElementById('rp-card-title').value.trim();
  const userPersona = document.getElementById('rp-card-user').value.trim();
  const lore = document.getElementById('rp-card-lore').value.trim();
  if (!title || !lore) return alert('Completa el título y el escenario.');

  const cards = getRpCards();
  const sel = document.getElementById('rp-modal-select').value;
  let targetId = sel;
  if (sel && cards.some(c => c.id === sel)) {
    const i = cards.findIndex(c => c.id === sel);
    cards[i] = { ...cards[i], title, userPersona, lore };
  } else {
    targetId = 'rp_' + Math.random().toString(36).substring(2, 8);
    cards.unshift({ id: targetId, title, userPersona, lore });
  }
  saveRpCards(cards);
  const cfg = getConfig();
  cfg.rp_active_card = targetId;
  cfg.rp_enabled = true;
  saveConfigObj(cfg);
  renderRpSelects();
  updateRoleplayButton(true);
  closeRpModal();
}

function deleteRpCard() {
  const id = document.getElementById('rp-modal-select').value;
  if (!id || DEFAULT_RP_CARDS.some(c => c.id === id)) return alert('Las fichas base no se pueden eliminar.');
  const cards = getRpCards().filter(c => c.id !== id);
  saveRpCards(cards);
  const cfg = getConfig();
  cfg.rp_active_card = cards[0].id;
  saveConfigObj(cfg);
  renderRpSelects();
  loadRpCardToEditor();
}

// === CHATS ===
function getAllChats() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_CHATS) || '[]')
      .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  } catch {
    return [];
  }
}

function saveAllChats(chats) {
  localStorage.setItem(STORAGE_CHATS, JSON.stringify(chats));
}

function initApp() {
  let chats = getAllChats();
  if (chats.length === 0) {
    chats = [createChatObj()];
    saveAllChats(chats);
  }
  currentChatId = chats[0].id;
  renderSidebar(chats);
  renderMessages(chats[0].messages || []);
  updateMemoryBadgeIndicator();
}

function createChatObj() {
  return {
    id: Math.random().toString(36).substring(2, 10),
    title: 'Nueva charla',
    updated: new Date().toISOString(),
    rollingMemory: '',
    summarizedCount: 0,
    messages: []
  };
}

function renderSidebar(chats) {
  const list = document.getElementById('chat-list');
  list.innerHTML = '';
  const filtered = sidebarQuery
    ? chats.filter(c => (c.title || '').toLowerCase().includes(sidebarQuery))
    : chats;

  filtered.forEach(c => {
    const div = document.createElement('div');
    div.className = 'chat-item' + (c.id === currentChatId ? ' active' : '');
    const memTag = (c.rollingMemory && c.rollingMemory.trim()) ? '🧠 ' : '';
    div.innerHTML =
      `<span class="chat-title" onclick="openChat('${c.id}')">${memTag}${escapeHtml(c.title)}</span>` +
      `<button class="del-btn" onclick="deleteChat('${c.id}')">✕</button>`;
    list.appendChild(div);
  });
}

function newChat() {
  if (isGenerating) return;
  const chats = getAllChats();
  const chat = createChatObj();
  chats.unshift(chat);
  saveAllChats(chats);
  currentChatId = chat.id;
  renderSidebar(chats);
  renderMessages([]);
  updateMemoryBadgeIndicator();
  toggleSidebar(false);
}

function openChat(id) {
  if (isGenerating) return;
  currentChatId = id;
  const found = getAllChats().find(c => c.id === id);
  renderSidebar(getAllChats());
  renderMessages(found ? found.messages : []);
  updateMemoryBadgeIndicator();
  toggleSidebar(false);
}

function deleteChat(id) {
  if (isGenerating) return;
  saveAllChats(getAllChats().filter(c => c.id !== id));
  if (currentChatId === id) initApp();
  else renderSidebar(getAllChats());
}

function formatMessageHtml(escapedText) {
  return escapedText
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>*$2*</em>');
}

function renderMessages(msgs) {
  const box = document.getElementById('messages');
  box.innerHTML = '';
  if (!msgs || msgs.length === 0) {
    box.innerHTML = `
      <div class="empty-hero" id="hero-banner">
        <img src="icon.png" alt="Loonyx" class="hero-icon">
        <h1>Loonyx AI Workspace</h1>
        <p>Cliente web minimalista para chat, narrativa interactiva (Roleplay) y compresión automática de memoria. Todo se almacena localmente en tu navegador.</p>
        <div class="hero-badges">
          <span class="hero-badge">100% Client-Side</span>
          <span class="hero-badge">Memoria Rodante</span>
          <span class="hero-badge">Streaming SSE</span>
          <span class="hero-badge">PDF / DOCX / Img</span>
        </div>
      </div>`;
    return;
  }
  msgs.forEach(m => appendMessageDOM(m.role, m.content, m.thinking, m.images || []));
  box.scrollTop = box.scrollHeight;
}

function appendMessageDOM(role, content, thinking = '', images = []) {
  const hero = document.getElementById('hero-banner');
  if (hero) hero.remove();
  const box = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  let html = thinking
    ? `<details class="thinking"><summary>Razonamiento</summary><div style="margin-top:6px;">${escapeHtml(thinking)}</div></details>`
    : '';
  if (content) html += `<div class="content">${formatMessageHtml(escapeHtml(content))}</div>`;
  if (images?.length) html += `<div class="msg-gallery">${images.map(s => `<img src="${s}">`).join('')}</div>`;
  div.innerHTML = html;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// === RESPALDOS JSON ===
function exportBackup() {
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    chats: getAllChats(),
    rpCards: getRpCards()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `loonyx-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importBackup(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (Array.isArray(parsed.chats)) saveAllChats(parsed.chats);
      if (Array.isArray(parsed.rpCards)) saveRpCards(parsed.rpCards);
      initRoleplayUI();
      initApp();
      alert('Respaldo importado correctamente.');
    } catch {
      alert('El archivo JSON no es válido.');
    }
  };
  reader.readAsText(file);
}

// === ARCHIVOS ADJUNTOS ===
function compressImage(file, maxSide = 1280, quality = 0.82) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) { height = Math.round((height * maxSide) / width); width = maxSide; }
          else { width = Math.round((width * maxSide) / height); height = maxSide; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) return '[PDF.js no cargado]';
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const txt = content.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim();
    if (txt) pages.push(`[Página ${i}]\n${txt}`);
  }
  return pages.join('\n\n') || '[PDF sin texto seleccionable]';
}

async function extractDocxText(file) {
  if (!window.JSZip) return '[JSZip no cargado]';
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file('word/document.xml')?.async('text');
  if (!xml) return '[DOCX vacío]';
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return Array.from(doc.getElementsByTagName('w:p'))
    .map(p => Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join(''))
    .filter(Boolean).join('\n');
}

async function addFileItem(file) {
  if (!file) return;
  const lower = file.name.toLowerCase();
  try {
    if (file.type.startsWith('image/')) pendingImages.push(await compressImage(file));
    else if (lower.endsWith('.pdf')) pendingTextFiles.push({ name: file.name, content: await extractPdfText(file) });
    else if (lower.endsWith('.docx')) pendingTextFiles.push({ name: file.name, content: await extractDocxText(file) });
    else pendingTextFiles.push({ name: file.name, content: await file.text() });
    renderPreviewBar();
  } catch (err) {
    alert('Error leyendo ' + file.name + ': ' + err.message);
  }
}

function handleFiles(e) { Array.from(e.target.files || []).forEach(addFileItem); e.target.value = ''; }
function removePendingImage(i) { pendingImages.splice(i, 1); renderPreviewBar(); }
function removePendingText(i) { pendingTextFiles.splice(i, 1); renderPreviewBar(); }

function renderPreviewBar() {
  const bar = document.getElementById('preview-bar');
  if (!pendingImages.length && !pendingTextFiles.length) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }
  bar.style.display = 'flex';
  let html = pendingImages.map((s, i) => `<div class="preview-chip"><img src="${s}"><button class="chip-del" onclick="removePendingImage(${i})">✕</button></div>`).join('');
  html += pendingTextFiles.map((f, i) => `<div class="file-chip"><span>📄 ${escapeHtml(f.name)}</span><button class="chip-del" onclick="removePendingText(${i})">✕</button></div>`).join('');
  bar.innerHTML = html;
}

function clearAttachments() { pendingImages = []; pendingTextFiles = []; renderPreviewBar(); }
function handleKey(e) { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) { e.preventDefault(); sendMessage(); } }

function splitThink(thinking, content) {
  if (content.includes('<think>')) {
    const parts = content.split('</think>', 2);
    thinking += parts[0].replace('<think>', '');
    content = parts.length > 1 ? parts[1] : '';
  }
  return [thinking, content];
}

function resolveEndpoint(providerId, profile) {
  if (providerId === 'openrouter') return PROVIDERS.openrouter.endpoint;
  return (profile.custom_url || '').trim();
}

// === ENVÍO DE MENSAJES ===
function buildEffectiveSystemPrompt(cfg, chat) {
  const activeCard = getRpCards().find(c => c.id === cfg.rp_active_card) || DEFAULT_RP_CARDS[0];
  let sys = cfg.rp_enabled
    ? `${ROLEPLAY_ENGINE_DIRECTIVE}\n\nROL DEL USUARIO: ${activeCard.userPersona}\nESCENARIO: ${activeCard.lore}`
    : (cfg.system_prompt || DEFAULT_SYSTEM_PROMPT);
  if (chat.rollingMemory?.trim()) {
    sys += `\n\nMEMORIA DE CONTINUIDAD:\n${chat.rollingMemory.trim()}`;
  }
  return sys;
}

async function executeChatCompletion(chat) {
  const cfg = getConfig();
  const providerId = cfg.active_provider || 'gemini';
  const profile = cfg.profiles[providerId];
  const eco = cfg.economy_mode !== false;
  const maxHist = parseInt(cfg.max_history, 10) || 14;
  const slice = eco ? chat.messages.slice(-maxHist) : chat.messages;
  const activeModel = (profile.custom_model || profile.model || PROVIDERS[providerId].defaultModel).trim();
  const effectiveCfg = { ...cfg, system_prompt: buildEffectiveSystemPrompt(cfg, chat) };

  appendMessageDOM('assistant', '...', '', []);
  isGenerating = true;
  setStatus('BUSY');

  try {
    const result = providerId === 'gemini'
      ? await streamGeminiNative(effectiveCfg, profile, activeModel, slice, eco, true, webSearchEnabled)
      : await streamOpenAICompatible(effectiveCfg, profile, resolveEndpoint(providerId, profile), activeModel, slice, eco, true);

    const updated = getAllChats();
    const target = updated.find(c => c.id === currentChatId);
    if (target) {
      target.messages.push({ role: 'assistant', content: result.content.trim(), thinking: result.thinking });
      target.updated = new Date().toISOString();
      saveAllChats(updated);
      renderMessages(target.messages);
      renderSidebar(updated);
    }
    if (webSearchEnabled) toggleWebSearch();
    finishStream('READY');
    maybeUpdateRollingMemoryForChat(currentChatId);
  } catch (err) {
    updateStream('', `Error: ${err.message}`);
    finishStream('ERR');
  }
}

async function sendMessage() {
  if (isGenerating) return;
  const cfg = getConfig();
  const profile = cfg.profiles[cfg.active_provider || 'gemini'];
  if (!profile?.api_key && cfg.active_provider !== 'custom') return openSettings();

  const input = document.getElementById('prompt');
  const text = input.value.trim();
  if (!text && !pendingImages.length && !pendingTextFiles.length) return;

  const imgs = [...pendingImages];
  const docsTxt = pendingTextFiles
    .map(f => `\n\n--- ${f.name} ---\n${(f.content || '').slice(0, DIRECT_SEND_LIMIT)}`)
    .join('');

  input.value = '';
  input.style.height = 'auto';
  clearAttachments();

  const chats = getAllChats();
  const chat = chats.find(c => c.id === currentChatId);
  if (!chat) return;
  if (chat.messages.length === 0) chat.title = (text || 'Adjunto').slice(0, 30);

  chat.messages.push({ role: 'user', content: (text + docsTxt).trim(), images: imgs });
  chat.updated = new Date().toISOString();
  saveAllChats(chats);
  renderSidebar(chats);
  appendMessageDOM('user', text || 'Adjunto', '', imgs);
  await executeChatCompletion(chat);
}

async function regenerateLast() {
  if (isGenerating) return;
  const chats = getAllChats();
  const chat = chats.find(c => c.id === currentChatId);
  if (!chat?.messages.length) return;
  if (chat.messages[chat.messages.length - 1].role === 'assistant') chat.messages.pop();
  saveAllChats(chats);
  renderMessages(chat.messages);
  await executeChatCompletion(chat);
}

// === API STREAMING ===
async function streamGeminiNative(cfg, profile, model, slice, eco, renderToChat = true, useSearch = false) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(profile.api_key.trim())}`;
  const contents = slice.map(m => {
    const parts = m.content ? [{ text: m.content }] : [];
    (m.images || []).forEach(d => {
      const match = d.match(/^data:([^;]+);base64,(.+)$/);
      if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    });
    return { role: m.role === 'assistant' ? 'model' : 'user', parts: parts.length ? parts : [{ text: ' ' }] };
  });

  const payload = {
    contents,
    generationConfig: {
      temperature: cfg.temperature ?? 0.75,
      maxOutputTokens: eco ? 4096 : 8192
    }
  };
  if (useSearch) payload.tools = [{ googleSearch: {} }];
  if (cfg.system_prompt?.trim()) payload.systemInstruction = { parts: [{ text: cfg.system_prompt.trim() }] };

  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e?.error?.message || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '', fullContent = '', fullThinking = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const raw of lines) {
      if (!raw.trim().startsWith('data: ')) continue;
      const d = raw.trim().slice(6);
      if (!d || d === '[DONE]') continue;
      try {
        const parts = JSON.parse(d)?.candidates?.[0]?.content?.parts || [];
        parts.forEach(p => { if (p.thought) fullThinking += p.text || ''; else if (p.text) fullContent += p.text; });
        if (renderToChat) updateStream(fullThinking, fullContent);
      } catch {}
    }
  }
  return { thinking: fullThinking, content: fullContent };
}

async function streamOpenAICompatible(cfg, profile, endpoint, model, slice, eco, renderToChat = true) {
  if (!endpoint) throw new Error('Falta configurar el Endpoint URL.');
  const apiMessages = cfg.system_prompt?.trim() ? [{ role: 'system', content: cfg.system_prompt.trim() }] : [];
  slice.forEach(m => {
    if (m.images?.length) {
      const parts = m.content ? [{ type: 'text', text: m.content }] : [];
      m.images.forEach(url => parts.push({ type: 'image_url', image_url: { url } }));
      apiMessages.push({ role: m.role, content: parts });
    } else {
      apiMessages.push({ role: m.role, content: m.content || '' });
    }
  });

  const headers = { 'Content-Type': 'application/json' };
  if (profile.api_key?.trim()) headers.Authorization = `Bearer ${profile.api_key.trim()}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: apiMessages,
      temperature: cfg.temperature ?? 0.75,
      max_tokens: eco ? 4096 : 8192,
      stream: true
    })
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    let msg = `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(errBody);
      msg += `: ${parsed?.error?.message || parsed?.detail || errBody.slice(0, 180)}`;
    } catch {
      if (errBody) msg += `: ${errBody.slice(0, 180)}`;
    }
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '', fullContent = '', fullThinking = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const raw of lines) {
      if (!raw.trim().startsWith('data: ')) continue;
      const d = raw.trim().slice(6);
      if (!d || d === '[DONE]') break;
      try {
        const delta = JSON.parse(d)?.choices?.[0]?.delta || {};
        fullThinking += delta.reasoning_content || '';
        fullContent += delta.content || '';
        const [t, c] = splitThink(fullThinking, fullContent);
        if (renderToChat) updateStream(t, c);
      } catch {}
    }
  }
  const [finalThink, finalText] = splitThink(fullThinking, fullContent);
  return { thinking: finalThink, content: finalText };
}

function updateStream(thinking, content) {
  const last = document.getElementById('messages').lastElementChild;
  if (!last?.classList.contains('assistant')) return;
  last.innerHTML =
    (thinking ? `<details class="thinking" open><summary>Razonamiento</summary><div style="margin-top:6px;">${escapeHtml(thinking)}</div></details>` : '') +
    `<div class="content">${formatMessageHtml(escapeHtml(content))}</div>`;
  document.getElementById('messages').scrollTop = document.getElementById('messages').scrollHeight;
}

function finishStream(st) {
  isGenerating = false;
  setStatus(st);
}

// === SETTINGS ===
function onProviderChange() {
  const cfg = getConfig();
  const id = document.getElementById('cfg-provider').value;
  const p = cfg.profiles[id];
  document.getElementById('cfg-key-label').textContent = PROVIDERS[id].label;
  document.getElementById('cfg-key').placeholder = PROVIDERS[id].placeholderKey;
  document.getElementById('cfg-key').value = p.api_key || '';
  document.getElementById('cfg-custom-model').value = p.custom_model || '';
  document.getElementById('cfg-url-wrap').style.display = id === 'custom' ? 'block' : 'none';
  document.getElementById('cfg-custom-url').value = p.custom_url || '';
}

function openSettings() {
  const cfg = getConfig();
  document.getElementById('cfg-provider').value = cfg.active_provider || 'gemini';
  document.getElementById('cfg-temp').value = cfg.temperature ?? 0.75;
  document.getElementById('cfg-max-hist').value = cfg.max_history ?? 14;
  document.getElementById('cfg-sys').value = cfg.system_prompt || '';
  onProviderChange();
  document.getElementById('modal').style.display = 'flex';
}

function closeSettings() {
  document.getElementById('modal').style.display = 'none';
}

function saveSettings() {
  const cfg = getConfig();
  const id = document.getElementById('cfg-provider').value;
  cfg.active_provider = id;
  cfg.temperature = parseFloat(document.getElementById('cfg-temp').value) || 0.75;
  cfg.max_history = parseInt(document.getElementById('cfg-max-hist').value, 10) || 14;
  cfg.system_prompt = document.getElementById('cfg-sys').value;
  cfg.profiles[id] = {
    ...cfg.profiles[id],
    api_key: document.getElementById('cfg-key').value.trim(),
    custom_model: document.getElementById('cfg-custom-model').value.trim(),
    custom_url: document.getElementById('cfg-custom-url').value.trim()
  };
  saveConfigObj(cfg);
  populateTopModelSelect(id);
  closeSettings();
}

function saveModel() {
  const cfg = getConfig();
  const id = cfg.active_provider || 'gemini';
  const selected = document.getElementById('model-select').value;
  if (selected !== cfg.profiles[id].custom_model) cfg.profiles[id].custom_model = '';
  cfg.profiles[id].model = selected;
  saveConfigObj(cfg);
}

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
