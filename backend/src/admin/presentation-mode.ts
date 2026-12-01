// SASTEK Admin Panel — Sunum Modu (Varsayılan: Çekiliş Yönetimi & Çark) & PIN Korumalı Geliştirici Modu
import { drawAdminHtml } from './draw-module';

export const presentationModeStyles = `
    /* ── Sunum Modu (Varsayılan: Çekiliş Yönetimi & Sahne Kabuğu) ──────────── */
    .presentation-workspace {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background:
        radial-gradient(circle at 50% 10%, rgba(0, 212, 255, 0.08), transparent 48%),
        linear-gradient(180deg, #060c18 0%, #0a1424 55%, #060c18 100%);
      color: var(--text);
      padding: clamp(14px, 2vw, 24px) clamp(14px, 2.6vw, 32px);
    }
    .presentation-workspace[hidden] {
      display: none !important;
    }
    .presentation-topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding-bottom: 14px;
      margin-bottom: 18px;
      border-bottom: 1px solid rgba(30, 45, 69, 0.7);
    }
    .presentation-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .presentation-brand-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--signal);
      box-shadow: 0 0 10px var(--signal);
      animation: pulse 2s infinite;
      flex-shrink: 0;
    }
    .presentation-brand h1 {
      font-size: clamp(0.95rem, 1.7vw, 1.12rem);
      font-weight: 700;
      letter-spacing: .09em;
      color: #ffffff;
    }
    .presentation-top-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .presentation-draw-container {
      flex: 1;
      width: 100%;
      max-width: 1240px;
      margin: 0 auto;
      min-width: 0;
    }
    .presentation-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px solid rgba(30, 45, 69, 0.6);
      font-size: .72rem;
      color: #64748b;
    }
    .presentation-mode-trigger {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(30, 45, 69, 0.85);
      color: #94a3b8;
      padding: 5px 12px;
      border-radius: 6px;
      font-size: .72rem;
      font-family: inherit;
      cursor: pointer;
      transition: border-color .15s, color .15s;
    }
    .presentation-mode-trigger:hover {
      border-color: rgba(0, 212, 255, 0.45);
      color: #e2e8f0;
    }

    /* ── Geliştirici Modundan Sunum Moduna Dönüş Çubuğu ───────────────────── */
    .dev-mode-banner {
      margin: 0 10px 10px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(251, 191, 36, 0.08);
      border: 1px solid rgba(251, 191, 36, 0.30);
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .dev-mode-banner-label {
      font-size: .64rem;
      font-weight: 700;
      letter-spacing: .08em;
      color: var(--warn);
      text-transform: uppercase;
    }
    .dev-return-presentation-btn {
      width: 100%;
      justify-content: center;
      padding: 6px 10px;
      font-size: .72rem;
    }
    .dev-pin-error {
      color: var(--error);
      font-size: .76rem;
      margin-top: 8px;
      min-height: 1.1em;
    }

    @media (max-width: 640px) {
      .presentation-footer {
        justify-content: center;
        text-align: center;
      }
      .dev-mode-banner {
        margin: 0 10px 8px;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
      }
      .dev-return-presentation-btn {
        width: auto;
      }
    }
`;

export const presentationModeHtml = `
<!-- Sunum Modu (Varsayılan — Çekiliş Yönetimi & Çark Ekranı) -->
<section class="presentation-workspace" id="presentationWorkspace" aria-label="SASTEK Sunum Modu">
  <header class="presentation-topbar">
    <div class="presentation-brand">
      <span class="presentation-brand-dot" aria-hidden="true"></span>
      <h1>SASTEK ÇEKİLİŞ</h1>
    </div>
    <div class="presentation-top-actions">
      <button type="button" class="btn btn-secondary btn-sm" onclick="togglePresentationFullscreen()">⛶ Tam Ekran</button>
      <button type="button" class="btn btn-ghost btn-sm" onclick="performAdminLogout()">Çıkış Yap</button>
    </div>
  </header>

  <div class="presentation-draw-container">
    ${drawAdminHtml}
  </div>

  <footer class="presentation-footer">
    <span>SASTEK // Eskişehir Teknik Üniversitesi Savunma Sanayii ve Teknolojileri Kulübü</span>
    <button
      type="button"
      class="presentation-mode-trigger"
      id="btnOpenDevModeGate"
      onclick="openDeveloperModeGateModal()"
      title="Geliştirici Moduna Geçiş (Ctrl+Shift+D)"
    >
      🔐 Geliştirici Modu
    </button>
  </footer>
</section>

<!-- Geliştirici Modu Yerleşim Alanı (Sunum Modunda TAMAMEN BOŞ / UNMOUNTED) -->
<div id="developerWorkspaceHost"></div>

<!-- Geliştirici Modu PIN Doğrulama Modalı (Doğrudan PIN — Gereksiz Uyarı Yok) -->
<div class="modal-backdrop" id="devModeGateModal">
  <div class="modal" style="max-width:360px;">
    <h3 style="margin-bottom:14px;">🔐 Geliştirici Modu</h3>
    <form id="devModePinForm" onsubmit="submitDeveloperPin(event)">
      <div class="form-field" style="margin-bottom:6px;">
        <label for="devModePinInput">Geliştirici PIN Kodu</label>
        <input
          type="password"
          id="devModePinInput"
          inputmode="numeric"
          maxlength="32"
          autocomplete="off"
          placeholder="PIN giriniz"
          required
        />
      </div>
      <div class="dev-pin-error" id="devModePinError" role="alert"></div>
      <div class="modal-actions" style="margin-top:14px;">
        <button type="button" class="btn-ghost" onclick="closeDeveloperModeGateModal()">İptal</button>
        <button type="submit" class="btn btn-primary" id="btnConfirmEnterDevMode">Giriş Yap</button>
      </div>
    </form>
  </div>
</div>
`;

