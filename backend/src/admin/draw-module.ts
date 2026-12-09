// SASTEK Admin Dashboard — Event Draw (Çekiliş Yönetimi) Integrated Module
// Embedded directly into the existing Admin Dashboard (`dashboard.ts`) using existing auth, styles, and layout.

export const drawAdminStyles = `
    /* ── Event Draw (Çekiliş Yönetimi) Module Styles ───────────────────────── */
    #page-draw {
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }
    #page-draw .page-header {
      flex-wrap: wrap;
      align-items: flex-start;
    }
    #page-draw .page-header > div {
      min-width: 0;
      max-width: 100%;
    }
    #page-draw .table-card,
    #page-draw .draw-secondary-panel {
      max-width: 100%;
      min-width: 0;
    }
    #drawRoundSelector {
      max-width: 100%;
    }
    .draw-subtabs {
      display: inline-flex;
      gap: 6px;
      background: var(--panel);
      border: 1px solid var(--border);
      padding: 5px;
      border-radius: 8px;
      margin-bottom: 18px;
    }
    .draw-subtab-btn {
      padding: 7px 14px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      font-size: .76rem;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all .15s;
    }
    .draw-subtab-btn:hover { color: var(--text); }
    .draw-subtab-btn.active {
      background: var(--signal-soft);
      color: var(--signal);
      border-color: rgba(0, 212, 255, 0.28);
    }

    .draw-sessions-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 14px;
      margin-bottom: 20px;
    }
    .draw-session-card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      transition: border-color .18s, box-shadow .18s, transform .18s;
    }
    .draw-session-card:hover {
      border-color: rgba(0, 212, 255, 0.45);
      transform: translateY(-2px);
    }
    .draw-session-card.is-active-session {
      border-color: var(--success);
      box-shadow: 0 0 22px rgba(52, 211, 153, 0.12);
    }
    .draw-session-card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .draw-session-card h3 {
      font-size: .95rem;
      font-weight: 700;
      color: #fff;
      line-height: 1.3;
    }
    .draw-session-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      font-size: .73rem;
      color: var(--muted);
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid var(--border-subtle);
      border-radius: 7px;
      padding: 9px 11px;
    }
    .draw-session-meta b {
      display: block;
      font-size: .88rem;
      color: var(--text);
      margin-top: 2px;
    }

    .draw-detail-header {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 18px 20px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
    }
    .draw-kpi-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .draw-kpi-box {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
    }
    .draw-kpi-box .kpi-label {
      font-size: .66rem;
      font-weight: 600;
      letter-spacing: .07em;
      color: var(--muted);
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .draw-kpi-box .kpi-val {
      font-size: 1.25rem;
      font-weight: 700;
      color: #fff;
    }

    .draw-action-bar {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    .draw-secondary-panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 16px;
      overflow: hidden;
    }
    .draw-secondary-panel > summary {
      list-style: none;
      cursor: pointer;
      padding: 12px 16px;
      font-size: .78rem;
      font-weight: 600;
      color: var(--muted);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      user-select: none;
      transition: color .15s, background .15s;
    }
    .draw-secondary-panel > summary::-webkit-details-marker { display: none; }
    .draw-secondary-panel > summary::after {
      content: '▸';
      font-size: .85rem;
      color: var(--muted);
      transition: transform .15s;
    }
    .draw-secondary-panel[open] > summary {
      color: var(--text);
      border-bottom: 1px solid var(--border-subtle);
      background: rgba(255, 255, 255, 0.02);
    }
    .draw-secondary-panel[open] > summary::after {
      transform: rotate(90deg);
    }
    .draw-secondary-panel-body {
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
    .draw-secondary-panel .table-card {
      border: 0;
      border-radius: 0;
      margin-bottom: 0;
    }
    .draw-result-banner {
      background: linear-gradient(145deg, rgba(17, 24, 39, 0.96), rgba(10, 25, 44, 0.92));
      border: 1px solid rgba(0, 212, 255, 0.35);
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 14px;
    }
    .draw-result-banner.is-canceled {
      border-color: rgba(248, 113, 113, 0.4);
    }
    .ticket-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
      letter-spacing: .05em;
      color: var(--signal);
    }
    .hash-pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: .68rem;
      color: var(--muted);
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 2px 6px;
      cursor: help;
    }
    .draw-filter-bar {
      display: grid;
      grid-template-columns: 1.4fr repeat(4, minmax(130px, 1fr));
      gap: 10px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 12px;
      margin-bottom: 14px;
    }
    .draw-filter-bar input,
    .draw-filter-bar select {
      width: 100%;
      padding: 7px 10px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--text);
      font-size: .76rem;
      font-family: inherit;
      outline: none;
    }
    .draw-filter-bar input:focus,
    .draw-filter-bar select:focus {
      border-color: var(--signal);
    }
    @media (max-width: 980px) {
      .draw-filter-bar { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 640px) {
      #page-draw .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      #page-draw .page-header > div:last-child {
        width: 100%;
      }
      #drawRoundSelector {
        width: 100%;
      }
      .draw-subtabs {
        display: flex;
        flex-wrap: wrap;
        width: 100%;
      }
      .draw-subtab-btn {
        flex: 1 1 140px;
        text-align: center;
      }
      .draw-sessions-grid {
        grid-template-columns: 1fr;
      }
      .draw-kpi-strip {
        grid-template-columns: 1fr 1fr;
      }
      .draw-filter-bar {
        grid-template-columns: 1fr;
      }
      .draw-detail-header,
      .draw-action-bar,
      .draw-result-banner {
        padding: 14px;
      }
      .draw-entry-search-wrap {
        width: 100%;
      }
      #drawEntrySearchInput {
        min-width: 0 !important;
        flex: 1;
      }
      .draw-wheel-frame {
        width: min(78vw, 340px);
      }
      .draw-winner-ticket {
        font-size: clamp(2.1rem, 9vw, 3.4rem);
        padding: 14px 10px;
      }
    }

    /* ── Fullscreen Projection Wheel & Winner Stage (#drawStageOverlay) ────── */
    .draw-stage-overlay {
      display: none;
      position: fixed;
      inset: 0;
      z-index: 9999;
      background:
        radial-gradient(circle at 50% 25%, rgba(0, 212, 255, 0.11), transparent 52%),
        radial-gradient(circle at 80% 80%, rgba(255, 107, 26, 0.08), transparent 45%),
        linear-gradient(180deg, #040913 0%, #071526 55%, #040913 100%);
      color: #f8fafc;
      flex-direction: column;
      justify-content: space-between;
      padding: clamp(16px, 2.5vw, 32px);
      overflow-y: auto;
      user-select: none;
    }
    .draw-stage-overlay.open {
      display: flex;
    }
    .draw-stage-test-ribbon {
      background: rgba(251, 191, 36, 0.16);
      border: 1px solid rgba(251, 191, 36, 0.55);
      color: #fde68a;
      text-align: center;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: .82rem;
      font-weight: 800;
      letter-spacing: .12em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    .draw-stage-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .draw-stage-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .draw-stage-brand .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #ff6b1a;
      box-shadow: 0 0 12px #ff6b1a;
    }
    .draw-stage-session-title {
      font-size: clamp(1rem, 2vw, 1.35rem);
      font-weight: 800;
      letter-spacing: .04em;
      color: #ffffff;
    }
    .draw-stage-session-sub {
      font-size: .78rem;
      color: #94a3b8;
      letter-spacing: .08em;
      text-transform: uppercase;
    }
    .draw-stage-center {
      flex: 1;
      display: grid;
      grid-template-columns: minmax(280px, 520px) minmax(280px, 460px);
      align-items: center;
      justify-content: center;
      gap: clamp(24px, 4vw, 64px);
      margin: auto 0;
      padding: 12px 0;
    }
    @media (max-width: 960px) {
      .draw-stage-center {
        grid-template-columns: 1fr;
        justify-items: center;
      }
    }
    .draw-wheel-frame {
      position: relative;
      width: min(82vw, 480px);
      aspect-ratio: 1;
      display: grid;
      place-items: center;
    }
    .draw-wheel-pointer {
      position: absolute;
      top: -12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 5;
      width: 0;
      height: 0;
      border-left: 16px solid transparent;
      border-right: 16px solid transparent;
      border-top: 30px solid #ff6b1a;
      filter: drop-shadow(0 4px 12px rgba(255, 107, 26, 0.7));
    }
    #drawWheelCanvas {
      width: 100%;
      height: 100%;
      display: block;
      border-radius: 50%;
      box-shadow:
        0 0 0 6px rgba(13, 32, 53, 0.95),
        0 0 0 8px rgba(0, 212, 255, 0.35),
        0 24px 70px rgba(0, 0, 0, 0.75);
    }
    .draw-wheel-countdown {
      position: absolute;
      inset: 0;
      display: none;
      place-items: center;
      z-index: 6;
      pointer-events: none;
    }
    .draw-wheel-countdown.active {
      display: grid;
    }
    .draw-wheel-countdown-num {
      width: clamp(104px, 22vw, 146px);
      height: clamp(104px, 22vw, 146px);
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: rgba(4, 10, 20, 0.90);
      border: 3px solid #00d4ff;
      box-shadow: 0 0 42px rgba(0, 212, 255, 0.55), inset 0 0 18px rgba(0, 212, 255, 0.18);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(3rem, 7vw, 4.6rem);
      font-weight: 900;
      color: #ffffff;
      text-shadow: 0 0 24px rgba(0, 212, 255, 0.65);
      animation: drawCountdownPop .42s cubic-bezier(.22, 1, .36, 1);
    }
    @keyframes drawCountdownPop {
      0% { transform: scale(1.32); opacity: .25; }
      100% { transform: scale(1); opacity: 1; }
    }
    .draw-winner-panel {
      background: linear-gradient(145deg, rgba(13, 32, 53, 0.85), rgba(7, 21, 38, 0.92));
      border: 1px solid rgba(130, 164, 196, 0.28);
      border-radius: 20px;
      padding: clamp(24px, 3.5vw, 44px);
      text-align: center;
      box-shadow: 0 26px 80px rgba(0, 0, 0, 0.55);
      width: 100%;
      max-width: 460px;
    }
    .draw-winner-panel.revealed {
      border-color: rgba(0, 212, 255, 0.65);
      box-shadow: 0 26px 80px rgba(0, 0, 0, 0.65), 0 0 45px rgba(0, 212, 255, 0.18);
    }
    .draw-winner-eyebrow {
      font-size: .82rem;
      font-weight: 800;
      letter-spacing: .2em;
      text-transform: uppercase;
      color: #94a3b8;
      margin-bottom: 14px;
    }
    .draw-winner-panel.revealed .draw-winner-eyebrow {
      color: #00d4ff;
    }
    .draw-winner-ticket {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: clamp(2.8rem, 6.2vw, 5.2rem);
      font-weight: 900;
      letter-spacing: .06em;
      color: #ffffff;
      line-height: 1.08;
      padding: 18px 14px;
      border-radius: 14px;
      background: rgba(4, 10, 20, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.1);
      word-break: break-all;
      text-shadow: 0 0 28px rgba(0, 212, 255, 0.35);
    }
    .draw-winner-panel.revealed .draw-winner-ticket {
      border-color: rgba(255, 107, 26, 0.65);
      color: #ffffff;
      text-shadow: 0 0 32px rgba(255, 107, 26, 0.45);
    }
    .draw-winner-meta {
      margin-top: 16px;
      font-size: .78rem;
      color: #718096;
      letter-spacing: .04em;
    }
    .draw-stage-bottom {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      padding-top: 14px;
    }
`;

