// ═══════════════════════════════════════════════════════
//  ORTA DÜNYA ZAMAN ÇİZELGESİ — SCRIPT.JS
//  • CSV'yi tarayıcıda fetch & parse eder
//  • Her iki Sheets formatını otomatik algılar
//  • TimelineJS bağımlılığı yoktur
// ═══════════════════════════════════════════════════════

// ── KARAKTER TANIMLARI ──────────────────────────────────
// Yeni karakter eklemek için sadece bu diziye satır ekle:
const CHARACTERS = [
  {
    id:       'gandalf',
    label:    '⚗ GANDALF',
    csvUrl:   'https://docs.google.com/spreadsheets/d/e/2PACX-1vQGzjiUWgPIysgNwiqwwz0jwoiHHveU7Fm9hHoHi6idqQ1tOkZCYQAFY-YBDUiZ3T6GO7S8lk3nVl6o/pub?output=csv',
    enabled:  true,
  },
  {
    id:       'general',
    label:    '📜 GENEL',
    csvUrl:   'https://docs.google.com/spreadsheets/d/e/2PACX-1vSpoKAaMjiMzLHj-b62cyxGjAZsKAsRr0DKRrLyxrn7V_KCYkaIp18-j4ACMw6mT10_3TGXuNJn52xZ/pub?output=csv',
    enabled:  true,
  },
  // ── YAKINDA eklenecek karakterler:
  // { id:'sauron',  label:'⬛ SAURON',  csvUrl:'...', enabled:false },
  // { id:'aragorn', label:'⚔ ARAGORN', csvUrl:'...', enabled:false },
];

// ── DURUM ───────────────────────────────────────────────
let state = {
  events:       [],       // tüm eventler
  filtered:     [],       // arama/group filtresi sonrası
  current:      0,        // aktif index (filtered içinde)
  groups:       [],       // benzersiz group listesi
  activeGroup:  null,     // null = hepsi
  searchQuery:  '',
  activeChar:   CHARACTERS.find(c => c.enabled)?.id || '',
};

// ── DOM REFERANSLARI ─────────────────────────────────────
const $ = id => document.getElementById(id);
const DOM = {
  charSel:    $('char-selector'),
  srch:       $('srch'),
  srchClear:  $('srch-clear'),
  loading:    $('loading'),
  errorBox:   $('error-box'),
  errMsg:     $('err-msg'),
  btnRetry:   $('btn-retry'),
  app:        $('app'),
  // nav
  btnFirst:   $('btn-first'),
  btnPrev:    $('btn-prev'),
  btnNext:    $('btn-next'),
  btnLast:    $('btn-last'),
  navCur:     $('nav-cur'),
  navTot:     $('nav-tot'),
  navTitle:   $('nav-title-bar'),
  groupWrap:  $('group-filter-wrap'),
  btnZoomIn:  $('btn-zoom-in'),
  btnZoomOut: $('btn-zoom-out'),
  zoomLabel:  $('zoom-label'),
  // card
  cardImg:    $('card-img'),
  cardImgPlaceholder: $('card-img-placeholder'),
  cardGroup:  $('card-group-badge'),
  cardDate:   $('card-date'),
  cardHead:   $('card-headline'),
  cardText:   $('card-text'),
  cardCredit: $('card-credit'),
  // timeline
  track:      $('timeline-track'),
};

// ── ZOOM ─────────────────────────────────────────────────
const ZOOM_LEVELS = [120, 160, 200, 260, 340];
const ZOOM_LABELS = ['Çok Uzak', 'Uzak', 'Normal', 'Yakın', 'Çok Yakın'];
let zoomIdx = 3;
function applyZoom() {
  const w = ZOOM_LEVELS[zoomIdx];
  document.querySelectorAll('.tl-item').forEach(el => el.style.width = w + 'px');
  document.querySelectorAll('.tl-label').forEach(el => el.style.maxWidth = (w - 12) + 'px');
  DOM.zoomLabel.textContent = ZOOM_LABELS[zoomIdx];
}

