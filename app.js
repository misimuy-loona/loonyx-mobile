const STORAGE_CFG = 'loonyx_mobile_cfg_v1';
const STORAGE_CHATS = 'loonyx_mobile_chats_v1';

const DEFAULT_SYSTEM_PROMPT =
  "Conversa siempre en español natural, directo y fluido. " +
  "Evita traducciones literales del inglés, relleno o tono robótico. " +
  "Mantén coherencia narrativa, profundidad emocional y fidelidad a los personajes.";

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

let currentChatId = null;
let pendingImages = [];
let pendingTextFiles = [];
let isGenerating = false;
let economyMode = true;

window.addEventListener('DOMContentLoaded', () => {
  const cfg = getConfig();
  if (cfg.model) document.getElementById('model-select').value = cfg.model;
  economyMode = cfg.economy_mode !== false;
  updateEconomyButton();
  initApp();
});

function getConfig() {
  const base = {
    api_key: '',
    model: 'dealignai/GLM-5.3-Flash-UNCENSORED-TEE',
    custom_model: '',
    temperature: 0.7,
    system_prompt: DEFAULT_SYSTEM_PROMPT,
    economy_mode: true,
    max_history: 10
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_CFG) || '{}');
    return { ...base, ...saved };
  } catch {
    return base;
  }
}

function saveConfigObj(partial) {
  const next = { ...getConfig(), ...partial };
  localStorage.setItem(STORAGE_CFG, JSON.stringify(next));
}

function getAllChats() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_CHATS) || '[]');
    return arr.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  } catch {
    return [];
  }
}

function saveAllChats(chats) {
  localStorage.setItem(STORAGE_CHATS, JSON.stringify(chats));
}

function toggleSidebar(forceState) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  const open = typeof forceState === 'boolean' ? forceState : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  bd.classList.toggle('show', open);
}

function updateEconomyButton() {
  const btn = document.getElementById('economy-btn');
  btn.innerText = economyMode ? '⚡ AHORRO' : '🔥 FULL';
  btn.className = economyMode ? 'eco-btn active' : 'eco-btn off';
}

function toggleEconomy() {
  economyMode = !economyMode;
  updateEconomyButton();
  saveConfigObj({ economy_mode: economyMode });
}

function initApp() {
  let chats = getAllChats();
  if (chats.length === 0) {
    const chat = createChatObj();
    chats = [chat];
    saveAllChats(chats);
  }
  currentChatId = chats[0].id;
  renderSidebar(chats);
  renderMessages(chats[0].messages || []);
}

function createChatObj() {
  return {
    id: Math.random().toString(36).substring(2, 10),
    title: 'Nueva historia',
    updated: new Date().toISOString(),
    messages: []
  };
}