export const drawAdminHtml = `
    <!-- Event Draw (Çekiliş Yönetimi — Sunum Modu Ana Çalışma Alanı) -->
    <div class="page active" id="page-draw">
      <div class="page-header">
        <div>
          <h1>Çekiliş Yönetimi</h1>
          <p class="page-sub">Etkinlik oturumlarını seçin, canlı bilet katılımlarını takip edin, çark çekilişini ve çekiliş defterini yönetin.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" id="btnToggleDrawNames" onclick="toggleDrawNamesVisibility()">👁️ İsimleri Göster</button>
          <button type="button" class="btn btn-secondary" id="btnDeactivateAllSessions" onclick="deactivateAllDrawSessions()" style="display:none;">⏸️ Aktif Oturumu Kapat</button>
          <button type="button" class="btn btn-primary" onclick="openCreateSessionModal()">+ Yeni Oturum</button>
        </div>
      </div>

      <div class="draw-subtabs" role="tablist">
        <button type="button" class="draw-subtab-btn active" id="drawTabSessionsBtn" onclick="switchDrawSubtab('sessions')">🎯 Oturumlar & Yönetim</button>
        <button type="button" class="draw-subtab-btn" id="drawTabHistoryBtn" onclick="switchDrawSubtab('history')">📜 Çekiliş Geçmişi (Defter)</button>
      </div>

      <!-- Subview 1: Sessions Overview & Active Session Management -->
      <div id="drawSubviewSessions">
        <!-- Session Selector View -->
        <div id="drawSessionsListWrap">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:10px;flex-wrap:wrap;">
            <span style="font-size:.76rem;color:var(--muted);">Bir oturum seçtiğinizde o oturum otomatik olarak <b>aktif</b> olur ve QR kodu okutan katılımcılar bu oturuma kaydedilir.</span>
          </div>
          <div class="draw-sessions-grid" id="drawSessionsGrid"></div>
        </div>

        <!-- Selected Session Management View -->
        <div id="drawSessionDetailWrap" style="display:none;">
          <div class="draw-detail-header">
            <div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <h2 id="drawDetailSessionName" style="font-size:1.12rem;font-weight:700;color:#fff;">—</h2>
                <span id="drawDetailStatusBadge" class="badge badge-inactive">—</span>
              </div>
              <p id="drawDetailSubInfo" style="font-size:.76rem;color:var(--muted);margin-top:4px;">—</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <select id="drawRoundSelector" onchange="onDrawRoundSelectorChange()" style="padding:6px 10px;background:var(--panel2);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:.76rem;"></select>
              <button class="btn btn-secondary" onclick="backToDrawSessionsList()">⇄ Oturum Değiştir</button>
            </div>
          </div>

          <div class="draw-kpi-strip">
            <div class="draw-kpi-box">
              <div class="kpi-label">AKTİF OTURUM DURUMU</div>
              <div class="kpi-val" id="drawKpiActiveState" style="font-size:.98rem;">—</div>
            </div>
            <div class="draw-kpi-box">
              <div class="kpi-label">KATILIM DÖNEMİ</div>
              <div class="kpi-val" id="drawKpiRoundNum">—</div>
            </div>
            <div class="draw-kpi-box">
              <div class="kpi-label">DÖNEM KATILIMCI / BİLET</div>
              <div class="kpi-val" id="drawKpiEntryCount" style="color:var(--signal);">0</div>
            </div>
          </div>

          <!-- Completed/Canceled Real Draw Banner for Selected Round -->
          <div id="drawRoundResultBanner" class="draw-result-banner" style="display:none;"></div>

          <!-- Primary Draw Controls -->
          <div class="draw-action-bar" id="drawActionToolbar">
            <div id="drawActionHint" style="font-size:.78rem;color:var(--muted);"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;" id="drawActionButtons"></div>
          </div>

          <!-- Secondary / Rare Draw Controls (Collapsible) -->
          <details class="draw-secondary-panel" id="drawSecondaryActionsPanel" style="display:none;">
            <summary id="drawSecondaryActionsSummary">⚙️ Diğer İşlemler</summary>
            <div class="draw-secondary-panel-body">
              <span id="drawSecondaryActionsHint" style="font-size:.75rem;color:var(--muted);"></span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;" id="drawSecondaryActionButtons"></div>
            </div>
          </details>

          <!-- Participant List Card -->
          <div class="table-card" style="margin-bottom:18px;">
            <div class="table-card-header" style="flex-wrap:wrap;gap:10px;">
              <span class="card-title" id="drawEntriesCardTitle">Katılımcı Listesi</span>
              <div class="draw-entry-search-wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input
                  type="text"
                  id="drawEntrySearchInput"
                  placeholder="Bilet no veya ad soyad ara..."
                  oninput="onDrawEntrySearchInput()"
                  style="padding:5px 10px;background:rgba(255,255,255,.04);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:.75rem;min-width:200px;outline:none;"
                />
                <button class="btn btn-secondary btn-sm" onclick="refreshCurrentDrawSession()">🔄 Yenile</button>
              </div>
            </div>
            <div class="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>BİLET NUMARASI</th>
                    <th>AD SOYAD</th>
                    <th>KATILIM TARİHİ / SAATİ</th>
                  </tr>
                </thead>
                <tbody id="drawEntriesTableBody"></tbody>
              </table>
            </div>
          </div>

          <!-- Session Draw History Mini Table (Collapsible) -->
          <details class="draw-secondary-panel" id="drawSessionHistoryPanel">
            <summary>📜 Bu Oturumdaki Çekilişler</summary>
            <div class="table-card">
              <div class="table-card-header">
                <span class="card-title">Oturum Çekiliş Kayıtları</span>
                <button class="btn btn-secondary btn-sm" onclick="openHistoryForCurrentSession()">Tüm Geçmişte Gör →</button>
              </div>
              <div class="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>ÇEKİLİŞ #</th>
                      <th>DÖNEM</th>
                      <th>TÜR</th>
                      <th>DURUM</th>
                      <th>KAZANAN BİLET</th>
                      <th>KAZANAN AD SOYAD</th>
                      <th>BİLET SAYISI</th>
                      <th>TARİH / SAAT</th>
                      <th>İŞLEM</th>
                    </tr>
                  </thead>
                  <tbody id="drawSessionHistoryBody"></tbody>
                </table>
              </div>
            </div>
          </details>
        </div>
      </div>

      <!-- Subview 2: Global Draw History & Audit Ledger -->
      <div id="drawSubviewHistory" style="display:none;">
        <div class="draw-filter-bar">
          <input
            type="text"
            id="drawHistorySearch"
            placeholder="Bilet numarası veya kazanan adı ara..."
            oninput="debouncedLoadDrawHistory()"
          />
          <select id="drawHistorySessionFilter" onchange="loadDrawHistory()">
            <option value="">Tüm Oturumlar</option>
          </select>
          <input
            type="number"
            id="drawHistoryRoundFilter"
            min="1"
            placeholder="Dönem No (Tümü)"
            oninput="debouncedLoadDrawHistory()"
          />
          <select id="drawHistoryTypeFilter" onchange="loadDrawHistory()">
            <option value="all">Tür: Gerçek + Test</option>
            <option value="real">Sadece Gerçek Çekilişler</option>
            <option value="test">Sadece Test Çekilişleri</option>
          </select>
          <select id="drawHistoryStatusFilter" onchange="loadDrawHistory()">
            <option value="all">Durum: Tümü</option>
            <option value="completed">Tamamlananlar</option>
            <option value="canceled">İptal / Sıfırlananlar</option>
          </select>
        </div>

        <div class="table-card" style="margin-bottom:18px;">
          <div class="table-card-header">
            <span class="card-title">Çekiliş Geçmişi Defteri</span>
            <button class="btn btn-secondary btn-sm" onclick="loadDrawHistory()">🔄 Yenile</button>
          </div>
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>SIRA</th>
                  <th>OTURUM & DÖNEM</th>
                  <th>TÜR</th>
                  <th>DURUM</th>
                  <th>KAZANAN BİLET</th>
                  <th>KAZANAN AD SOYAD</th>
                  <th>KATILIMCI & HAVUZ HASH</th>
                  <th>TARİH / SAAT</th>
                  <th>YÖNETİCİ</th>
                  <th>İŞLEM</th>
                </tr>
              </thead>
              <tbody id="drawHistoryTableBody"></tbody>
            </table>
          </div>
        </div>

        <details class="draw-secondary-panel" id="drawAuditLogPanel">
          <summary>🛡️ Yönetici İşlem ve Reset Kayıtları (Denetim İzi)</summary>
          <div class="table-card">
            <div class="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>TARİH / SAAT</th>
                    <th>OTURUM</th>
                    <th>İŞLEM</th>
                    <th>NEDEN / AÇIKLAMA</th>
                    <th>YÖNETİCİ</th>
                  </tr>
                </thead>
                <tbody id="drawAuditTableBody"></tbody>
              </table>
            </div>
          </div>
        </details>
      </div>
    </div>
`;