// ── CSV PARSER ────────────────────────────────────────────
function parseCSV(raw) {
  const lines = [];
  let cur = '', inQ = false;
  const cells = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (inQ && raw[i+1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      cells.push(cur); cur = '';
    } else if ((ch === '\n' || ch === '\r') && !inQ) {
      cells.push(cur); cur = '';
      if (cells.some(c => c !== '')) lines.push([...cells]);
      cells.length = 0;
      if (ch === '\r' && raw[i+1] === '\n') i++;
    } else cur += ch;
  }
  if (cur || cells.length) { cells.push(cur); if (cells.some(c => c !== '')) lines.push(cells); }
  return lines;
}

// ── FORMAT ALGILAMA ───────────────────────────────────────
// Sheets 1: A=Headline, B=Text, C=Media, D=MediaCredit  (tarih yok)
// Sheets 2: A=Year,B=Month,C=Day,...,J=Headline,K=Text,L=Media,...,R=Group

function detectFormat(headers) {
  const h = headers.map(x => (x||'').trim().toLowerCase());
  if (h[0] === 'year' || h[0] === 'year ') return 'official';   // Resmi TL şablonu
  if (h[0] === 'headline')                    return 'simple';   // Basit format
  return 'official'; // varsayılan
}

function parseRows(lines) {
  if (lines.length < 2) return [];
  const headers = lines[0];
  const fmt = detectFormat(headers);
  const events = [];

  if (fmt === 'official') {
    // Resmi TimelineJS3 şablonu
    // A=Year B=Month C=Day D=EndYear E=EndMonth F=EndDay G=EndTime H=Time
    // I=DisplayDate J=Headline K=Text L=Media M=MediaCredit N=MediaCaption
    // O=MediaThumb P=AltText Q=Type R=Group S=Background
    const idx = {};
    headers.forEach((h, i) => { idx[h.trim().toLowerCase().replace(/\s+/g,'')] = i; });

    const col = (row, ...names) => {
      for (const n of names) {
        const i = idx[n.toLowerCase().replace(/\s+/g,'')];
        if (i !== undefined && row[i] !== undefined) return (row[i] || '').trim();
      }
      return '';
    };

    for (let r = 1; r < lines.length; r++) {
      const row = lines[r];
      if (!row || row.every(c => !c)) continue;

      const headline = col(row, 'headline');
      if (!headline) continue;

      const year  = col(row, 'year');
      const month = col(row, 'month');
      const day   = col(row, 'day');
      const displayDate = col(row, 'displaydate', 'display date');
      const text  = col(row, 'text');
      const media = col(row, 'media');
      const mediaCredit = col(row, 'mediacredit', 'media credit');
      const mediaThumb  = col(row, 'mediathumbnail', 'media thumbnail', 'mediathumb');
      const group = col(row, 'group');
      const type  = col(row, 'type');

      // Tarih string oluştur
      let dateStr = displayDate || buildDateStr(year, month, day) || 'Zaman Belirsiz';

      events.push({ headline, text, media, mediaCredit, mediaThumb, group, type, dateStr, year, month, day, _raw: row });
    }
  } else {
    // Basit format: A=Headline, B=Text, C=Media, D=MediaCredit
    for (let r = 1; r < lines.length; r++) {
      const row = lines[r];
      if (!row || row.every(c => !c)) continue;
      const headline = (row[0] || '').trim();
      if (!headline) continue;
      events.push({
        headline,
        text:        (row[1] || '').trim(),
        media:       (row[2] || '').trim(),
        mediaCredit: (row[3] || '').trim(),
        mediaThumb:  '',
        group:       (row[4] || '').trim(),
        type:        '',
        dateStr:     'Zaman Belirsiz',
        year:'', month:'', day:'',
        _raw: row
      });
    }
  }
  return events;
}

