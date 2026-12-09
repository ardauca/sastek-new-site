// SASTEK Admin Panel — Sunum Modu (Varsayılan: Çekiliş Ana Ekranı + İkincil Çekiliş Yönetimi) & PIN Korumalı Geliştirici Modu
import { drawAdminHtml } from './draw-module';

export const presentationModeStyles = `
    /* ── Sunum Modu (Varsayılan: Çekiliş Ana Ekranı & Sahne Kabuğu) ────────── */
    .presentation-workspace {
      width: 100%;
      max-width: 100%;
      min-height: 100vh;
      overflow-x: clip;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background:
        radial-gradient(circle at 50% 18%, rgba(0, 212, 255, 0.10), transparent 52%),
        radial-gradient(circle at 82% 82%, rgba(255, 107, 26, 0.07), transparent 46%),
        linear-gradient(180deg, #050b14 0%, #071526 55%, #050b14 100%);
      color: var(--text);
      padding: clamp(14px, 2.2vw, 26px) clamp(14px, 2.6vw, 32px);
    }
    .presentation-workspace[hidden],
    .presentation-main[hidden],
    .presentation-draw-container[hidden] {
      display: none !important;
    }
    .presentation-topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding-bottom: 14px;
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
      font-size: clamp(0.95rem, 1.7vw, 1.15rem);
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

    /* Varsayılan Çekiliş Ana Ekranı */
    .presentation-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 18px;
      padding: clamp(20px, 4vw, 42px) 0;
      width: 100%;
      max-width: 780px;
      margin: 0 auto;
    }
    .presentation-stage-card {
      width: 100%;
      background: linear-gradient(145deg, rgba(17, 24, 39, 0.90), rgba(10, 22, 40, 0.94));
      border: 1px solid rgba(0, 212, 255, 0.25);
      border-radius: 18px;
      padding: clamp(24px, 4vw, 44px);
      text-align: center;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.45);
    }
    .presentation-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: .74rem;
      font-weight: 700;
      letter-spacing: .08em;
      text-transform: uppercase;
      margin-bottom: 16px;
    }
    .presentation-status-pill.is-live {
      background: rgba(52, 211, 153, 0.14);
      color: var(--success);
      border: 1px solid rgba(52, 211, 153, 0.35);
    }
    .presentation-status-pill.is-done {
      background: rgba(0, 212, 255, 0.14);
      color: var(--signal);
      border: 1px solid rgba(0, 212, 255, 0.35);
    }
    .presentation-status-pill.is-idle {
      background: rgba(148, 163, 184, 0.12);
      color: #94a3b8;
      border: 1px solid rgba(148, 163, 184, 0.28);
    }
    .presentation-session-title {
      font-size: clamp(1.55rem, 3.8vw, 2.5rem);
      font-weight: 800;
      color: #ffffff;
      letter-spacing: .02em;
      line-height: 1.18;
      margin-bottom: 6px;
    }
    .presentation-session-sub {
      font-size: clamp(.82rem, 1.5vw, .95rem);
      color: #94a3b8;
      margin-bottom: 24px;
    }
    .presentation-count-box {
      max-width: 340px;
      margin: 0 auto 26px;
      background: rgba(4, 10, 20, 0.58);
      border: 1px solid rgba(30, 45, 69, 0.9);
      border-radius: 14px;
      padding: 16px 20px;
    }
    .presentation-metric-label {
      font-size: .68rem;
      font-weight: 700;
      letter-spacing: .1em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 6px;
    }
    .presentation-metric-value {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(1.6rem, 3.6vw, 2.4rem);
      font-weight: 800;
      color: var(--signal);
      letter-spacing: .04em;
    }
    .presentation-winner-ticket-card {
      background: rgba(4, 10, 20, 0.72);
      border: 1px solid rgba(255, 107, 26, 0.55);
      border-radius: 14px;
      padding: 18px 16px;
      margin-bottom: 18px;
    }
    .presentation-winners-strip {
      display: flex;
      justify-content: center;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 22px;
    }
    .presentation-winner-chip {
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(0, 212, 255, 0.08);
      border: 1px solid rgba(0, 212, 255, 0.28);
      color: var(--text);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: .74rem;
      font-weight: 700;
      cursor: pointer;
      transition: border-color .15s, background .15s;
    }
    .presentation-winner-chip:hover {
      border-color: var(--signal);
      background: rgba(0, 212, 255, 0.16);
    }
    .presentation-winner-ticket-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(2.1rem, 5vw, 3.4rem);
      font-weight: 900;
      color: #ffffff;
      letter-spacing: .08em;
      text-shadow: 0 0 24px rgba(255, 107, 26, 0.35);
    }
    .presentation-stage-actions {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .presentation-cta-btn {
      padding: 12px 24px;
      font-size: .92rem;
      border-radius: 10px;
    }
    .presentation-sessions-strip {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .presentation-session-chip {
      padding: 7px 14px;
      border-radius: 999px;
      background: rgba(17, 24, 39, 0.75);
      border: 1px solid var(--border);
      color: #94a3b8;
      font-size: .78rem;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all .15s;
    }
    .presentation-session-chip:hover {
      border-color: rgba(0, 212, 255, 0.5);
      color: #ffffff;
    }
    .presentation-session-chip.is-active {
      background: rgba(0, 212, 255, 0.14);
      border-color: var(--signal);
      color: var(--signal);
    }

    /* İkincil Çekiliş Yönetimi Görünümü */
    .presentation-draw-container {
      flex: 1;
      width: 100%;
      max-width: 1180px;
      margin: 18px auto 0;
      min-width: 0;
    }
    .presentation-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 20px;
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
      .presentation-stage-card {
        padding: 20px 16px;
      }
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
<!-- Sunum Modu (Varsayılan — Çekiliş Ana Ekranı + İkincil Çekiliş Yönetimi) -->
<section class="presentation-workspace" id="presentationWorkspace" aria-label="SASTEK Çekiliş">
  <header class="presentation-topbar">
    <div class="presentation-brand">
      <span class="presentation-brand-dot" aria-hidden="true"></span>
      <h1>SASTEK ÇEKİLİŞ</h1>
    </div>
    <div class="presentation-top-actions">
      <button type="button" class="btn btn-secondary btn-sm" id="btnToggleDrawManage" onclick="togglePresentationSubView()">⚙️ Çekiliş Yönetimi</button>
      <button type="button" class="btn btn-secondary btn-sm" onclick="togglePresentationFullscreen()">⛶ Tam Ekran</button>
      <button type="button" class="btn btn-ghost btn-sm" onclick="performAdminLogout()">Çıkış Yap</button>
    </div>
  </header>

  <!-- Alt Görünüm 1 (Varsayılan): Çekiliş Ana Ekranı & Oturum Kısayolları -->
  <div class="presentation-main" id="presentationHomeView">
    <div class="presentation-stage-card" id="presentationStageCard">
      <div class="presentation-status-pill is-idle">⏳ Yükleniyor</div>
      <h2 class="presentation-session-title">SASTEK Çekiliş</h2>
      <p class="presentation-session-sub">Aktif oturum durumu kontrol ediliyor…</p>
    </div>

    <div class="presentation-sessions-strip" id="presentationSessionsStrip" style="display:none;"></div>
  </div>

  <!-- Alt Görünüm 2 (İkincil): Çekiliş Yönetimi (Kullanıcı tıklayınca açılır) -->
  <div class="presentation-draw-container" id="presentationManageView" hidden>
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

<!-- Çekiliş Ana Ekranı: İsimsiz Çekiliş Başlatma Onayı -->
<div class="modal-backdrop" id="presentationConfirmDrawModal">
  <div class="modal" style="max-width:430px;">
    <h3>🎯 Çekilişi Başlat</h3>
    <p style="font-size:.82rem;color:var(--text);line-height:1.6;margin-bottom:14px;">
      <b id="presConfirmSessionName" style="color:var(--signal);"></b> için çekilişi başlatmak üzeresiniz.
    </p>
    <div style="background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:.78rem;line-height:1.65;">
      <div>• Katılım Dönemi: <b id="presConfirmRoundLabel">—</b></div>
      <div>• Havuzdaki Bilet Sayısı: <b id="presConfirmCountLabel" style="color:var(--signal);">0</b></div>
      <div id="presConfirmWarningNote" style="color:var(--warn);margin-top:6px;">⚠️ Çekiliş başladığı anda bu dönem kapanır ve sunucu tarafında kalıcı kazanan belirlenir.</div>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn-ghost" onclick="closeModal('presentationConfirmDrawModal')">Vazgeç</button>
      <button type="button" class="btn btn-primary" id="btnPresConfirmStartDraw" onclick="executePresentationRealDraw()">Onayla ve Çarkı Başlat</button>
    </div>
  </div>
</div>

<!-- Geliştirici Modu PIN Doğrulama Modalı -->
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
// ── Sunum Modu (Varsayılan: Çekiliş Ana Ekranı + İkincil Yönetim) & PIN Korumalı Geliştirici Modu ──
let currentAdminMode = 'presentation'; // Her açılış ve yenilemede varsayılan: Sunum Modu
let presentationSubView = 'home'; // 'home' (varsayılan çekiliş ekranı) | 'manage' (çekiliş yönetimi)
let presentationState = { active_session: null, sessions: [] };
let presentationPollTimer = null;
let presentationDrawInFlight = false;
let devPinRequestInFlight = false;

function isDeveloperMode() {
  return currentAdminMode === 'developer';
}

function isPresentationManageOpen() {
  return currentAdminMode === 'presentation' && presentationSubView === 'manage';
}

function stopPresentationPolling() {
  if (presentationPollTimer) {
    clearInterval(presentationPollTimer);
    presentationPollTimer = null;
  }
}

function startPresentationPolling() {
  stopPresentationPolling();
  presentationPollTimer = setInterval(() => {
    if (document.hidden || currentAdminMode !== 'presentation' || presentationSubView !== 'home') return;
    const stageOpen = document.getElementById('drawStageOverlay')?.classList.contains('open');
    if (stageOpen) return;
    loadPresentationState(true);
  }, 4000);
}

async function performAdminLogout() {
  stopPresentationPolling();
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
  btn.textContent = presentationSubView === 'manage' ? '← Çekiliş Yönetimine Dön' : '← Çekiliş Ekranına Dön';
}

function syncPresentationSubViewUi() {
  const homeEl = document.getElementById('presentationHomeView');
  const manageEl = document.getElementById('presentationManageView');
  const toggleBtn = document.getElementById('btnToggleDrawManage');
  const isManage = presentationSubView === 'manage';
  if (homeEl) homeEl.hidden = isManage;
  if (manageEl) manageEl.hidden = !isManage;
  if (toggleBtn) {
    toggleBtn.textContent = isManage ? '← Çekiliş Ekranı' : '⚙️ Çekiliş Yönetimi';
  }
  syncStageCloseButtonLabel();
}

async function setPresentationSubView(view, options = {}) {
  const skipLoad = Boolean(options.skipLoad);
  presentationSubView = view === 'manage' ? 'manage' : 'home';
  syncPresentationSubViewUi();

  if (presentationSubView === 'manage') {
    stopPresentationPolling();
    if (!skipLoad && typeof loadDrawModule === 'function') {
      await loadDrawModule();
    }
  } else {
    if (typeof clearDrawClientCaches === 'function') clearDrawClientCaches();
    if (!skipLoad) {
      await loadPresentationState(false);
      startPresentationPolling();
    }
  }
}

async function togglePresentationSubView() {
  if (currentAdminMode !== 'presentation') return;
  await setPresentationSubView(presentationSubView === 'manage' ? 'home' : 'manage');
}

async function loadPresentationState(silent = false) {
  if (currentAdminMode !== 'presentation') return;
  try {
    const res = await fetch('/api/draw/admin/presentation', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) {
      if (res.status === 401) window.location.href = '/admin/';
      throw new Error('HTTP ' + res.status);
    }
    const data = await res.json();
    presentationState = {
      active_session: data.active_session || null,
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
    };
    renderPresentationStage();
  } catch {
    if (!silent) toast('Çekiliş durumu güncellenemedi', 'error');
  }
}

function renderPresentationStage() {
  const card = document.getElementById('presentationStageCard');
  const strip = document.getElementById('presentationSessionsStrip');
  if (!card || !strip) return;

  const active = presentationState.active_session;
  const sessions = presentationState.sessions || [];

  if (!active) {
    card.innerHTML = \`
      <div class="presentation-status-pill is-idle">⏳ Bekleme Ekranı</div>
      <h2 class="presentation-session-title">SASTEK Çekiliş</h2>
      <p class="presentation-session-sub">Şu anda aktif bir çekiliş oturumu bulunmamaktadır.</p>
      <div class="presentation-stage-actions">
        <button type="button" class="btn btn-secondary presentation-cta-btn" onclick="loadPresentationState(false)">🔄 Durumu Yenile</button>
      </div>
    \`;
  } else {
    const roundNum = active.current_round_number || 1;
    const roundStatus = active.current_round_status || 'open';
    const entryCount = Number(active.current_entry_count || 0);
    const hasCompletedDraw =
      roundStatus === 'completed' &&
      active.current_round_real_draw_id &&
      active.current_round_draw_status !== 'canceled';

    if (roundStatus === 'open') {
      const eligibleCount = Number(active.current_round_remaining_eligible ?? entryCount);
      const canStart = eligibleCount > 0;
      const excludedCount = Math.max(0, entryCount - eligibleCount);
      const countSubHtml = excludedCount > 0
        ? \`<div style="font-size:.76rem;color:#94a3b8;margin-top:6px;">Toplam \${entryCount} bilet • \${excludedCount} bilet bu oturumda daha önce kazandı</div>\`
        : '';
      card.innerHTML = \`
        <div class="presentation-status-pill is-live">● KATILIM AÇIK</div>
        <h2 class="presentation-session-title">\${escapeHtml(active.name)}</h2>
        <p class="presentation-session-sub">\${roundNum}. Katılım Dönemi • QR ile canlı katılım devam ediyor</p>
        <div class="presentation-count-box">
          <div class="presentation-metric-label">\${excludedCount > 0 ? 'UYGUN KATILIM' : 'TOPLAM KATILIM'}</div>
          <div class="presentation-metric-value">\${eligibleCount} <span style="font-size:.52em;font-weight:600;color:#94a3b8;">BİLET</span></div>
          \${countSubHtml}
        </div>
        <div class="presentation-stage-actions">
          <button
            type="button"
            class="btn btn-primary presentation-cta-btn"
            \${!canStart ? 'disabled style="opacity:.45;cursor:not-allowed;"' : ''}
            onclick="openPresentationStartDrawModal()"
          >
            🎯 Çekilişi Başlat
          </button>
          <button type="button" class="btn btn-secondary presentation-cta-btn" onclick="loadPresentationState(false)">🔄 Yenile</button>
        </div>
      \`;
    } else if (hasCompletedDraw) {
      const remainingCount = Number(active.current_round_remaining_eligible ?? 0);
      const winners = Array.isArray(active.completed_round_winners) ? active.completed_round_winners : [];
      const winCount = winners.length || Number(active.current_round_completed_real_draws || 1);
      const canRepeat = remainingCount > 0;
      const winnersStripHtml = winners.length > 1
        ? \`<div class="presentation-winners-strip">\${winners.map((w, idx) =>
            \`<button type="button" class="presentation-winner-chip" onclick="openStageByResultId(\${Number(w.id)}, true)" title="\${idx + 1}. Kazanan biletin ekranını aç">#\${idx + 1}: \${escapeHtml(w.winning_ticket_number)}</button>\`
          ).join('')}</div>\`
        : '';

      card.innerHTML = \`
        <div class="presentation-status-pill is-done">✓ \${winCount > 1 ? winCount + ' ÇEKİLİŞ TAMAMLANDI' : 'ÇEKİLİŞ TAMAMLANDI'}</div>
        <h2 class="presentation-session-title">\${escapeHtml(active.name)}</h2>
        <p class="presentation-session-sub">\${roundNum}. Katılım Dönemi • Toplam \${entryCount} Bilet • Kalan \${remainingCount} Bilet</p>
        <div class="presentation-winner-ticket-card">
          <div class="presentation-metric-label" style="color:var(--signal);">\${winCount > 1 ? winCount + '. KAZANAN BİLET NUMARASI' : 'KAZANAN BİLET NUMARASI'}</div>
          <div class="presentation-winner-ticket-num">\${escapeHtml(active.current_round_winning_ticket || '—')}</div>
        </div>
        \${winnersStripHtml}
        <div class="presentation-stage-actions">
          <button
            type="button"
            class="btn btn-primary presentation-cta-btn"
            \${!canRepeat ? 'disabled style="opacity:.45;cursor:not-allowed;"' : ''}
            onclick="openPresentationStartDrawModal()"
          >
            \${canRepeat ? \`🎯 Yeni Çekiliş Başlat (Kalan: \${remainingCount})\` : '✓ Tüm Biletler Çekildi'}
          </button>
          <button type="button" class="btn btn-secondary presentation-cta-btn" onclick="openStageByResultId(\${Number(active.current_round_real_draw_id)}, true)">
            🖥️ Sonucu Göster
          </button>
        </div>
      \`;
    } else {
      card.innerHTML = \`
        <div class="presentation-status-pill is-idle">Dönem Kapalı</div>
        <h2 class="presentation-session-title">\${escapeHtml(active.name)}</h2>
        <p class="presentation-session-sub">\${roundNum}. Katılım Dönemi tamamlandı veya kapatıldı.</p>
        <div class="presentation-stage-actions">
          <button type="button" class="btn btn-secondary presentation-cta-btn" onclick="loadPresentationState(false)">🔄 Durumu Yenile</button>
        </div>
      \`;
    }
  }

  if (sessions.length > 0) {
    strip.style.display = 'flex';
    strip.innerHTML = sessions.map(s => {
      const isAct = Number(s.is_active) === 1;
      return \`
        <button
          type="button"
          class="presentation-session-chip \${isAct ? 'is-active' : ''}"
          onclick="selectPresentationSession(\${Number(s.id)})"
        >
          \${isAct ? '● ' : ''}\${escapeHtml(s.name)}
        </button>
      \`;
    }).join('');
  } else {
    strip.style.display = 'none';
    strip.innerHTML = '';
  }
}

async function selectPresentationSession(sessionId) {
  if (currentAdminMode !== 'presentation') return;
  const target = (presentationState.sessions || []).find(s => Number(s.id) === Number(sessionId));
  if (!target || Number(target.is_active) === 1) return;
  if (!confirm(\`"\${target.name}" aktif oturum olarak seçilsin mi?\`)) return;

  try {
    const r = await fetch(\`/api/draw/admin/sessions/\${Number(sessionId)}/activate\`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      toast(err.error || 'Oturum değiştirilemedi', 'error');
      return;
    }
    toast(\`"\${target.name}" aktif edildi ✓\`);
    await loadPresentationState(false);
  } catch {
    toast('Sunucu bağlantı hatası', 'error');
  }
}

function openPresentationStartDrawModal() {
  const active = presentationState.active_session;
  if (!active) return;
  const isRepeat = active.current_round_status === 'completed';
  if (active.current_round_status !== 'open' && !isRepeat) return;
  const totalEntryCount = Number(active.current_entry_count || 0);
  const count = Number(active.current_round_remaining_eligible ?? totalEntryCount);
  if (count <= 0) {
    toast(
      (isRepeat || totalEntryCount > 0)
        ? 'Bu dönemdeki tüm biletler bu oturumda zaten kazandı'
        : 'Katılımcı havuzu boşken çekiliş başlatılamaz',
      'error'
    );
    return;
  }
  document.getElementById('presConfirmSessionName').textContent = active.name;
  document.getElementById('presConfirmRoundLabel').textContent = (active.current_round_number || 1) + '. Katılım Dönemi';
  document.getElementById('presConfirmCountLabel').textContent = isRepeat
    ? count + ' kalan geçerli bilet'
    : count + ' geçerli bilet';
  const warnEl = document.getElementById('presConfirmWarningNote');
  if (warnEl) {
    warnEl.textContent = isRepeat
      ? '⚠️ Önceki çekilişlerde kazanan biletler hariç tutularak mevcut kilitli havuzdan yeni bir kazanan belirlenecektir.'
      : '⚠️ Çekiliş başladığı anda bu dönem kapanır ve sunucu tarafında kalıcı kazanan belirlenir.';
  }
  openModal('presentationConfirmDrawModal');
}

async function executePresentationRealDraw() {
  const active = presentationState.active_session;
  if (presentationDrawInFlight || !active || currentAdminMode !== 'presentation') return;
  presentationDrawInFlight = true;
  const btn = document.getElementById('btnPresConfirmStartDraw');
  if (btn) { btn.disabled = true; btn.textContent = 'Çekiliş Başlatılıyor...'; }

  const isRepeat = active.current_round_status === 'completed';
  const payload = {
    draw_type: 'real',
    round_id: active.current_round_id ?? null,
    allow_repeat: isRepeat,
  };
  if (isRepeat) {
    payload.expected_real_draw_count = Number(active.current_round_completed_real_draws ?? 0);
  }

  try {
    const r = await fetch(\`/api/draw/admin/sessions/\${Number(active.id)}/draw\`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    closeModal('presentationConfirmDrawModal');

    if (!r.ok) {
      toast(data.error || 'Çekiliş başlatılamadı', 'error');
      if (data.existing_result_id) {
        await openStageByResultId(data.existing_result_id, true);
      }
      await loadPresentationState(true);
      return;
    }

    await loadPresentationState(true);
    if (data.stage) {
      syncStageCloseButtonLabel();
      launchDrawStageOverlay(data.stage, false);
    }
  } catch {
    toast('Sunucu bağlantı hatası', 'error');
  } finally {
    presentationDrawInFlight = false;
    if (btn) { btn.disabled = false; btn.textContent = 'Onayla ve Çarkı Başlat'; }
  }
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

  stopPresentationPolling();
  if (typeof stopDrawPolling === 'function') stopDrawPolling();
  closeDeveloperModeGateModal();
  closeModal('presentationConfirmDrawModal');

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
  const forceRevokeDev = Boolean(options.forceRevokeDev);
  const wasDeveloper = currentAdminMode === 'developer';
  currentAdminMode = 'presentation';
  presentationSubView = 'home';

  if (wasDeveloper || forceRevokeDev) {
    fetch('/api/draw/admin/exit-dev-mode', { method: 'POST', credentials: 'include' }).catch(() => {});
  }

  if (typeof clearDeveloperClientCaches === 'function') clearDeveloperClientCaches();
  closeDeveloperModeGateModal();
  closeModal('presentationConfirmDrawModal');

  // Geliştirici yönetim DOM'unu tamamen kaldır
  const host = document.getElementById('developerWorkspaceHost');
  if (host) host.innerHTML = '';

  const pres = document.getElementById('presentationWorkspace');
  if (pres) pres.hidden = false;

  syncPresentationSubViewUi();

  if (!skipLoad) {
    await loadPresentationState(false);
    startPresentationPolling();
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
    if (document.getElementById('presentationConfirmDrawModal')?.classList.contains('open')) {
      closeModal('presentationConfirmDrawModal');
    }
  }
});
`;