function renderSidebar(chats) {
  const list = document.getElementById('chat-list');
  list.innerHTML = '';
  chats.forEach(c => {
    const div = document.createElement('div');
    div.className = 'chat-item' + (c.id === currentChatId ? ' active' : '');
    div.innerHTML = `<span class="chat-title" onclick="openChat('${c.id}')">${escapeHtml(c.title)}</span>
                     <button class="del-btn" onclick="deleteChat('${c.id}')">✕</button>`;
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
  toggleSidebar(false);
}

function openChat(id) {
  if (isGenerating) return;
  currentChatId = id;
  const chats = getAllChats();
  const found = chats.find(c => c.id === id);
  renderMessages(found ? found.messages : []);
  renderSidebar(chats);
  toggleSidebar(false);
}

function deleteChat(id) {
  if (isGenerating) return;
  let chats = getAllChats().filter(c => c.id !== id);
  saveAllChats(chats);
  if (currentChatId === id) {
    initApp();
  } else {
    renderSidebar(chats);
  }
}

function renderMessages(msgs) {
  const box = document.getElementById('messages');
  box.innerHTML = '';
  if (!msgs || msgs.length === 0) {
    box.innerHTML = `
      <div class="empty-hero" id="hero-banner">
        <h1>LOONYX MOBILE</h1>
        <p>[ ENLACE NEURAL PORTÁTIL ACTIVO ]</p>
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
  let html = thinking ? `<details class="thinking"><summary>// NEURAL TRACE</summary><div style="margin-top:6px;">${escapeHtml(thinking)}</div></details>` : '';
  if (content) html += `<div class="content">${escapeHtml(content)}</div>`;

  if (images && images.length > 0) {
    html += `<div class="msg-gallery">`;
    images.forEach(src => { html += `<img src="${src}">`; });
    html += `</div>`;
  }

  div.innerHTML = html;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function compressImage(file, maxSide = 1280, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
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
  if (!window.pdfjsLib) return '[Librería PDF no cargada. Verifica tu conexión a internet.]';
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map(item => item.str);
    const pageTxt = strings.join(' ').replace(/\s+/g, ' ').trim();
    if (pageTxt) pages.push(`[Página ${i}]\n${pageTxt}`);
  }
  return pages.join('\n\n') || '[El PDF no contiene texto seleccionable]';
}

async function extractDocxText(file) {
  if (!window.JSZip) return '[Librería DOCX no cargada. Verifica tu conexión a internet.]';
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const xmlFile = zip.file('word/document.xml');
  if (!xmlFile) return '[Documento Word inválido o vacío]';
  const xmlText = await xmlFile.async('text');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'))
    .map(p => Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join(''))
    .filter(line => line.trim().length > 0);
  return paragraphs.join('\n') || '[El documento Word está vacío]';
}

async function addFileItem(file) {
  if (!file) return;
  const statusEl = document.getElementById('status');
  const lower = file.name.toLowerCase();

  try {
    if (file.type.startsWith('image/')) {
      const compressed = await compressImage(file);
      pendingImages.push(compressed);
      renderPreviewBar();
    } else if (lower.endsWith('.pdf')) {
      statusEl.innerText = 'LEYENDO PDF...';
      const txt = await extractPdfText(file);
      pendingTextFiles.push({ name: file.name, content: txt });
      renderPreviewBar();
      statusEl.innerText = 'READY';
    } else if (lower.endsWith('.docx')) {
      statusEl.innerText = 'LEYENDO DOCX...';
      const txt = await extractDocxText(file);
      pendingTextFiles.push({ name: file.name, content: txt });
      renderPreviewBar();
      statusEl.innerText = 'READY';
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        pendingTextFiles.push({ name: file.name, content: reader.result });
        renderPreviewBar();
      };
      reader.readAsText(file);
    }
  } catch (err) {
    statusEl.innerText = 'ERR';
    alert('Error al leer ' + file.name + ': ' + err.message);
  }
}

function handleFiles(e) {
  Array.from(e.target.files || []).forEach(addFileItem);
  e.target.value = '';
}

function removePendingImage(idx) { pendingImages.splice(idx, 1); renderPreviewBar(); }
function removePendingText(idx) { pendingTextFiles.splice(idx, 1); renderPreviewBar(); }

function renderPreviewBar() {
  const bar = document.getElementById('preview-bar');
  if (pendingImages.length === 0 && pendingTextFiles.length === 0) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }
  bar.style.display = 'flex';
  let html = '';
  pendingImages.forEach((src, i) => {
    html += `<div class="preview-chip"><img src="${src}"><button class="chip-del" onclick="removePendingImage(${i})">✕</button></div>`;
  });
  pendingTextFiles.forEach((f, i) => {
    html += `<div class="file-chip"><span>📄 ${escapeHtml(f.name)}</span><button class="chip-del" onclick="removePendingText(${i})">✕</button></div>`;
  });
  bar.innerHTML = html;
}

function clearAttachments() {
  pendingImages = [];
  pendingTextFiles = [];
  document.getElementById('file-input').value = '';
  renderPreviewBar();
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) {
    e.preventDefault();
    sendMessage();
  }
}

function splitThink(thinking, content) {
  if (content.includes('<think>')) {
    const parts = content.split('</think>', 2);
    thinking += parts[0].replace('<think>', '');
    content = parts.length > 1 ? parts[1] : '';
  }
  return [thinking, content];
}