export const drawAdminModals = `
<!-- Draw: Create Session Modal -->
<div class="modal-backdrop" id="drawCreateSessionModal">
  <div class="modal" style="max-width:440px;">
    <h3>Yeni Çekiliş Oturumu Oluştur</h3>
    <div class="form-field">
      <label>OTURUM ADI *</label>
      <input id="drawNewSessionName" placeholder="Örn: Oturum 1" onkeydown="if(event.key==='Enter'){event.preventDefault();submitCreateDrawSession();}" />
    </div>
    <div class="form-field">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--text);font-size:.78rem;">
        <input type="checkbox" id="drawNewSessionActivate" checked />
        Oluşturulduğunda hemen aktif oturum yap ve katılıma aç
      </label>
    </div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal('drawCreateSessionModal')">İptal</button>
      <button class="btn btn-primary" id="btnCreateDrawSession" onclick="submitCreateDrawSession()">Oluştur</button>
    </div>
  </div>
</div>

<!-- Draw: Start Real Draw Confirmation Modal -->
<div class="modal-backdrop" id="drawConfirmStartModal">
  <div class="modal" style="max-width:460px;">
    <h3>🎯 Gerçek Çekilişi Başlat</h3>
    <p style="font-size:.8rem;color:var(--text);line-height:1.6;margin-bottom:14px;">
      <b id="drawConfirmSessionLabel" style="color:var(--signal);"></b> için gerçek çekiliş başlatmak üzeresiniz.
    </p>
    <div style="background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:.78rem;line-height:1.65;">
      <div>• Katılım Dönemi: <b id="drawConfirmRoundLabel">—</b></div>
      <div>• Havuzdaki Bilet Sayısı: <b id="drawConfirmCountLabel" style="color:var(--signal);">0</b></div>
      <div id="drawConfirmWarningNote" style="color:var(--warn);margin-top:6px;">⚠️ Çekiliş başladığı anda bu katılım dönemi otomatik kapanır, yeni kayıt alınmaz ve sunucu tarafında kalıcı kazanan belirlenir.</div>
    </div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal('drawConfirmStartModal')">Vazgeç</button>
      <button class="btn btn-primary" id="btnConfirmStartRealDraw" onclick="executeDrawNow('real')">Onayla ve Çarkı Başlat</button>
    </div>
  </div>
</div>

<!-- Draw: Reset / Cancel Draw & Start Empty New Round Modal -->
<div class="modal-backdrop" id="drawResetModal">
  <div class="modal" style="max-width:480px;">
    <h3>🔄 Çekilişi İptal Et ve Yeni Katılım Dönemi Aç</h3>
    <p style="font-size:.78rem;color:var(--muted);line-height:1.6;margin-bottom:14px;">
      Önceki çekiliş kaydı ve kazanan bilgisi geçmiş defterinde <b>silinmeden</b> "İptal Edildi" olarak korunacaktır.
      Bu oturum için <b>tamamen boş yeni bir katılım dönemi</b> oluşturulacak ve eski bilet havuzu yeni çekilişte kesinlikle kullanılmayacaktır.
    </p>
    <input type="hidden" id="drawResetResultId" value="" />
    <div class="form-field">
      <label>İPTAL / SIFIRLAMA NEDENİ * (ZORUNLU)</label>
      <textarea id="drawResetReasonInput" placeholder="Örn: Kazanan katılımcı salonda bulunmadığı / çekiliş yanlışlıkla başlatıldığı için iptal edildi."></textarea>
    </div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick="closeModal('drawResetModal')">Vazgeç</button>
      <button class="btn btn-danger" id="btnConfirmResetDraw" onclick="submitDrawReset()">İptal Et ve Boş Dönem Başlat</button>
    </div>
  </div>
</div>
`;

export const drawStageOverlayHtml = `
<!-- Full-Viewport Projection Wheel & Winner Screen (NO PERSONAL NAMES EVER DISPLAYED) -->
<div class="draw-stage-overlay" id="drawStageOverlay" role="dialog" aria-modal="true" aria-label="Çekiliş Ekranı">
  <div>
    <div id="drawStageTestRibbon" class="draw-stage-test-ribbon" style="display:none;">
      🧪 TEST ÇEKİLİŞİ — SİMÜLASYON GÖRÜNÜMÜ (GERÇEK SONUÇ DEĞİLDİR)
    </div>
    <div class="draw-stage-top">
      <div class="draw-stage-brand">
        <span class="dot"></span>
        <div>
          <div class="draw-stage-session-title" id="drawStageSessionTitle">SASTEK ÇEKİLİŞ</div>
          <div class="draw-stage-session-sub" id="drawStageSessionSub">—</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" class="btn btn-secondary" onclick="toggleStageFullscreen()">⛶ Tam Ekran</button>
        <button type="button" class="btn btn-secondary" id="btnCloseStageOverlay" onclick="exitDrawStageOverlay()">← Yönetim Ekranına Dön</button>
      </div>
    </div>
  </div>

  <div class="draw-stage-center">
    <div class="draw-wheel-frame">
      <div class="draw-wheel-pointer" aria-hidden="true"></div>
      <canvas id="drawWheelCanvas" width="760" height="760"></canvas>
      <div class="draw-wheel-countdown" id="drawWheelCountdown" aria-live="polite">
        <div class="draw-wheel-countdown-num" id="drawWheelCountdownNum">3</div>
      </div>
    </div>

    <div class="draw-winner-panel" id="drawWinnerPanel">
      <div class="draw-winner-eyebrow" id="drawWinnerEyebrow">ÇARK DÖNÜYOR…</div>
      <div class="draw-winner-ticket" id="drawWinnerTicketDisplay">•••••</div>
      <div class="draw-winner-meta" id="drawWinnerMetaInfo"></div>
    </div>
  </div>

  <div class="draw-stage-bottom">
    <span style="font-size:.74rem;color:#64748b;letter-spacing:.06em;">SASTEK // SAVUNMA SANAYİİ VE TEKNOLOJİLERİ KULÜBÜ</span>
    <span id="drawStagePoolBadge" style="font-size:.74rem;color:#94a3b8;"></span>
  </div>
</div>
`;

export const drawAdminModalsAndStage = drawAdminModals + drawStageOverlayHtml;