export const presentationModeScript = `
// ── Sunum Modu (Çekiliş Yönetimi) & PIN Korumalı Geliştirici Modu ────────────
let currentAdminMode = 'presentation'; // Her açılış ve yenilemede varsayılan: Sunum Modu
let devPinRequestInFlight = false;

function isDeveloperMode() {
  return currentAdminMode === 'developer';
}

async function performAdminLogout() {
  if (typeof stopDrawPolling === 'function') stopDrawPolling();
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  window.location.href = '/admin/';
}

function togglePresentationFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement) {
    el?.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function syncStageCloseButtonLabel() {
  const btn = document.getElementById('btnCloseStageOverlay');
  if (!btn) return;
  btn.textContent = '← Çekiliş Ekranına Dön';
}

// ── PIN Doğrulama Modalı ─────────────────────────────────────────────────────
function openDeveloperModeGateModal() {
  if (currentAdminMode === 'developer') return;
  const input = document.getElementById('devModePinInput');
  const errEl = document.getElementById('devModePinError');
  const btn = document.getElementById('btnConfirmEnterDevMode');
  if (input) input.value = '';
  if (errEl) errEl.textContent = '';
  if (btn) { btn.disabled = false; btn.textContent = 'Giriş Yap'; }
  openModal('devModeGateModal');
  setTimeout(() => input?.focus(), 60);
}

function closeDeveloperModeGateModal() {
  const input = document.getElementById('devModePinInput');
  const errEl = document.getElementById('devModePinError');
  if (input) input.value = '';
  if (errEl) errEl.textContent = '';
  closeModal('devModeGateModal');
}

async function submitDeveloperPin(e) {
  if (e) e.preventDefault();
  if (devPinRequestInFlight || currentAdminMode === 'developer') return;

  const input = document.getElementById('devModePinInput');
  const errEl = document.getElementById('devModePinError');
  const btn = document.getElementById('btnConfirmEnterDevMode');
  const pin = (input?.value || '').trim();

  if (!pin) {
    if (errEl) errEl.textContent = 'Lütfen PIN kodunu giriniz.';
    input?.focus();
    return;
  }

  devPinRequestInFlight = true;
  if (errEl) errEl.textContent = '';
  if (btn) { btn.disabled = true; btn.textContent = 'Doğrulanıyor...'; }

  try {
    const r = await fetch('/api/draw/admin/verify-dev-pin', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = await r.json().catch(() => ({}));

    if (!r.ok || !data.ok) {
      if (r.status === 401 && data.error === 'Unauthorized') {
        window.location.href = '/admin/';
        return;
      }
      if (errEl) errEl.textContent = data.error || 'PIN hatalı.';
      if (input) { input.value = ''; input.focus(); }
      return;
    }

    closeDeveloperModeGateModal();
    await switchToDeveloperMode();
  } catch {
    if (errEl) errEl.textContent = 'Sunucu bağlantı hatası.';
  } finally {
    devPinRequestInFlight = false;
    if (btn) { btn.disabled = false; btn.textContent = 'Giriş Yap'; }
  }
}

async function switchToDeveloperMode() {
  if (currentAdminMode === 'developer') return;

  if (typeof stopDrawPolling === 'function') stopDrawPolling();
  closeDeveloperModeGateModal();

  const tpl = document.getElementById('developerWorkspaceTemplate');
  const host = document.getElementById('developerWorkspaceHost');
  const pres = document.getElementById('presentationWorkspace');
  if (!tpl || !host || !pres) return;

  pres.hidden = true;
  host.innerHTML = '';
  host.appendChild(tpl.content.cloneNode(true));

  currentAdminMode = 'developer';
  initDeveloperWorkspaceBindings();
  await loadStats();
}

async function switchToPresentationMode(options = {}) {
  const skipLoad = Boolean(options.skipLoad);
  currentAdminMode = 'presentation';

  if (typeof clearDeveloperClientCaches === 'function') clearDeveloperClientCaches();
  closeDeveloperModeGateModal();

  // Geliştirici yönetim DOM'unu tamamen kaldır
  const host = document.getElementById('developerWorkspaceHost');
  if (host) host.innerHTML = '';

  const pres = document.getElementById('presentationWorkspace');
  if (pres) pres.hidden = false;

  // İsimler her Sunum Modu girişinde varsayılan olarak maskeli başlar
  if (typeof syncDrawNamesToggleButton === 'function') syncDrawNamesToggleButton();
  syncStageCloseButtonLabel();

  if (!skipLoad && typeof loadDrawModule === 'function') {
    await loadDrawModule();
  }
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
    const stageOpen = document.getElementById('drawStageOverlay')?.classList.contains('open');
    if (currentAdminMode === 'presentation' && !stageOpen) {
      e.preventDefault();
      openDeveloperModeGateModal();
    }
  }
  if (e.key === 'Escape') {
    if (document.getElementById('devModeGateModal')?.classList.contains('open')) {
      closeDeveloperModeGateModal();
    }
  }
});
`;