function buildDateStr(year, month, day) {
  if (!year && !month && !day) return '';
  // Sayısal olmayan year değerleri → olduğu gibi göster
  if (year && isNaN(Number(year))) return year;
  const parts = [];
  if (day   && day   !== '0') parts.push(day + '.');
  if (month && month !== '0') parts.push(month + '.');
  if (year)  parts.push(year);
  return parts.join(' ').trim();
}

// ── MEDIA URL TEMİZLEME ───────────────────────────────────
function cleanMediaUrl(url) {
  if (!url) return '';
  url = url.trim();
  // Google Drive share link → direct embed
  const gdrive = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (gdrive) return `https://drive.google.com/thumbnail?id=${gdrive[1]}&sz=w800`;
  // Wikipedia file page → try to use as-is (direct image URLs work)
  return url;
}

function isImageUrl(url) {
  if (!url) return false;
  return /\.(jpg|jpeg|png|gif|webp|svg)(\?.*)?$/i.test(url) ||
         url.includes('wikimedia.org') ||
         url.includes('static.wiki') ||
         url.includes('images-v') ||
         url.includes('drive.google.com/thumbnail') ||
         url.includes('upload.wikimedia');
}

// ── VERİ YÜKLE ────────────────────────────────────────────
async function loadCharacter(charId) {
  const char = CHARACTERS.find(c => c.id === charId);
  if (!char || !char.enabled) return;

  showLoading(true);
  state.activeChar = charId;

  try {
    const resp = await fetch(char.csvUrl);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const raw = await resp.text();
    const lines = parseCSV(raw);
    const events = parseRows(lines);

    if (!events.length) throw new Error('Hiç veri bulunamadı');

    state.events = events;
    state.groups = [...new Set(events.map(e => e.group).filter(Boolean))];
    state.activeGroup = null;
    state.searchQuery = '';
    DOM.srch.value = '';

    applyFilters();
    showLoading(false);
    renderGroupPills();
    renderTimeline();
    goTo(0);
  } catch (err) {
    showError(err.message);
  }
}

// ── FİLTRELEME ────────────────────────────────────────────
function applyFilters() {
  const q = state.searchQuery.toLowerCase();
  state.filtered = state.events.filter(ev => {
    const groupOk = !state.activeGroup || ev.group === state.activeGroup;
    const searchOk = !q ||
      ev.headline.toLowerCase().includes(q) ||
      ev.text.toLowerCase().includes(q) ||
      ev.dateStr.toLowerCase().includes(q);
    return groupOk && searchOk;
  });
  if (state.current >= state.filtered.length) state.current = 0;
}

// ── GROUP PİLLLERI ────────────────────────────────────────
const GROUP_COLORS = [
  '#10b981','#6366f1','#f59e0b','#ef4444',
  '#06b6d4','#8b5cf6','#ec4899','#14b8a6',
  '#f97316','#84cc16'
];
const groupColorMap = {};

function getGroupColor(name) {
  if (!groupColorMap[name]) {
    const idx = Object.keys(groupColorMap).length % GROUP_COLORS.length;
    groupColorMap[name] = GROUP_COLORS[idx];
  }
  return groupColorMap[name];
}

function renderGroupPills() {
  DOM.groupWrap.innerHTML = '';
  if (!state.groups.length) return;

  const allBtn = document.createElement('button');
  allBtn.className = 'group-pill' + (!state.activeGroup ? ' active' : '');
  allBtn.textContent = 'Tümü';
  allBtn.style.setProperty('--gc', '#94a3b8');
  allBtn.addEventListener('click', () => { state.activeGroup = null; refresh(); });
  DOM.groupWrap.appendChild(allBtn);

  state.groups.forEach(g => {
    const btn = document.createElement('button');
    btn.className = 'group-pill' + (state.activeGroup === g ? ' active' : '');
    btn.textContent = g;
    const c = getGroupColor(g);
    btn.style.setProperty('--gc', c);
    btn.addEventListener('click', () => { state.activeGroup = g; refresh(); });
    DOM.groupWrap.appendChild(btn);
  });
}