export const drawAdminScript = `
// ── Event Draw (Çekiliş Yönetimi) Client Controller ──────────────────────────
let drawSessionsCache = [];
let currentDrawSessionId = null;
let currentDrawSelectedRoundId = null;
let currentDrawDetailData = null;
let lastDrawHistoryData = null;
let drawShowNames = false; // Her açılış ve yenilemede varsayılan olarak gizli (•••)
let drawPollTimer = null;
let drawSearchDebounceTimer = null;
let drawHistoryDebounceTimer = null;

// Wheel state
let activeStageData = null;
let wheelAnimFrameId = null;
let wheelCountdownTimer = null;
let wheelIsSpinning = false;
let currentWheelRotation = 0;

function formatMaskedName(name) {
  if (drawShowNames) return escapeHtml(name || '—');
  return '<span style="color:var(--muted);letter-spacing:.12em;" title="İsim gizli (Üstteki İsimleri Göster düğmesiyle açabilirsiniz)">•••</span>';
}

function syncDrawNamesToggleButton() {
  const btn = document.getElementById('btnToggleDrawNames');
  if (!btn) return;
  btn.textContent = drawShowNames ? '🙈 İsimleri Gizle' : '👁️ İsimleri Göster';
}

function toggleDrawNamesVisibility() {
  drawShowNames = !drawShowNames;
  syncDrawNamesToggleButton();
  if (currentDrawDetailData) renderDrawSessionDetail(currentDrawDetailData);
  if (lastDrawHistoryData) renderDrawHistoryData(lastDrawHistoryData);
}

function stopDrawPolling() {
  if (drawPollTimer) {
    clearInterval(drawPollTimer);
    drawPollTimer = null;
  }
}

function clearDrawClientCaches() {
  stopDrawPolling();
  clearTimeout(drawSearchDebounceTimer);
  clearTimeout(drawHistoryDebounceTimer);
  drawSessionsCache = [];
  currentDrawSessionId = null;
  currentDrawSelectedRoundId = null;
  currentDrawDetailData = null;
  lastDrawHistoryData = null;
  drawShowNames = false;
  syncDrawNamesToggleButton();

  // Reset UI view back to Sessions overview and purge any previously rendered participant/winner DOM
  const detailWrap = document.getElementById('drawSessionDetailWrap');
  const listWrap = document.getElementById('drawSessionsListWrap');
  const subSessions = document.getElementById('drawSubviewSessions');
  const subHistory = document.getElementById('drawSubviewHistory');
  const tabSessionsBtn = document.getElementById('drawTabSessionsBtn');
  const tabHistoryBtn = document.getElementById('drawTabHistoryBtn');
  if (detailWrap) detailWrap.style.display = 'none';
  if (listWrap) listWrap.style.display = 'block';
  if (subSessions) subSessions.style.display = 'block';
  if (subHistory) subHistory.style.display = 'none';
  tabSessionsBtn?.classList.add('active');
  tabHistoryBtn?.classList.remove('active');

  const entrySearch = document.getElementById('drawEntrySearchInput');
  const histSearch = document.getElementById('drawHistorySearch');
  if (entrySearch) entrySearch.value = '';
  if (histSearch) histSearch.value = '';

  const resultBanner = document.getElementById('drawRoundResultBanner');
  if (resultBanner) {
    resultBanner.style.display = 'none';
    resultBanner.innerHTML = '';
  }
  for (const id of [
    'drawEntriesTableBody',
    'drawSessionHistoryBody',
    'drawHistoryTableBody',
    'drawAuditTableBody',
    'drawSecondaryActionButtons',
  ]) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  }
  for (const id of [
    'drawSecondaryActionsPanel',
    'drawSessionHistoryPanel',
    'drawAuditLogPanel',
  ]) {
    const panel = document.getElementById(id);
    if (panel) panel.open = false;
  }
  const secPanel = document.getElementById('drawSecondaryActionsPanel');
  if (secPanel) secPanel.style.display = 'none';
}

function startDrawPollingIfNeeded() {
  stopDrawPolling();
  drawPollTimer = setInterval(() => {
    if (document.hidden) return;
    if (typeof isPresentationManageOpen === 'function') {
      if (!isPresentationManageOpen()) return;
    } else if (typeof isDeveloperMode === 'function' && isDeveloperMode()) {
      return;
    }
    const drawPage = document.getElementById('page-draw');
    const stageOpen = document.getElementById('drawStageOverlay')?.classList.contains('open');
    if (!drawPage || stageOpen) return;
    if (currentDrawSessionId && document.getElementById('drawSessionDetailWrap')?.style.display !== 'none') {
      loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId, true);
    }
  }, 4000);
}

async function loadDrawModule() {
  await loadDrawSessionsList();
  startDrawPollingIfNeeded();
}

function switchDrawSubtab(tab) {
  const isSessions = tab === 'sessions';
  document.getElementById('drawTabSessionsBtn')?.classList.toggle('active', isSessions);
  document.getElementById('drawTabHistoryBtn')?.classList.toggle('active', !isSessions);
  document.getElementById('drawSubviewSessions').style.display = isSessions ? 'block' : 'none';
  document.getElementById('drawSubviewHistory').style.display = isSessions ? 'none' : 'block';
  if (!isSessions) {
    populateHistorySessionFilter();
    loadDrawHistory();
  } else {
    loadDrawSessionsList();
  }
}

async function loadDrawSessionsList() {
  try {
    const res = await fetch('/api/draw/admin/sessions', { credentials: 'include' });
    if (!res.ok) {
      if (res.status === 401) window.location.href = '/admin/';
      throw new Error('HTTP ' + res.status);
    }
    drawSessionsCache = await res.json();
    if (!Array.isArray(drawSessionsCache)) drawSessionsCache = [];

    const hasActive = drawSessionsCache.some(s => Number(s.is_active) === 1);
    const deactBtn = document.getElementById('btnDeactivateAllSessions');
    if (deactBtn) deactBtn.style.display = hasActive ? 'inline-flex' : 'none';

    renderDrawSessionsGrid();
    populateHistorySessionFilter();
  } catch (err) {
    toast('Çekiliş oturumları yüklenemedi', 'error');
  }
}

function renderDrawSessionsGrid() {
  const grid = document.getElementById('drawSessionsGrid');
  if (!grid) return;

  if (!drawSessionsCache.length) {
    grid.innerHTML = \`
      <div class="stat-card" style="grid-column:1/-1;text-align:center;padding:36px 20px;">
        <h3 style="font-size:.98rem;color:#fff;margin-bottom:6px;">Henüz Çekiliş Oturumu Oluşturulmadı</h3>
        <p style="font-size:.8rem;color:var(--muted);margin-bottom:16px;">Etkinlik çekilişini başlatmak için "Oturum 1", "Oturum 2" gibi ilk oturumunuzu oluşturun.</p>
        <button class="btn btn-primary" onclick="openCreateSessionModal()">+ İlk Oturumu Oluştur</button>
      </div>
    \`;
    return;
  }

  grid.innerHTML = drawSessionsCache.map(s => {
    const isActive = Number(s.is_active) === 1;
    const roundStatus = s.current_round_status || 'open';
    const isTakingEntries = isActive && roundStatus === 'open';
    let badgeHtml = '<span class="badge badge-standard">○ Pasif</span>';
    if (isTakingEntries) {
      badgeHtml = '<span class="badge badge-active">● AKTİF — Katılım Açık</span>';
    } else if (isActive && roundStatus === 'completed') {
      badgeHtml = '<span class="badge badge-platinum">● AKTİF — Çekiliş Tamamlandı</span>';
    } else if (roundStatus === 'completed') {
      badgeHtml = '<span class="badge badge-gold">✓ Tamamlandı</span>';
    }

    return \`
      <div class="draw-session-card \${isActive ? 'is-active-session' : ''}">
        <div class="draw-session-card-head">
          <h3>\${escapeHtml(s.name)}</h3>
          \${badgeHtml}
        </div>
        <div class="draw-session-meta">
          <div>Dönem<b>\${s.current_round_number || 1}. Dönem</b></div>
          <div> Mevcut Bilet<b>\${s.current_entry_count || 0}</b></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:auto;flex-wrap:wrap;">
          <button class="btn \${isActive ? 'btn-primary' : 'btn-secondary'}" style="flex:1;justify-content:center;" onclick="selectAndActivateDrawSession(\${s.id})">
            \${isActive ? '⚙️ Yönetime Gir' : '⚡ Oturumu Seç & Aktif Et'}
          </button>
          \${!isActive ? \`<button class="btn btn-ghost btn-sm" onclick="inspectDrawSessionWithoutActivating(\${s.id})" title="Aktif oturumu değiştirmeden incele">İncele</button>\` : ''}
          <button class="btn btn-danger btn-sm" \${isActive ? 'disabled style="opacity:.4;cursor:not-allowed;" title="Aktif oturum kaldırılamaz; önce pasife alın"' : \`onclick="removeDrawSession(\${s.id})" title="Oturumu listeden kaldır"\`}>🗑️</button>
        </div>
      </div>
    \`;
  }).join('');
}

async function removeDrawSession(sessionId) {
  const target = (drawSessionsCache || []).find(s => Number(s.id) === Number(sessionId));
  const label = target ? target.name : ('Oturum #' + sessionId);
  if (target && Number(target.is_active) === 1) {
    toast('Aktif oturum kaldırılamaz. Önce aktif oturumu kapatın.', 'error');
    return;
  }
  const msg = \`"\${label}" oturumunu listeden kaldırmak istiyor musunuz?\\n\\nGeçmiş çekiliş ve denetim kayıtları veritabanında korunacaktır.\`;
  if (!confirm(msg)) return;

  try {
    const r = await fetch(\`/api/draw/admin/sessions/\${Number(sessionId)}\`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast(data.error || 'Oturum kaldırılamadı', 'error');
      return;
    }
    toast(\`"\${label}" kaldırıldı ✓\`);
    if (Number(currentDrawSessionId) === Number(sessionId)) {
      currentDrawSessionId = null;
      currentDrawSelectedRoundId = null;
      currentDrawDetailData = null;
      const detWrap = document.getElementById('drawSessionDetailWrap');
      const listWrap = document.getElementById('drawSessionsListWrap');
      if (detWrap) detWrap.style.display = 'none';
      if (listWrap) listWrap.style.display = 'block';
    }
    await loadDrawSessionsList();
  } catch {
    toast('Sunucu bağlantı hatası', 'error');
  }
}

function openCreateSessionModal() {
  const nextIdx = (drawSessionsCache?.length || 0) + 1;
  const input = document.getElementById('drawNewSessionName');
  if (input) input.value = 'Oturum ' + nextIdx;
  const cb = document.getElementById('drawNewSessionActivate');
  if (cb) cb.checked = true;
  openModal('drawCreateSessionModal');
  setTimeout(() => input?.focus(), 60);
}

async function submitCreateDrawSession() {
  const nameInput = document.getElementById('drawNewSessionName');
  const activateCb = document.getElementById('drawNewSessionActivate');
  const btn = document.getElementById('btnCreateDrawSession');
  const name = (nameInput?.value || '').trim();
  const activate = Boolean(activateCb?.checked);

  if (!name) {
    toast('Lütfen oturum adını girin', 'error');
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Oluşturuluyor...'; }
  try {
    const r = await fetch('/api/draw/admin/sessions', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, activate })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast(data.error || 'Oturum oluşturulamadı', 'error');
      return;
    }
    closeModal('drawCreateSessionModal');
    toast(activate ? \`"\${name}" oluşturuldu ve aktif edildi ✓\` : \`"\${name}" oluşturuldu ✓\`);
    await loadDrawSessionsList();
    if (data.session_id && activate) {
      openDrawSessionDetailView(data.session_id);
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Oluştur'; }
  }
}

async function selectAndActivateDrawSession(sessionId) {
  const target = drawSessionsCache.find(s => s.id === sessionId);
  if (target && Number(target.is_active) !== 1) {
    const r = await fetch(\`/api/draw/admin/sessions/\${sessionId}/activate\`, {
      method: 'POST',
      credentials: 'include'
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast(data.error || 'Oturum aktif edilemedi', 'error');
      return;
    }
    toast(\`"\${target.name}" aktif oturum olarak seçildi ✓\`);
    await loadDrawSessionsList();
  }
  openDrawSessionDetailView(sessionId);
}

function inspectDrawSessionWithoutActivating(sessionId) {
  openDrawSessionDetailView(sessionId);
}

async function deactivateAllDrawSessions() {
  if (!confirm('Aktif çekiliş oturumunu kapatmak istiyor musunuz?\\n\\nMevcut katılımcı kayıtları korunur; cekilis.sastek.org adresinde "Şu anda aktif bir çekiliş bulunmamaktadır" mesajı gösterilir.')) return;
  const r = await fetch('/api/draw/admin/sessions/deactivate', {
    method: 'POST',
    credentials: 'include'
  });
  if (r.ok) {
    toast('Aktif oturum pasife alındı ✓');
    await loadDrawSessionsList();
    if (currentDrawSessionId && document.getElementById('drawSessionDetailWrap').style.display !== 'none') {
      loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
    }
  } else {
    toast('İşlem başarısız', 'error');
  }
}

function openDrawSessionDetailView(sessionId) {
  currentDrawSessionId = sessionId;
  currentDrawSelectedRoundId = null;
  const searchEl = document.getElementById('drawEntrySearchInput');
  if (searchEl) searchEl.value = '';
  document.getElementById('drawSessionsListWrap').style.display = 'none';
  document.getElementById('drawSessionDetailWrap').style.display = 'block';
  loadDrawSessionDetail(sessionId, null);
}

function backToDrawSessionsList() {
  currentDrawSessionId = null;
  currentDrawSelectedRoundId = null;
  document.getElementById('drawSessionDetailWrap').style.display = 'none';
  document.getElementById('drawSessionsListWrap').style.display = 'block';
  loadDrawSessionsList();
}

function refreshCurrentDrawSession() {
  if (currentDrawSessionId) {
    loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
  }
}

function onDrawRoundSelectorChange() {
  const sel = document.getElementById('drawRoundSelector');
  currentDrawSelectedRoundId = sel?.value ? Number(sel.value) : null;
  if (currentDrawSessionId) {
    loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
  }
}

function onDrawEntrySearchInput() {
  clearTimeout(drawSearchDebounceTimer);
  drawSearchDebounceTimer = setTimeout(() => {
    if (currentDrawSessionId) {
      loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId, true);
    }
  }, 220);
}

async function loadDrawSessionDetail(sessionId, roundId = null, silent = false) {
  try {
    const searchVal = (document.getElementById('drawEntrySearchInput')?.value || '').trim();
    const params = new URLSearchParams();
    if (roundId) params.set('round_id', String(roundId));
    if (searchVal) params.set('search', searchVal);

    const r = await fetch(\`/api/draw/admin/sessions/\${sessionId}?\${params.toString()}\`, {
      credentials: 'include'
    });
    if (!r.ok) {
      if (r.status === 401) window.location.href = '/admin/';
      throw new Error('HTTP ' + r.status);
    }
    const data = await r.json();
    currentDrawDetailData = data;
    if (data.selected_round) {
      currentDrawSelectedRoundId = data.selected_round.id;
    }
    renderDrawSessionDetail(data);
  } catch (err) {
    if (!silent) toast('Oturum detayları yüklenemedi', 'error');
  }
}

function renderDrawSessionDetail(data) {
  const {
    session,
    rounds,
    selected_round,
    total_entries_in_round,
    remaining_eligible_count,
    completed_real_draws_in_round,
    won_entry_ids,
    entries,
    selected_round_real_draw,
    session_draws,
  } = data;
  const isActive = Number(session.is_active) === 1;
  const latestRoundId = rounds[0]?.id;
  const isViewingLatestRound = !selected_round || selected_round.id === latestRoundId;
  const roundStatus = selected_round?.status || 'open';
  const remainingCount = Number(remaining_eligible_count ?? total_entries_in_round ?? 0);
  const completedCount = Number(completed_real_draws_in_round ?? 0);
  const wonEntrySet = new Set((won_entry_ids || []).map(Number));

  document.getElementById('drawDetailSessionName').textContent = session.name;

  const badge = document.getElementById('drawDetailStatusBadge');
  if (isActive && roundStatus === 'open' && isViewingLatestRound) {
    badge.className = 'badge badge-active';
    badge.textContent = '● AKTİF — Katılım Açık';
  } else if (isActive && roundStatus === 'completed') {
    badge.className = 'badge badge-platinum';
    badge.textContent = '● AKTİF OTURUM — Çekiliş Tamamlandı';
  } else if (!isActive) {
    badge.className = 'badge badge-standard';
    badge.textContent = '○ Pasif Oturum (İnceleme Modu)';
  } else {
    badge.className = 'badge badge-inactive';
    badge.textContent = 'Dönem Kapalı';
  }

  document.getElementById('drawDetailSubInfo').textContent =
    isActive && roundStatus === 'open' && isViewingLatestRound
      ? 'QR okutan katılımcılar şu anda bu oturuma kaydediliyor. Çekilişi başlattığınız anda katılım otomatik sona erer.'
      : !isActive
      ? 'Bu oturum şu anda aktif değil; yeni QR kayıtları almıyor.'
      : remainingCount > 0
      ? \`Katılım kilitli (QR kapalı). Mevcut havuzda kalan \${remainingCount} bilet üzerinden yeni hediye çekilişi yapabilir veya boş yeni dönem açabilirsiniz.\`
      : 'Bu katılım dönemindeki tüm biletler çekildi. Yeni katılımcılar için boş yeni katılım dönemi başlatabilirsiniz.';

  // Round selector
  const roundSel = document.getElementById('drawRoundSelector');
  roundSel.innerHTML = (rounds || []).map(r => {
    const stLabel = r.status === 'open' ? 'Açık' : r.status === 'completed' ? 'Tamamlandı' : 'İptal/Sıfırlandı';
    return \`<option value="\${r.id}" \${selected_round && r.id === selected_round.id ? 'selected' : ''}>\${r.round_number}. Katılım Dönemi (\${stLabel} — \${r.entry_count} bilet)</option>\`;
  }).join('');

  // KPIs
  document.getElementById('drawKpiActiveState').innerHTML = isActive
    ? '<span style="color:var(--success)">Aktif Oturum</span>'
    : '<span style="color:var(--muted)">Pasif</span>';
  document.getElementById('drawKpiRoundNum').textContent = selected_round
    ? \`\${selected_round.round_number}. Dönem\`
    : '—';
  document.getElementById('drawKpiEntryCount').textContent =
    (remainingCount !== (total_entries_in_round || 0) || (roundStatus === 'completed' && completedCount > 0))
      ? \`\${total_entries_in_round || 0} (Uygun: \${remainingCount})\`
      : String(total_entries_in_round || 0);

  // Result banner if real draw exists on selected round
  const resultBanner = document.getElementById('drawRoundResultBanner');
  if (selected_round_real_draw) {
    const dr = selected_round_real_draw;
    const isCanceled = dr.draw_status === 'canceled';
    resultBanner.style.display = 'flex';
    resultBanner.className = 'draw-result-banner' + (isCanceled ? ' is-canceled' : '');
    resultBanner.innerHTML = \`
      <div>
        <div style="font-size:.7rem;font-weight:700;letter-spacing:.08em;color:\${isCanceled ? 'var(--error)' : 'var(--signal)'};margin-bottom:4px;">
          \${isCanceled ? '⛔ İPTAL EDİLMİŞ ÇEKİLİŞ SONUCU' : '🏆 BU DÖNEMİN KAZANAN BİLETİ'}
        </div>
        <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;">
          <span class="ticket-mono" style="font-size:1.5rem;color:#fff;">\${escapeHtml(dr.winning_ticket_number)}</span>
          <span style="font-size:.82rem;color:var(--muted);">Katılımcı: <b style="color:var(--text);">\${formatMaskedName(dr.winning_participant_name)}</b></span>
        </div>
        \${isCanceled && dr.cancel_reason ? \`<div style="font-size:.74rem;color:var(--error);margin-top:4px;">İptal Nedeni: \${escapeHtml(dr.cancel_reason)}</div>\` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary" onclick="openStageByResultId(\${dr.id}, true)">🖥️ Sonuç Ekranını Aç</button>
      </div>
    \`;
  } else {
    resultBanner.style.display = 'none';
    resultBanner.innerHTML = '';
  }

  // Primary Action bar + Collapsible Secondary Actions
  const hintEl = document.getElementById('drawActionHint');
  const btnsEl = document.getElementById('drawActionButtons');
  const secPanel = document.getElementById('drawSecondaryActionsPanel');
  const secSummary = document.getElementById('drawSecondaryActionsSummary');
  const secHint = document.getElementById('drawSecondaryActionsHint');
  const secBtns = document.getElementById('drawSecondaryActionButtons');

  if (secPanel) secPanel.style.display = 'none';
  if (secBtns) secBtns.innerHTML = '';
  if (secHint) secHint.textContent = '';

  if (!isViewingLatestRound) {
    hintEl.textContent = 'Geçmiş bir katılım dönemini inceliyorsunuz. İşlem yapmak için güncel döneme geçin.';
    btnsEl.innerHTML = \`<button class="btn btn-secondary" onclick="selectLatestRound()">Güncel Döneme Dön</button>\`;
  } else if (!isActive) {
    hintEl.textContent = 'Bu oturum şu anda pasif. Katılım kabul etmek veya çekiliş başlatmak için oturumu aktif edin.';
    btnsEl.innerHTML = \`
      <button class="btn btn-primary" onclick="selectAndActivateDrawSession(\${session.id})">⚡ Bu Oturumu Aktif Et</button>
    \`;
  } else if (roundStatus === 'open') {
    const canDraw = remainingCount > 0;
    hintEl.textContent = canDraw
      ? 'Katılım devam ediyor. Çekilişi başlattığınızda katılım kapanır ve çark ekranına geçilir.'
      : ((total_entries_in_round || 0) > 0
          ? 'Bu dönemdeki tüm biletler bu oturumda zaten kazandı. Çekiliş için yeni bilet kaydı bekleniyor.'
          : 'Henüz bilet kaydı yok. Çekiliş başlatabilmek için en az 1 katılımcı kaydı gereklidir.');
    btnsEl.innerHTML = \`
      <button class="btn btn-primary" \${!canDraw ? 'disabled style="opacity:.45;cursor:not-allowed"' : ''} onclick="openStartRealDrawModal()">🎯 Gerçek Çekilişi Başlat</button>
    \`;
    if (secPanel && secBtns) {
      secPanel.style.display = 'block';
      if (secSummary) secSummary.textContent = '🧪 Diğer İşlemler — Test Çekilişi';
      if (secHint) secHint.textContent = 'Gerçek havuzu ve katılım dönemini etkilemeden prova çarkı döndürebilirsiniz.';
      secBtns.innerHTML = \`
        <button class="btn btn-secondary" \${!canDraw ? 'disabled style="opacity:.45;cursor:not-allowed"' : ''} onclick="executeDrawNow('test')">🧪 Test Çekilişi Yap</button>
      \`;
    }
  } else {
    const canRepeatDraw = roundStatus === 'completed' && remainingCount > 0;
    hintEl.textContent = canRepeatDraw
      ? \`Bu dönemden \${completedCount} çekiliş yapıldı. Önceki kazananlar hariç kalan \${remainingCount} bilet ile yeni hediye çekilişi yapabilirsiniz.\`
      : 'Bu katılım dönemi tamamlandı. Önceki sonuçları koruyarak yeni boş katılım dönemi başlatabilirsiniz.';
    btnsEl.innerHTML = canRepeatDraw
      ? \`
        <button class="btn btn-primary" onclick="openStartRealDrawModal()">🎯 Aynı Havuzdan Yeni Çekiliş Yap (Kalan: \${remainingCount})</button>
        <button class="btn btn-secondary" onclick="startFreshRoundKeepWinner(\${session.id})">➕ Yeni Boş Katılım Dönemi</button>
      \`
      : \`
        <button class="btn btn-primary" onclick="startFreshRoundKeepWinner(\${session.id})">➕ Yeni Boş Katılım Dönemi Başlat</button>
      \`;
    const hasResettableDraw = selected_round_real_draw && selected_round_real_draw.draw_status !== 'canceled';
    if ((canRepeatDraw || hasResettableDraw) && secPanel && secBtns) {
      secPanel.style.display = 'block';
      if (secSummary) {
        secSummary.textContent = canRepeatDraw && hasResettableDraw
          ? '⚙️ Diğer İşlemler — Test Çekilişi / İptal & Sıfırlama'
          : hasResettableDraw
          ? '🔄 Diğer İşlemler — Çekilişi İptal Et / Sıfırla'
          : '🧪 Diğer İşlemler — Test Çekilişi';
      }
      if (secHint) {
        secHint.textContent = hasResettableDraw
          ? 'Önceki sonuç geçmiş defterinde "İptal Edildi" olarak korunur ve boş yeni dönem açılır.'
          : 'Kalan havuzu etkilemeden prova çarkı döndürebilirsiniz.';
      }
      secBtns.innerHTML = \`
        \${canRepeatDraw ? \`<button class="btn btn-secondary" onclick="executeDrawNow('test')">🧪 Test Çekilişi Yap</button>\` : ''}
        \${hasResettableDraw ? \`<button class="btn btn-danger" onclick="openDrawResetModal(\${selected_round_real_draw.id})">🔄 Çekilişi İptal Et / Sıfırla</button>\` : ''}
      \`;
    }
  }

  // Entries table
  document.getElementById('drawEntriesCardTitle').textContent =
    \`Katılımcı Listesi (\${selected_round ? selected_round.round_number + '. Dönem' : ''} — Toplam \${total_entries_in_round || 0} Bilet)\`;

  const entriesBody = document.getElementById('drawEntriesTableBody');
  if (!entries || !entries.length) {
    entriesBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:32px 0;font-size:.82rem;">Bu dönemde gösterilecek katılımcı kaydı bulunmuyor.</td></tr>';
  } else {
    entriesBody.innerHTML = entries.map((e, idx) => {
      const hasWon = wonEntrySet.has(Number(e.id));
      return \`
      <tr>
        <td style="color:var(--muted);font-size:.73rem;">\${entries.length - idx}</td>
        <td>
          <span class="ticket-mono">\${escapeHtml(e.ticket_number_original)}</span>
          \${hasWon ? ' <span class="badge badge-gold" style="margin-left:6px;">🏆 Kazandı</span>' : ''}
        </td>
        <td><b>\${formatMaskedName(e.participant_name)}</b></td>
        <td style="font-size:.74rem;color:var(--muted);">\${formatTrDateTime(e.created_at)}</td>
      </tr>
    \`;
    }).join('');
  }

  // Session draws history table
  const histBody = document.getElementById('drawSessionHistoryBody');
  if (!session_draws || !session_draws.length) {
    histBody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:28px 0;font-size:.8rem;">Bu oturumda henüz çekiliş kaydı bulunmuyor.</td></tr>';
  } else {
    histBody.innerHTML = session_draws.map(d => \`
      <tr>
        <td><b>#\${d.draw_number}</b></td>
        <td>\${d.round_number}. Dönem</td>
        <td>\${d.draw_type === 'test' ? '<span class="badge badge-gold">🧪 TEST</span>' : '<span class="badge badge-platinum">🎯 GERÇEK</span>'}</td>
        <td>
          \${d.draw_status === 'canceled'
            ? \`<span class="badge badge-inactive" title="\${escapeHtml(d.cancel_reason || '')}">⛔ İptal Edildi</span>\`
            : '<span class="badge badge-active">✓ Tamamlandı</span>'}
        </td>
        <td><span class="ticket-mono">\${escapeHtml(d.winning_ticket_number)}</span></td>
        <td>\${formatMaskedName(d.winning_participant_name)}</td>
        <td>\${d.participant_count}</td>
        <td style="font-size:.73rem;color:var(--muted);">\${formatTrDateTime(d.completed_at)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-secondary btn-sm" onclick="openStageByResultId(\${d.id}, true)">🖥️ Ekran</button>
        </td>
      </tr>
    \`).join('');
  }
}

function selectLatestRound() {
  if (!currentDrawDetailData?.rounds?.length) return;
  currentDrawSelectedRoundId = currentDrawDetailData.rounds[0].id;
  loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
}

function openStartRealDrawModal() {
  if (!currentDrawDetailData?.session || !currentDrawDetailData?.selected_round) return;
  const isRepeat = currentDrawDetailData.selected_round.status === 'completed';
  const totalInRound = Number(currentDrawDetailData.total_entries_in_round || 0);
  const count = Number(currentDrawDetailData.remaining_eligible_count ?? totalInRound);
  if (count <= 0) {
    toast(
      (isRepeat || totalInRound > 0)
        ? 'Bu dönemdeki tüm biletler bu oturumda zaten kazandı'
        : 'Katılımcı havuzu boşken çekiliş başlatılamaz',
      'error'
    );
    return;
  }
  document.getElementById('drawConfirmSessionLabel').textContent = currentDrawDetailData.session.name;
  document.getElementById('drawConfirmRoundLabel').textContent = currentDrawDetailData.selected_round.round_number + '. Katılım Dönemi';
  document.getElementById('drawConfirmCountLabel').textContent = isRepeat
    ? count + ' kalan geçerli bilet'
    : count + ' geçerli bilet';
  const warnEl = document.getElementById('drawConfirmWarningNote');
  if (warnEl) {
    warnEl.textContent = isRepeat
      ? '⚠️ Önceki çekilişlerde kazanan biletler hariç tutularak mevcut kilitli havuzdan yeni bir kazanan belirlenecektir.'
      : '⚠️ Çekiliş başladığı anda bu katılım dönemi otomatik kapanır, yeni kayıt alınmaz ve sunucu tarafında kalıcı kazanan belirlenir.';
  }
  openModal('drawConfirmStartModal');
}

let drawRequestInFlight = false;
async function executeDrawNow(drawType) {
  if (drawRequestInFlight || !currentDrawSessionId) return;
  drawRequestInFlight = true;
  const confirmBtn = document.getElementById('btnConfirmStartRealDraw');
  if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = 'Çekiliş Başlatılıyor...'; }

  try {
    const roundId = currentDrawDetailData?.selected_round?.id ?? null;
    const isRepeat = drawType === 'real' && currentDrawDetailData?.selected_round?.status === 'completed';
    const payload = { draw_type: drawType, round_id: roundId };
    if (isRepeat) {
      payload.allow_repeat = true;
      payload.expected_real_draw_count = Number(currentDrawDetailData?.completed_real_draws_in_round ?? 0);
    }
    const r = await fetch(\`/api/draw/admin/sessions/\${currentDrawSessionId}/draw\`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json().catch(() => ({}));
    closeModal('drawConfirmStartModal');

    if (!r.ok) {
      toast(data.error || 'Çekiliş başlatılamadı', 'error');
      if (data.existing_result_id) {
        openStageByResultId(data.existing_result_id, true);
      }
      await loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
      return;
    }

    await loadDrawSessionDetail(currentDrawSessionId, null, true);
    await loadDrawSessionsList();
    if (data.stage) {
      launchDrawStageOverlay(data.stage, false);
    }
  } catch (err) {
    toast('Sunucu bağlantı hatası', 'error');
  } finally {
    drawRequestInFlight = false;
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = 'Onayla ve Çarkı Başlat'; }
  }
}

function openDrawResetModal(resultId = '') {
  document.getElementById('drawResetResultId').value = resultId ? String(resultId) : '';
  document.getElementById('drawResetReasonInput').value = '';
  openModal('drawResetModal');
  setTimeout(() => document.getElementById('drawResetReasonInput')?.focus(), 60);
}

async function submitDrawReset() {
  if (!currentDrawSessionId) return;
  const reason = (document.getElementById('drawResetReasonInput')?.value || '').trim();
  const resultIdRaw = document.getElementById('drawResetResultId')?.value;
  const btn = document.getElementById('btnConfirmResetDraw');

  if (reason.length < 3) {
    toast('Lütfen en az 3 karakterlik iptal / sıfırlama nedeni girin', 'error');
    return;
  }

  if (!confirm('Önceki çekiliş "İptal Edildi" olarak işaretlenecek ve tamamen BOŞ yeni bir katılım dönemi başlatılacak. Onaylıyor musunuz?')) {
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = 'İşleniyor...'; }
  try {
    const r = await fetch(\`/api/draw/admin/sessions/\${currentDrawSessionId}/reset\`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason,
        draw_result_id: resultIdRaw ? Number(resultIdRaw) : undefined
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast(data.error || 'Sıfırlama işlemi başarısız', 'error');
      return;
    }
    closeModal('drawResetModal');
    toast(\`Çekiliş iptal edildi ve \${data.new_round?.round_number || ''}. Katılım Dönemi boş havuzla açıldı ✓\`);
    currentDrawSelectedRoundId = data.new_round?.id || null;
    await loadDrawSessionsList();
    await loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'İptal Et ve Boş Dönem Başlat'; }
  }
}

async function startFreshRoundKeepWinner(sessionId) {
  const note = prompt('Önceki kazanan korunarak bu oturumda tamamen BOŞ yeni bir katılım dönemi açılacak.\\n\\nİsteğe bağlı açıklama/not ekleyebilirsiniz:', '') ;
  if (note === null) return;

  const r = await fetch(\`/api/draw/admin/sessions/\${sessionId}/new-round\`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: note })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    toast(data.error || 'Yeni dönem başlatılamadı', 'error');
    return;
  }
  toast(\`\${data.new_round?.round_number || ''}. Katılım Dönemi boş havuzla başlatıldı ✓\`);
  currentDrawSelectedRoundId = data.new_round?.id || null;
  await loadDrawSessionsList();
  await loadDrawSessionDetail(sessionId, currentDrawSelectedRoundId);
}

// ── History / Audit Ledger Functions ──────────────────────────────────────────
function populateHistorySessionFilter() {
  const sel = document.getElementById('drawHistorySessionFilter');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">Tüm Oturumlar</option>' +
    (drawSessionsCache || []).map(s => \`<option value="\${s.id}">\${escapeHtml(s.name)}</option>\`).join('');
  sel.value = prev;
}

function openHistoryForCurrentSession() {
  switchDrawSubtab('history');
  const sel = document.getElementById('drawHistorySessionFilter');
  if (sel && currentDrawSessionId) {
    sel.value = String(currentDrawSessionId);
    loadDrawHistory();
  }
}

function debouncedLoadDrawHistory() {
  clearTimeout(drawHistoryDebounceTimer);
  drawHistoryDebounceTimer = setTimeout(loadDrawHistory, 220);
}

async function loadDrawHistory() {
  try {
    const params = new URLSearchParams();
    const sId = document.getElementById('drawHistorySessionFilter')?.value || '';
    const rNum = document.getElementById('drawHistoryRoundFilter')?.value || '';
    const dType = document.getElementById('drawHistoryTypeFilter')?.value || 'all';
    const dStatus = document.getElementById('drawHistoryStatusFilter')?.value || 'all';
    const search = (document.getElementById('drawHistorySearch')?.value || '').trim();

    if (sId) params.set('session_id', sId);
    if (rNum) params.set('round_number', rNum);
    if (dType) params.set('draw_type', dType);
    if (dStatus) params.set('draw_status', dStatus);
    if (search) params.set('search', search);

    const r = await fetch('/api/draw/admin/history?' + params.toString(), { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    lastDrawHistoryData = data;
    renderDrawHistoryData(data);
  } catch (err) {
    toast('Çekiliş geçmişi yüklenemedi', 'error');
  }
}

function renderDrawHistoryData(data) {
    const tbody = document.getElementById('drawHistoryTableBody');
    if (!tbody) return;
    const results = data.results || [];
    if (!results.length) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--muted);padding:34px 0;font-size:.82rem;">Filtrelere uygun çekiliş kaydı bulunamadı.</td></tr>';
    } else {
      tbody.innerHTML = results.map(row => \`
        <tr>
          <td><b>#\${row.draw_number}</b></td>
          <td>
            <b>\${escapeHtml(row.session_name)}</b>
            <div style="font-size:.7rem;color:var(--muted);">\${row.round_number}. Katılım Dönemi</div>
          </td>
          <td>\${row.draw_type === 'test' ? '<span class="badge badge-gold">🧪 TEST</span>' : '<span class="badge badge-platinum">🎯 GERÇEK</span>'}</td>
          <td>
            \${row.draw_status === 'canceled'
              ? \`<span class="badge badge-inactive">⛔ İptal Edildi</span><div style="font-size:.69rem;color:var(--error);max-width:210px;margin-top:3px;">\${escapeHtml(row.cancel_reason || '')}</div>\`
              : '<span class="badge badge-active">✓ Tamamlandı</span>'}
          </td>
          <td><span class="ticket-mono" style="font-size:.9rem;">\${escapeHtml(row.winning_ticket_number)}</span></td>
          <td><b>\${formatMaskedName(row.winning_participant_name)}</b></td>
          <td>
            <div>\${row.participant_count} bilet</div>
            <span class="hash-pill" title="SHA-256 Havuz Özeti: \${escapeHtml(row.participant_pool_hash)}">\${escapeHtml((row.participant_pool_hash || '').slice(0, 12))}…</span>
          </td>
          <td style="font-size:.72rem;color:var(--muted);">
            <div>\${formatTrDateTime(row.completed_at)}</div>
            \${row.canceled_at ? \`<div style="color:var(--error);">İptal: \${formatTrDateTime(row.canceled_at)}</div>\` : ''}
          </td>
          <td style="font-size:.74rem;">
            <div>\${escapeHtml(row.created_by_admin_username || 'admin')}</div>
            \${row.canceled_by_admin_username ? \`<div style="font-size:.68rem;color:var(--muted);">İptal: \${escapeHtml(row.canceled_by_admin_username)}</div>\` : ''}
          </td>
          <td style="white-space:nowrap;">
            <button class="btn btn-secondary btn-sm" onclick="openStageByResultId(\${row.id}, true)">🖥️ Ekran</button>
          </td>
        </tr>
      \`).join('');
    }

    const auditBody = document.getElementById('drawAuditTableBody');
    if (!auditBody) return;
    const audits = data.audit_logs || [];
    const actionLabels = {
      session_created: 'Oturum Oluşturuldu',
      session_created_and_activated: 'Oturum Oluşturuldu & Aktif Edildi',
      session_activated: 'Oturum Aktif Edildi',
      session_deactivated: 'Aktif Oturum Kapatıldı',
      session_removed: 'Oturum Kaldırıldı',
      draw_completed: 'Gerçek Çekiliş Tamamlandı',
      test_draw_completed: 'Test Çekilişi Yapıldı',
      draw_reset_and_new_round: 'Çekiliş İptal Edildi & Yeni Dönem Açıldı',
      new_round_started: 'Yeni Boş Katılım Dönemi Başlatıldı'
    };

    if (!audits.length) {
      auditBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:26px 0;font-size:.8rem;">Henüz denetim kaydı bulunmuyor.</td></tr>';
    } else {
      auditBody.innerHTML = audits.map(a => \`
        <tr>
          <td style="font-size:.73rem;color:var(--muted);">\${formatTrDateTime(a.created_at)}</td>
          <td>\${escapeHtml(a.session_name || '—')}\${a.round_number ? \` (\${a.round_number}. Dönem)\` : ''}</td>
          <td><b>\${escapeHtml(actionLabels[a.action] || a.action)}</b></td>
          <td style="font-size:.75rem;color:var(--muted);">\${escapeHtml(a.reason || '—')}</td>
          <td style="font-size:.75rem;">\${escapeHtml(a.admin_username || 'admin')}</td>
        </tr>
      \`).join('');
    }
}

// ── Projection Wheel & Winner Stage (Strictly Ticket Numbers Only!) ───────────
const WHEEL_POINTER_ANGLE = -Math.PI / 2; // 12 o'clock top pointer

async function openStageByResultId(resultId, skipAnimation = false) {
  try {
    const r = await fetch(\`/api/draw/admin/stage/\${resultId}\`, { credentials: 'include' });
    if (!r.ok) {
      toast('Çekiliş sonucu yüklenemedi', 'error');
      return false;
    }
    const stage = await r.json();
    launchDrawStageOverlay(stage, skipAnimation);
    return true;
  } catch {
    toast('Çekiliş ekranı açılamadı', 'error');
    return false;
  }
}

function clearWheelCountdown() {
  if (wheelCountdownTimer) {
    clearTimeout(wheelCountdownTimer);
    wheelCountdownTimer = null;
  }
  const cdWrap = document.getElementById('drawWheelCountdown');
  if (cdWrap) cdWrap.classList.remove('active');
}

function launchDrawStageOverlay(stage, skipAnimation = false) {
  if (typeof syncStageCloseButtonLabel === 'function') syncStageCloseButtonLabel();
  clearWheelCountdown();
  if (wheelAnimFrameId) {
    cancelAnimationFrame(wheelAnimFrameId);
    wheelAnimFrameId = null;
  }

  activeStageData = stage;
  const isTest = stage.draw_type === 'test';
  const overlay = document.getElementById('drawStageOverlay');
  const testRibbon = document.getElementById('drawStageTestRibbon');
  const winnerPanel = document.getElementById('drawWinnerPanel');
  const eyebrowEl = document.getElementById('drawWinnerEyebrow');
  const ticketEl = document.getElementById('drawWinnerTicketDisplay');
  const metaEl = document.getElementById('drawWinnerMetaInfo');
  const poolBadge = document.getElementById('drawStagePoolBadge');
  const cdWrap = document.getElementById('drawWheelCountdown');
  const cdNum = document.getElementById('drawWheelCountdownNum');

  testRibbon.style.display = isTest ? 'block' : 'none';
  document.getElementById('drawStageSessionTitle').textContent =
    (isTest ? '[TEST] ' : '') + (stage.session_name || 'SASTEK ÇEKİLİŞ');
  document.getElementById('drawStageSessionSub').textContent =
    \`\${stage.round_number}. KATILIM DÖNEMİ • ÇEKİLİŞ #\${stage.draw_number}\`;
  poolBadge.textContent = \`Toplam Havuz: \${stage.participant_count} Bilet\`;

  let tickets = Array.isArray(stage.wheel_tickets) && stage.wheel_tickets.length
    ? stage.wheel_tickets.map(String)
    : [String(stage.winning_ticket_number)];

  if (!tickets.includes(String(stage.winning_ticket_number))) {
    tickets = [String(stage.winning_ticket_number), ...tickets.slice(0, 35)];
  }
  activeStageData._resolvedTickets = tickets;

  const winnerIndex = tickets.indexOf(String(stage.winning_ticket_number));
  const sliceAngle = (Math.PI * 2) / tickets.length;
  const exactTargetBase = WHEEL_POINTER_ANGLE - (winnerIndex + 0.5) * sliceAngle;

  // Persist stage ID in URL hash so F5 / page reload restores the exact saved winner without re-drawing
  if (window.location.hash !== '#draw-stage=' + stage.id) {
    history.replaceState(null, '', '#draw-stage=' + stage.id);
  }

  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';

  if (skipAnimation) {
    wheelIsSpinning = false;
    currentWheelRotation = exactTargetBase;
    drawWheelFrame(tickets, currentWheelRotation, winnerIndex, true);
    revealStageWinner(stage);
    return;
  }

  // First show stationary wheel + 3-2-1 countdown, then spin smoothly to server-determined winner
  wheelIsSpinning = true;
  winnerPanel.classList.remove('revealed');
  const startRot = currentWheelRotation % (Math.PI * 2);
  drawWheelFrame(tickets, startRot, -1, false);

  function startWheelSpin() {
    clearWheelCountdown();
    if (!overlay.classList.contains('open')) return;
    eyebrowEl.textContent = isTest ? 'TEST ÇARKI DÖNÜYOR…' : 'ÇARK DÖNÜYOR…';
    ticketEl.textContent = '•••••';
    metaEl.textContent = 'Kazanan bilet belirleniyor...';

    const twoPi = Math.PI * 2;
    const positiveDelta = ((exactTargetBase - startRot) % twoPi + twoPi) % twoPi;
    const totalSpins = 6 * twoPi;
    const finalRot = startRot + positiveDelta + totalSpins;
    const durationMs = 5200;
    const startTime = performance.now();

    function stepWheel(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, Math.max(0, elapsed / durationMs));
      // Smooth quartic ease-out
      const eased = 1 - Math.pow(1 - t, 4);
      currentWheelRotation = startRot + (finalRot - startRot) * eased;

      const activeIdx = getSliceIndexAtPointer(tickets.length, currentWheelRotation);
      drawWheelFrame(tickets, currentWheelRotation, activeIdx, t >= 1);

      if (t < 1) {
        ticketEl.textContent = tickets[activeIdx] || '•••••';
        wheelAnimFrameId = requestAnimationFrame(stepWheel);
      } else {
        wheelIsSpinning = false;
        currentWheelRotation = exactTargetBase;
        drawWheelFrame(tickets, currentWheelRotation, winnerIndex, true);
        revealStageWinner(stage);
      }
    }

    wheelAnimFrameId = requestAnimationFrame(stepWheel);
  }

  let countdown = 3;
  function showCountdownTick() {
    if (!overlay.classList.contains('open')) {
      clearWheelCountdown();
      return;
    }
    eyebrowEl.textContent = isTest ? 'TEST ÇEKİLİŞİ BAŞLIYOR…' : 'ÇEKİLİŞ BAŞLIYOR…';
    ticketEl.textContent = String(countdown);
    metaEl.textContent = 'Geri sayım tamamlandığında çark dönecek...';
    if (cdWrap && cdNum) {
      cdNum.textContent = String(countdown);
      cdNum.style.animation = 'none';
      void cdNum.offsetWidth;
      cdNum.style.animation = '';
      cdWrap.classList.add('active');
    }
    if (countdown > 1) {
      countdown -= 1;
      wheelCountdownTimer = setTimeout(showCountdownTick, 950);
    } else {
      wheelCountdownTimer = setTimeout(startWheelSpin, 950);
    }
  }

  showCountdownTick();
}

function getSliceIndexAtPointer(count, rotation) {
  if (count <= 1) return 0;
  const twoPi = Math.PI * 2;
  const sliceAngle = twoPi / count;
  const rel = ((WHEEL_POINTER_ANGLE - rotation) % twoPi + twoPi) % twoPi;
  return Math.floor(rel / sliceAngle) % count;
}

function revealStageWinner(stage) {
  const isTest = stage.draw_type === 'test';
  const winnerPanel = document.getElementById('drawWinnerPanel');
  const eyebrowEl = document.getElementById('drawWinnerEyebrow');
  const ticketEl = document.getElementById('drawWinnerTicketDisplay');
  const metaEl = document.getElementById('drawWinnerMetaInfo');

  winnerPanel.classList.add('revealed');
  eyebrowEl.textContent = isTest ? 'TEST KAZANAN BİLET NUMARASI' : 'KAZANAN BİLET NUMARASI';
  ticketEl.textContent = String(stage.winning_ticket_number);
  metaEl.textContent = stage.draw_status === 'canceled'
    ? '⛔ Bu çekiliş iptal edilmiştir.'
    : (isTest ? 'Test simülasyonu tamamlandı — Gerçek havuz etkilenmedi' : \`\${stage.session_name} • \${stage.round_number}. Dönem\`);
}

function drawWheelFrame(tickets, rotation, highlightedIdx, isFinished) {
  const canvas = document.getElementById('drawWheelCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 14;
  const innerR = outerR * 0.19;
  const count = tickets.length;
  const sliceAngle = (Math.PI * 2) / count;

  ctx.clearRect(0, 0, size, size);

  const palette = ['#0a192f', '#112642', '#0d2038', '#153052'];

  for (let i = 0; i < count; i++) {
    const startA = rotation + i * sliceAngle;
    const endA = startA + sliceAngle;
    const isHighlighted = i === highlightedIdx;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, startA, endA);
    ctx.closePath();

    if (isHighlighted && isFinished) {
      ctx.fillStyle = '#ff6b1a';
    } else if (isHighlighted) {
      ctx.fillStyle = '#1b3f6b';
    } else {
      ctx.fillStyle = palette[i % palette.length];
    }
    ctx.fill();

    ctx.lineWidth = count > 24 ? 1.2 : 2;
    ctx.strokeStyle = isHighlighted && isFinished ? '#ffffff' : 'rgba(0, 212, 255, 0.28)';
    ctx.stroke();

    // Draw ticket number radially (ONLY ticket number, never personal names!)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(startA + sliceAngle / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const label = String(tickets[i]);
    const baseFontSize = count <= 8 ? 26 : count <= 16 ? 21 : count <= 26 ? 17 : 14;
    ctx.font = \`800 \${baseFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace\`;
    ctx.fillStyle = isHighlighted && isFinished ? '#050b14' : '#f1f5f9';
    const truncated = label.length > 12 ? label.slice(0, 10) + '…' : label;
    ctx.fillText(truncated, outerR - 22, 0);
    ctx.restore();
  }

  // Outer tactical ring
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.55)';
  ctx.stroke();

  // Center hub
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = '#050b14';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ff6b1a';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SASTEK', cx, cy);
}

function exitDrawStageOverlay() {
  if (wheelIsSpinning) {
    if (!confirm('Çark animasyonu devam ediyor (kazanan sunucuda zaten kaydedildi). Yönetim ekranına dönmek istiyor musunuz?')) {
      return;
    }
  }
  clearWheelCountdown();
  if (wheelAnimFrameId) {
    cancelAnimationFrame(wheelAnimFrameId);
    wheelAnimFrameId = null;
  }
  wheelIsSpinning = false;
  document.getElementById('drawStageOverlay')?.classList.remove('open');
  document.body.style.overflow = '';

  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }

  if (window.location.hash.startsWith('#draw-stage=')) {
    history.replaceState(null, '', window.location.pathname);
  }

  if (typeof isPresentationManageOpen === 'function' && isPresentationManageOpen()) {
    loadDrawSessionsList();
    if (currentDrawSessionId && document.getElementById('drawSessionDetailWrap')?.style.display !== 'none') {
      loadDrawSessionDetail(currentDrawSessionId, currentDrawSelectedRoundId, true);
    }
  } else if (typeof isDeveloperMode === 'function' && !isDeveloperMode()) {
    if (typeof loadPresentationState === 'function') loadPresentationState(true);
  }
}

function toggleStageFullscreen() {
  const el = document.getElementById('drawStageOverlay');
  if (!document.fullscreenElement) {
    el?.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

async function restoreDrawStageFromUrlHash() {
  const h = window.location.hash || '';
  if (!h.startsWith('#draw-stage=')) return;
  const resultId = Number(h.replace('#draw-stage=', ''));
  if (!Number.isInteger(resultId) || resultId <= 0) return;

  // Immediately cover viewport with opaque stage overlay so page reload never flashes background content on projector
  const overlay = document.getElementById('drawStageOverlay');
  const ticketEl = document.getElementById('drawWinnerTicketDisplay');
  const eyebrowEl = document.getElementById('drawWinnerEyebrow');
  if (typeof syncStageCloseButtonLabel === 'function') syncStageCloseButtonLabel();
  if (overlay) {
    if (eyebrowEl) eyebrowEl.textContent = 'SONUÇ YÜKLENİYOR…';
    if (ticketEl) ticketEl.textContent = '•••••';
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  // Keep Sunum Modu Home intact on hash reload: never mount developer workspace or auto-open manage view
  const opened = await openStageByResultId(resultId, true);
  if (typeof loadPresentationState === 'function') {
    await loadPresentationState(true);
  }
  if (typeof startPresentationPolling === 'function') {
    startPresentationPolling();
  }

  if (!opened && overlay) {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    history.replaceState(null, '', window.location.pathname);
  }
}
`;