async function sendMessage() {
  if (isGenerating) return;
  const cfg = getConfig();
  if (!cfg.api_key) {
    openSettings();
    return;
  }

  const input = document.getElementById('prompt');
  const text = input.value.trim();
  if (!text && pendingImages.length === 0 && pendingTextFiles.length === 0) return;

  const imgsToSend = [...pendingImages];
  const filesToSend = [...pendingTextFiles];
  const eco = cfg.economy_mode !== false;
  const maxDocChars = eco ? 14000 : 45000;

  let fullUserText = text;
  if (filesToSend.length > 0) {
    const block = filesToSend.map(f => {
      let body = f.content || '';
      if (body.length > maxDocChars) {
        body = body.slice(0, maxDocChars) + `\n\n... [Texto recortado a ${maxDocChars} caracteres por Modo Ahorro]`;
      }
      return `--- DOCUMENTO: ${f.name} ---\n${body}\n--- FIN ${f.name} ---`;
    }).join('\n\n');
    fullUserText = text ? `${text}\n\n${block}` : block;
  }

  let displayMsg = text;
  if (filesToSend.length > 0) {
    const badges = filesToSend.map(f => `[📄 ${f.name}]`).join(' ');
    displayMsg = displayMsg ? `${displayMsg}\n${badges}` : badges;
  }

  input.value = '';
  clearAttachments();

  const chats = getAllChats();
  const chat = chats.find(c => c.id === currentChatId);
  if (!chat) return;

  if (chat.messages.length === 0) {
    const src = text || (filesToSend[0] ? filesToSend[0].name : 'Multimedia');
    chat.title = src.slice(0, 30) + (src.length > 30 ? '...' : '');
  }

  chat.messages.push({ role: 'user', content: fullUserText, images: imgsToSend });
  chat.updated = new Date().toISOString();
  saveAllChats(chats);
  renderSidebar(chats);

  appendMessageDOM('user', displayMsg, '', imgsToSend);
  appendMessageDOM('assistant', '...', '', []);

  isGenerating = true;
  document.getElementById('status').innerText = 'ACTIVE';

  const apiMessages = [];
  if (cfg.system_prompt) apiMessages.push({ role: 'system', content: cfg.system_prompt });

  const maxHist = parseInt(cfg.max_history, 10) || 10;
  const slice = eco ? chat.messages.slice(-maxHist) : chat.messages;

  slice.forEach((m, idx) => {
    const isLast = idx === slice.length - 1;
    const imgs = m.images || [];
    if (imgs.length > 0 && (isLast || !eco)) {
      const parts = m.content ? [{ type: 'text', text: m.content }] : [];
      imgs.forEach(url => parts.push({ type: 'image_url', image_url: { url } }));
      apiMessages.push({ role: m.role, content: parts });
    } else {
      const fb = imgs.length > 0 ? `[${imgs.length} imagen(es) adjunta(s) anteriormente]` : '';
      const txt = m.content ? `${m.content} ${fb}`.trim() : fb;
      apiMessages.push({ role: m.role, content: txt });
    }
  });

  const model = cfg.custom_model || cfg.model || 'dealignai/GLM-5.3-Flash-UNCENSORED-TEE';
  let fullContent = '';
  let fullThinking = '';

  try {
    const res = await fetch('https://llm.chutes.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.api_key}`,
        'Content-Type': 'application/json'
      },      
      body: JSON.stringify({
        model,
        messages: apiMessages,
        temperature: cfg.temperature ?? 0.7,
        max_tokens: eco ? 8192 : 16384,
        reasoning_effort: 'low',
        stream: true
      })
    });

    if (!res.ok) {
      const errTxt = await res.text();
      updateStream('', `Error HTTP ${res.status}: ${errTxt}`);
      finishStream('ERR');
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data: ')) continue;
        const dataStr = line.slice(6).trim();
        if (dataStr === '[DONE]') break;
        try {
          const delta = JSON.parse(dataStr).choices[0].delta || {};
          fullThinking += delta.reasoning_content || '';
          fullContent += delta.content || '';
          const [t, c] = splitThink(fullThinking, fullContent);
          updateStream(t, c);
        } catch {}
      }
    }

    const [finalThink, finalText] = splitThink(fullThinking, fullContent);
    const updatedChats = getAllChats();
    const target = updatedChats.find(c => c.id === currentChatId);
    if (target) {
      target.messages.push({ role: 'assistant', content: finalText.trim(), thinking: finalThink });
      target.updated = new Date().toISOString();
      saveAllChats(updatedChats);
    }
    finishStream('READY');
  } catch (err) {
    updateStream('', `Error de red: ${err.message}`);
    finishStream('ERR');
  }
}

function updateStream(thinking, content) {
  const box = document.getElementById('messages');
  const last = box.lastElementChild;
  if (!last || !last.classList.contains('assistant')) return;
  let html = thinking ? `<details class="thinking" open><summary>// NEURAL TRACE</summary><div style="margin-top:6px;">${escapeHtml(thinking)}</div></details>` : '';
  html += `<div class="content">${escapeHtml(content)}</div>`;
  last.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

function finishStream(st) {
  isGenerating = false;
  document.getElementById('status').innerText = st;
}

function openSettings() {
  const cfg = getConfig();
  document.getElementById('cfg-key').value = cfg.api_key || '';
  document.getElementById('cfg-custom-model').value = cfg.custom_model || '';
  document.getElementById('cfg-temp').value = cfg.temperature ?? 0.7;
  document.getElementById('cfg-max-hist').value = cfg.max_history ?? 10;
  document.getElementById('cfg-sys').value = cfg.system_prompt || '';
  document.getElementById('modal').style.display = 'flex';
}
function closeSettings() { document.getElementById('modal').style.display = 'none'; }

function saveSettings() {
  saveConfigObj({
    api_key: document.getElementById('cfg-key').value.trim(),
    model: document.getElementById('model-select').value,
    custom_model: document.getElementById('cfg-custom-model').value.trim(),
    temperature: parseFloat(document.getElementById('cfg-temp').value) || 0.7,
    max_history: parseInt(document.getElementById('cfg-max-hist').value, 10) || 10,
    system_prompt: document.getElementById('cfg-sys').value
  });
  closeSettings();
}

function saveModel() {
  saveConfigObj({ model: document.getElementById('model-select').value });
}

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