function refresh() {
  applyFilters();
  renderGroupPills();
  renderTimeline();
  goTo(0);
}

// ── TİMELİNE RENDER ──────────────────────────────────────
function renderTimeline() {
  DOM.track.innerHTML = '';

  state.filtered.forEach((ev, i) => {
    const item = document.createElement('div');
    item.className = 'tl-item';
    item.dataset.idx = i;

    // Group renk
    if (ev.group) {
      const gIdx = state.groups.indexOf(ev.group) % 10;
      item.dataset.groupIdx = gIdx;
      item.style.setProperty('--gc', getGroupColor(ev.group));
    }

    // Thumbnail
    const thumbUrl = cleanMediaUrl(ev.mediaThumb || ev.media);
    const thumbHtml = (thumbUrl && isImageUrl(thumbUrl))
      ? `<img class="tl-thumb" src="${thumbUrl}" alt="" loading="lazy" onerror="this.style.display='none'">`
      : '';

    item.innerHTML = `
      <div class="tl-connector"></div>
      <div class="tl-dot"></div>
      <div class="tl-label">
        ${thumbHtml}
        <div class="tl-label-date">${ev.dateStr}</div>
        <div class="tl-label-title">${ev.headline}</div>
      </div>
    `;

    item.addEventListener('click', () => goTo(i));
    DOM.track.appendChild(item);
  });

  updateNavButtons();
}

// ── KART GÜNCELLE ─────────────────────────────────────────
function goTo(idx) {
  if (!state.filtered.length) return;
  idx = Math.max(0, Math.min(idx, state.filtered.length - 1));
  state.current = idx;

  const ev = state.filtered[idx];

  // Kart
  DOM.cardDate.textContent  = ev.dateStr;
  DOM.cardHead.textContent  = ev.headline;
  DOM.cardText.innerHTML    = ev.text || '<em style="color:var(--text-muted)">Açıklama bulunmuyor.</em>';
  DOM.cardCredit.textContent = ev.mediaCredit ? `📷 ${ev.mediaCredit}` : '';

  // Group badge
  if (ev.group) {
    DOM.cardGroup.textContent = ev.group;
    DOM.cardGroup.style.setProperty('--gc', getGroupColor(ev.group));
    DOM.cardGroup.style.display = 'inline-block';
  } else {
    DOM.cardGroup.style.display = 'none';
  }

  // Resim
  const mediaUrl = cleanMediaUrl(ev.media);
  if (mediaUrl && isImageUrl(mediaUrl)) {
    DOM.cardImg.src = mediaUrl;
    DOM.cardImg.style.display = 'block';
    DOM.cardImgPlaceholder.style.display = 'none';
    DOM.cardImg.onerror = () => {
      DOM.cardImg.style.display = 'none';
      DOM.cardImgPlaceholder.style.display = 'flex';
    };
  } else {
    DOM.cardImg.style.display = 'none';
    DOM.cardImgPlaceholder.style.display = 'flex';
  }

  // Nav bilgisi
  DOM.navCur.textContent   = idx + 1;
  DOM.navTot.textContent   = state.filtered.length;
  DOM.navTitle.textContent = ev.headline;

  // Active item vurgula
  document.querySelectorAll('.tl-item').forEach((el, i) => {
    el.classList.toggle('active', i === idx);
  });

  // Scroll into view
  const activeEl = DOM.track.children[idx];
  if (activeEl) {
    activeEl.scrollIntoView({ behavior:'smooth', block:'nearest', inline:'center' });
  }

  updateNavButtons();
}

function updateNavButtons() {
  const n = state.filtered.length;
  const i = state.current;
  DOM.btnFirst.disabled = i === 0;
  DOM.btnPrev.disabled  = i === 0;
  DOM.btnNext.disabled  = i >= n - 1;
  DOM.btnLast.disabled  = i >= n - 1;
}

// ── UI HELPERS ────────────────────────────────────────────
function showLoading(show) {
  DOM.loading.style.display  = show ? 'flex' : 'none';
  DOM.app.style.display      = show ? 'none' : 'flex';
  DOM.errorBox.style.display = 'none';
}

function showError(msg) {
  DOM.loading.style.display  = 'none';
  DOM.app.style.display      = 'none';
  DOM.errorBox.style.display = 'flex';
  DOM.errMsg.textContent     = `Hata: ${msg}`;
}

// ── KARAKTER BUTONLARI ────────────────────────────────────
function buildCharButtons() {
  DOM.charSel.innerHTML = '';
  CHARACTERS.forEach(char => {
    const btn = document.createElement('button');
    btn.className = 'char-pill' + (char.id === state.activeChar ? ' active' : '');
    btn.textContent = char.label;
    btn.disabled = !char.enabled;
    if (!char.enabled) btn.title = 'Yakında eklenecek';
    btn.addEventListener('click', () => {
      if (!char.enabled) return;
      document.querySelectorAll('.char-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadCharacter(char.id);
    });
    DOM.charSel.appendChild(btn);
  });
}

// ── KLAVYE KISAYOLLARI ────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.target === DOM.srch) return;
  switch(e.key) {
    case 'ArrowRight': e.preventDefault(); goTo(state.current + 1); break;
    case 'ArrowLeft':  e.preventDefault(); goTo(state.current - 1); break;
    case 'Home':       e.preventDefault(); goTo(0);                  break;
    case 'End':        e.preventDefault(); goTo(state.filtered.length - 1); break;
    case '+': case '=': e.preventDefault(); changeZoom(1);  break;
    case '-': case '_': e.preventDefault(); changeZoom(-1); break;
  }
});

function changeZoom(dir) {
  zoomIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, zoomIdx + dir));
  applyZoom();
}

// ── DRAG TO SCROLL ────────────────────────────────────────
(function() {
  const wrap = $('timeline-track-wrap');
  let isDown = false, startX, scrollLeft;
  wrap.addEventListener('mousedown',  e => { isDown = true; startX = e.pageX - wrap.offsetLeft; scrollLeft = wrap.scrollLeft; wrap.style.cursor = 'grabbing'; });
  wrap.addEventListener('mouseleave', ()  => { isDown = false; wrap.style.cursor = 'grab'; });
  wrap.addEventListener('mouseup',    ()  => { isDown = false; wrap.style.cursor = 'grab'; });
  wrap.addEventListener('mousemove',  e  => { if (!isDown) return; e.preventDefault(); const x = e.pageX - wrap.offsetLeft; wrap.scrollLeft = scrollLeft - (x - startX) * 1.5; });
})();

// ── ARAMA ─────────────────────────────────────────────────
let searchTimer;
DOM.srch.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.searchQuery = DOM.srch.value;
    applyFilters();
    renderTimeline();
    goTo(0);
  }, 280);
});
DOM.srchClear.addEventListener('click', () => {
  DOM.srch.value = '';
  state.searchQuery = '';
  applyFilters();
  renderTimeline();
  goTo(0);
});

// ── NAV BUTONLARI ─────────────────────────────────────────
DOM.btnFirst.addEventListener('click', () => goTo(0));
DOM.btnPrev .addEventListener('click', () => goTo(state.current - 1));
DOM.btnNext .addEventListener('click', () => goTo(state.current + 1));
DOM.btnLast .addEventListener('click', () => goTo(state.filtered.length - 1));
DOM.btnZoomIn .addEventListener('click', () => changeZoom(1));
DOM.btnZoomOut.addEventListener('click', () => changeZoom(-1));
DOM.btnRetry  .addEventListener('click', () => loadCharacter(state.activeChar));

// ── BAŞLAT ────────────────────────────────────────────────
buildCharButtons();
loadCharacter(state.activeChar);
