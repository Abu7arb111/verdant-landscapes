/* =====================================================================
 * Sandy AI Agent + AI Photo Estimator + Nearby Landscaper Finder
 * Shared UI module for Login/Admin page and Customer/Contractor Portal
 * ===================================================================== */
(function () {
    const WORK_TYPES = [
        { id: 'sod', label: '🌱 Sod & Lawn' },
        { id: 'patio', label: '🧱 Paver Patio' },
        { id: 'mulch', label: '🌺 Mulch & Beds' },
        { id: 'tree', label: '🌳 Tree Care' },
        { id: 'irrigation', label: '💧 Irrigation' },
        { id: 'wall', label: '🪨 Wall / Fence' },
        { id: 'xeriscape', label: '🌵 Xeriscape' },
        { id: 'lighting', label: '💡 Lighting' },
        { id: 'drainage', label: '🌊 Drainage' },
        { id: 'maintenance', label: '✂️ Mowing / Cleanup' }
    ];

    const state = {
        chatOpen: false,
        photoDataUrl: null,
        imageMetrics: { has_photo: false, green_pct: 35, soil_pct: 25, stone_pct: 15, shade_pct: 15 },
        selectedWork: new Set(['sod']),
        lastEstimate: null,
        camStream: null,
        messages: [
            {
                from: 'bot',
                text: "Hi! I'm **Sandy AI**, your landscaping assistant. Snap or upload a yard photo for an instant price estimate, ask about costs, or find nearby landscapers!",
                actions: [
                    { label: '📸 AI Photo Estimator', action: 'open_photo_estimator' },
                    { label: '📍 Find Nearby Landscapers', action: 'open_nearby_finder' }
                ]
            }
        ]
    };

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function money(n) {
        return '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function formatBotText(text) {
        return esc(text)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }

    function getCustomerProperties() {
        return (window.D && Array.isArray(window.D.properties)) ? window.D.properties : [];
    }

    function isCustomerLoggedIn() {
        return typeof window.ROLE !== 'undefined' && window.ROLE === 'customer';
    }

    function injectStyles() {
        if (document.getElementById('aiWidgetStyles')) return;
        const style = document.createElement('style');
        style.id = 'aiWidgetStyles';
        style.textContent = `
            .ai-fab {
                position: fixed; right: 22px; bottom: 22px; z-index: 2500;
                background: linear-gradient(135deg, #0e3d13, #1b5e20); color: #fff;
                border: 2px solid rgba(255,255,255,0.28); border-radius: 999px;
                padding: 0.78rem 1.25rem; font-weight: 800; font-size: 0.92rem;
                cursor: pointer; box-shadow: 0 10px 25px rgba(14,61,19,0.35);
                display: flex; align-items: center; gap: 0.55rem; transition: transform 0.15s ease;
            }
            .ai-fab:hover { transform: translateY(-2px); }
            .ai-fab-dot { width: 9px; height: 9px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 8px #4ade80; }

            .ai-quick-bar {
                position: fixed; left: 22px; bottom: 22px; z-index: 2400;
                display: flex; gap: 0.5rem; flex-wrap: wrap;
            }
            .ai-quick-pill {
                background: #ffffff; color: #0e3d13; border: 1.5px solid #1b5e20;
                border-radius: 999px; padding: 0.55rem 1rem; font-weight: 800; font-size: 0.84rem;
                cursor: pointer; box-shadow: 0 6px 18px rgba(15,23,42,0.16);
                display: inline-flex; align-items: center; gap: 0.4rem;
            }
            .ai-quick-pill:hover { background: #e8f5e9; }

            .ai-chat-panel {
                position: fixed; right: 22px; bottom: 82px; z-index: 2550;
                width: min(400px, calc(100vw - 28px)); height: min(560px, calc(100vh - 110px));
                background: #fff; border-radius: 14px; border: 1px solid #cbd5e1;
                box-shadow: 0 22px 45px rgba(15,23,42,0.28); display: none; flex-direction: column; overflow: hidden;
            }
            .ai-chat-panel.open { display: flex; }
            .ai-chat-head {
                background: linear-gradient(135deg, #0e3d13, #1b5e20); color: #fff;
                padding: 0.9rem 1.1rem; display: flex; justify-content: space-between; align-items: center;
            }
            .ai-chat-head h4 { font-size: 0.98rem; font-weight: 800; margin: 0; }
            .ai-chat-head small { color: #a7f3d0; font-size: 0.74rem; display: block; }
            .ai-chat-msgs {
                flex: 1; padding: 0.9rem; overflow-y: auto; display: flex; flex-direction: column; gap: 0.7rem;
                background: #f8fafc;
            }
            .ai-msg { max-width: 88%; padding: 0.65rem 0.85rem; border-radius: 12px; font-size: 0.86rem; line-height: 1.45; }
            .ai-msg.bot { align-self: flex-start; background: #fff; border: 1px solid #e2e8f0; color: #0f172a; border-bottom-left-radius: 3px; }
            .ai-msg.user { align-self: flex-end; background: #1b5e20; color: #fff; border-bottom-right-radius: 3px; }
            .ai-msg-actions { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.5rem; }
            .ai-msg-btn {
                background: #e8f5e9; color: #1b5e20; border: 1px solid #a7d7ab;
                border-radius: 7px; padding: 0.3rem 0.6rem; font-size: 0.76rem; font-weight: 700; cursor: pointer;
            }
            .ai-msg-btn:hover { background: #c8e6c9; }
            .ai-chat-suggest { display: flex; gap: 0.35rem; padding: 0.45rem 0.75rem; overflow-x: auto; background: #fff; border-top: 1px solid #e2e8f0; }
            .ai-chip-q {
                white-space: nowrap; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px;
                padding: 0.25rem 0.65rem; font-size: 0.74rem; font-weight: 600; cursor: pointer; color: #334155;
            }
            .ai-chip-q:hover { background: #e2e8f0; }
            .ai-chat-input { display: flex; gap: 0.45rem; padding: 0.65rem 0.75rem; background: #fff; border-top: 1px solid #e2e8f0; }
            .ai-chat-input input { flex: 1; padding: 0.55rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; }
            .ai-chat-input button { background: #1b5e20; color: #fff; border: none; border-radius: 8px; padding: 0.55rem 0.9rem; font-weight: 700; cursor: pointer; }

            /* Modals for Photo Estimator & Nearby Landscapers */
            .ai-modal-bg {
                position: fixed; inset: 0; background: rgba(15,23,42,0.68); backdrop-filter: blur(3px);
                display: none; align-items: center; justify-content: center; z-index: 2600; padding: 1rem;
            }
            .ai-modal-bg.open { display: flex; }
            .ai-modal {
                background: #fff; width: 100%; max-width: 920px; max-height: 92vh;
                border-radius: 14px; overflow: hidden; display: flex; flex-direction: column;
                box-shadow: 0 24px 48px rgba(0,0,0,0.3); border: 1px solid #cbd5e1;
            }
            .ai-modal-head {
                background: linear-gradient(135deg, #0e3d13, #1b5e20); color: #fff;
                padding: 1rem 1.4rem; display: flex; justify-content: space-between; align-items: center;
            }
            .ai-modal-head h3 { font-size: 1.1rem; font-weight: 800; margin: 0; }
            .ai-modal-body { padding: 1.25rem 1.4rem; overflow-y: auto; display: flex; flex-direction: column; gap: 1rem; }
            .ai-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.15rem; }
            .ai-dropzone {
                border: 2px dashed #94a3b8; border-radius: 12px; padding: 1.1rem; text-align: center;
                background: #f8fafc; display: flex; flex-direction: column; align-items: center; gap: 0.65rem;
            }
            .ai-preview-img { max-width: 100%; max-height: 230px; border-radius: 8px; border: 1px solid #cbd5e1; object-fit: cover; }
            .ai-work-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
            .ai-work-chip {
                border: 1px solid #cbd5e1; background: #fff; color: #1e293b; border-radius: 8px;
                padding: 0.4rem 0.7rem; font-size: 0.8rem; font-weight: 700; cursor: pointer;
            }
            .ai-work-chip.selected { background: #1b5e20; color: #fff; border-color: #1b5e20; }
            .ai-metrics-row { display: flex; flex-wrap: wrap; gap: 0.35rem; justify-content: center; }
            .ai-metric-pill {
                font-size: 0.73rem; font-weight: 700; padding: 2px 8px; border-radius: 999px;
                background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1;
            }
            .ai-est-box {
                background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 1rem 1.2rem;
            }
            .ai-est-price { font-size: 1.85rem; font-weight: 900; color: #14532d; }
            .ai-pro-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.85rem; }
            .ai-pro-card {
                border: 1px solid #cbd5e1; border-radius: 10px; padding: 0.9rem; background: #fff;
                display: flex; flex-direction: column; gap: 0.4rem; justify-content: space-between;
            }
            .ai-pro-card:hover { border-color: #1b5e20; box-shadow: 0 4px 12px rgba(27,94,32,0.1); }
            .ai-badge-green { background: #dcfce7; color: #166534; font-size: 0.72rem; font-weight: 800; padding: 2px 7px; border-radius: 999px; }
            .ai-badge-blue { background: #e0f2fe; color: #075985; font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 999px; }
            .ai-field { display: flex; flex-direction: column; gap: 0.3rem; }
            .ai-field label { font-size: 0.82rem; font-weight: 700; color: #334155; }
            .ai-field input, .ai-field select, .ai-field textarea {
                padding: 0.55rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 0.9rem; font-family: inherit;
            }
            .ai-btn {
                padding: 0.55rem 1rem; border-radius: 8px; border: none; font-weight: 700; font-size: 0.86rem;
                cursor: pointer; display: inline-flex; align-items: center; gap: 0.4rem;
            }
            .ai-btn-primary { background: #1b5e20; color: #fff; }
            .ai-btn-primary:hover { background: #0e3d13; }
            .ai-btn-sec { background: #e2e8f0; color: #0f172a; }
            .ai-btn-sec:hover { background: #cbd5e1; }
            .ai-btn-outline { background: #fff; color: #1b5e20; border: 1.5px solid #1b5e20; }
        `;
        document.head.appendChild(style);
    }

    function injectMarkup() {
        if (document.getElementById('aiWidgetRoot')) return;
        const root = document.createElement('div');
        root.id = 'aiWidgetRoot';
        root.innerHTML = `
            <div class="ai-quick-bar">
                <button class="ai-quick-pill" onclick="window.SandyAI.openPhotoEstimator()">📸 AI Photo Estimator</button>
                <button class="ai-quick-pill" onclick="window.SandyAI.openNearbyFinder()">📍 Nearby Landscapers</button>
            </div>

            <button class="ai-fab" onclick="window.SandyAI.toggleChat()">
                <span class="ai-fab-dot"></span>
                <span>🌿 Sandy AI Agent</span>
            </button>

            <div class="ai-chat-panel" id="aiChatPanel">
                <div class="ai-chat-head">
                    <div>
                        <h4>🤖 Sandy AI Landscaping Agent</h4>
                        <small>Photo estimates &bull; Yard advice &bull; Nearby pros</small>
                    </div>
                    <button onclick="window.SandyAI.toggleChat()" style="background:none;border:none;color:#fff;font-size:1.2rem;cursor:pointer;">✕</button>
                </div>
                <div class="ai-chat-msgs" id="aiChatMsgs"></div>
                <div class="ai-chat-suggest">
                    <button class="ai-chip-q" onclick="window.SandyAI.sendQuick('Estimate sod for 6000 sq ft')">💰 Sod cost</button>
                    <button class="ai-chip-q" onclick="window.SandyAI.sendQuick('How much for a paver patio?')">🧱 Patio cost</button>
                    <button class="ai-chip-q" onclick="window.SandyAI.sendQuick('Find landscapers near Virginia Beach')">📍 Virginia Beach pros</button>
                    <button class="ai-chip-q" onclick="window.SandyAI.sendQuick('Check my project status')">📋 My status</button>
                </div>
                <div class="ai-chat-input">
                    <button type="button" title="Estimate from photo" onclick="window.SandyAI.openPhotoEstimator()" style="background:#e8f5e9;color:#1b5e20;">📷</button>
                    <input type="text" id="aiChatInput" placeholder="Ask about yard work, prices, or nearby pros...">
                    <button type="button" onclick="window.SandyAI.sendChat()">Send</button>
                </div>
            </div>

            <!-- AI PHOTO ESTIMATOR MODAL -->
            <div class="ai-modal-bg" id="aiPhotoModal">
                <div class="ai-modal">
                    <div class="ai-modal-head">
                        <h3>📸 AI Yard Photo Estimator &amp; Instant Quote</h3>
                        <button onclick="window.SandyAI.closePhotoEstimator()" style="background:none;border:none;color:#fff;font-size:1.3rem;cursor:pointer;">✕</button>
                    </div>
                    <div class="ai-modal-body">
                        <div class="ai-grid-2">
                            <div>
                                <div class="ai-dropzone" id="aiPhotoDropzone">
                                    <div id="aiPhotoPlaceholder">
                                        <div style="font-size:2.2rem;">📷 🌿</div>
                                        <div style="font-weight:700;">Take a photo of your yard or upload an image</div>
                                        <div style="font-size:0.8rem;color:#64748b;">Our AI inspects lawn coverage, bare soil, hardscape &amp; tree shade to calibrate your price estimate.</div>
                                    </div>
                                    <img id="aiPhotoPreview" class="ai-preview-img" style="display:none;" alt="Yard preview">
                                    <video id="aiCameraVideo" autoplay playsinline style="display:none;max-width:100%;max-height:220px;border-radius:8px;"></video>
                                    <div id="aiPhotoMetricsRow" class="ai-metrics-row"></div>
                                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;">
                                        <button type="button" class="ai-btn ai-btn-primary" id="aiCamStartBtn" onclick="window.SandyAI.startCamera()">📷 Take Photo (Camera)</button>
                                        <button type="button" class="ai-btn ai-btn-primary" id="aiCamSnapBtn" style="display:none;" onclick="window.SandyAI.snapCamera()">✨ Capture Snapshot</button>
                                        <button type="button" class="ai-btn ai-btn-sec" onclick="document.getElementById('aiPhotoFileInput').click()">🖼️ Upload Photo</button>
                                        <input type="file" id="aiPhotoFileInput" accept="image/*" capture="environment" style="display:none;" onchange="window.SandyAI.handleFileSelect(event)">
                                    </div>
                                    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;justify-content:center;margin-top:0.2rem;">
                                        <span style="font-size:0.74rem;color:#64748b;align-self:center;">Try sample yard:</span>
                                        <button type="button" class="ai-chip-q" onclick="window.SandyAI.loadSamplePhoto('lawn')">🌱 Patchy Lawn</button>
                                        <button type="button" class="ai-chip-q" onclick="window.SandyAI.loadSamplePhoto('patio')">🧱 Backyard Patio</button>
                                        <button type="button" class="ai-chip-q" onclick="window.SandyAI.loadSamplePhoto('trees')">🌳 Shaded Trees</button>
                                    </div>
                                </div>
                            </div>

                            <div style="display:flex;flex-direction:column;gap:0.85rem;">
                                <div class="ai-field" id="aiPropSelectWrap" style="display:none;">
                                    <label>Your Property (saves estimate directly to this property)</label>
                                    <select id="aiEstProperty" onchange="window.SandyAI.syncPropertyDetails()"></select>
                                </div>
                                <div class="ai-field">
                                    <label>What kind of yard work do you want to do? (select all that apply)</label>
                                    <div class="ai-work-chips" id="aiWorkChips"></div>
                                </div>
                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
                                    <div class="ai-field">
                                        <label>Yard / Work Area (sq ft)</label>
                                        <input type="number" id="aiEstSqft" value="6500" min="200" max="250000">
                                    </div>
                                    <div class="ai-field">
                                        <label>City or ZIP (for nearby pros)</label>
                                        <input type="text" id="aiEstLocation" placeholder="e.g. Virginia Beach, 23451">
                                    </div>
                                </div>
                                <div class="ai-field">
                                    <label>Describe your project details</label>
                                    <textarea id="aiEstDesc" rows="2" placeholder="e.g. Replace patchy front lawn with fresh sod, add dark mulch around front flower beds..."></textarea>
                                </div>
                                <button type="button" class="ai-btn ai-btn-primary" style="justify-content:center;padding:0.75rem;" onclick="window.SandyAI.runPhotoEstimate()">
                                    🤖 Analyze Photo &amp; Calculate Price Estimate
                                </button>
                            </div>
                        </div>

                        <div id="aiEstimateResult" style="display:none;"></div>
                    </div>
                </div>
            </div>

            <!-- NEARBY LANDSCAPERS MODAL -->
            <div class="ai-modal-bg" id="aiNearbyModal">
                <div class="ai-modal">
                    <div class="ai-modal-head">
                        <h3>📍 Find Nearby Landscapers &amp; Verified Contractors</h3>
                        <button onclick="window.SandyAI.closeNearbyFinder()" style="background:none;border:none;color:#fff;font-size:1.3rem;cursor:pointer;">✕</button>
                    </div>
                    <div class="ai-modal-body">
                        <div style="display:flex;gap:0.65rem;flex-wrap:wrap;align-items:flex-end;">
                            <div class="ai-field" style="flex:1;min-width:210px;">
                                <label>Your City, Address, or ZIP Code</label>
                                <input type="text" id="aiNearbyLocation" placeholder="e.g. Virginia Beach, Norfolk, Springfield, Blacksburg">
                            </div>
                            <div class="ai-field" style="min-width:190px;">
                                <label>Yard Work Specialty</label>
                                <select id="aiNearbyWork">
                                    <option value="">All Landscaping Services</option>
                                </select>
                            </div>
                            <button type="button" class="ai-btn ai-btn-sec" onclick="window.SandyAI.useMyLocation()">📍 Use GPS</button>
                            <button type="button" class="ai-btn ai-btn-primary" onclick="window.SandyAI.searchNearby()">Search Pros</button>
                        </div>
                        <div id="aiNearbyResults" class="ai-pro-grid"></div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(root);

        // Populate work chips & specialty dropdown
        const chipsEl = document.getElementById('aiWorkChips');
        const workSel = document.getElementById('aiNearbyWork');
        WORK_TYPES.forEach(w => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ai-work-chip' + (state.selectedWork.has(w.id) ? ' selected' : '');
            btn.textContent = w.label;
            btn.onclick = () => {
                if (state.selectedWork.has(w.id)) state.selectedWork.delete(w.id);
                else state.selectedWork.add(w.id);
                btn.classList.toggle('selected', state.selectedWork.has(w.id));
            };
            chipsEl.appendChild(btn);

            const opt = document.createElement('option');
            opt.value = w.id;
            opt.textContent = w.label;
            workSel.appendChild(opt);
        });

        document.getElementById('aiChatInput').addEventListener('keydown', e => {
            if (e.key === 'Enter') window.SandyAI.sendChat();
        });

        renderChatMessages();
    }

    function renderChatMessages() {
        const box = document.getElementById('aiChatMsgs');
        if (!box) return;
        box.innerHTML = '';
        state.messages.forEach(m => {
            const div = document.createElement('div');
            div.className = 'ai-msg ' + (m.from === 'user' ? 'user' : 'bot');
            div.innerHTML = formatBotText(m.text);
            if (m.actions && m.actions.length) {
                const actRow = document.createElement('div');
                actRow.className = 'ai-msg-actions';
                m.actions.forEach(a => {
                    const b = document.createElement('button');
                    b.className = 'ai-msg-btn';
                    b.textContent = a.label;
                    b.onclick = () => handleAgentAction(a);
                    actRow.appendChild(b);
                });
                div.appendChild(actRow);
            }
            box.appendChild(div);
        });
        box.scrollTop = box.scrollHeight;
    }

    function handleAgentAction(a) {
        if (a.action === 'open_photo_estimator') {
            openPhotoEstimator();
        } else if (a.action === 'open_nearby_finder') {
            openNearbyFinder(a.location || '');
        } else if (a.action === 'go_tab' && typeof window.go === 'function' && a.tab) {
            window.go(a.tab);
        }
    }

    function toggleChat() {
        state.chatOpen = !state.chatOpen;
        document.getElementById('aiChatPanel').classList.toggle('open', state.chatOpen);
        if (state.chatOpen) document.getElementById('aiChatInput').focus();
    }

    async function sendChat(overrideText) {
        const inp = document.getElementById('aiChatInput');
        const text = (overrideText !== undefined ? overrideText : inp.value).trim();
        if (!text) return;
        if (overrideText === undefined) inp.value = '';

        state.messages.push({ from: 'user', text });
        renderChatMessages();

        const props = getCustomerProperties();
        const context = {
            sqft: props.length ? props[0].sqft : 5000,
            location: props.length ? props[0].address : (document.getElementById('aiEstLocation')?.value || '')
        };

        try {
            const res = await fetch('/api/ai/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: text, context })
            });
            const data = await res.json();
            state.messages.push({ from: 'bot', text: data.reply || 'Sorry, I could not process that.', actions: data.actions || [] });
        } catch (e) {
            state.messages.push({ from: 'bot', text: 'Connection issue reaching Sandy AI. Please try again.' });
        }
        renderChatMessages();
    }

    function sendQuick(text) {
        if (!state.chatOpen) toggleChat();
        sendChat(text);
    }

    function openPhotoEstimator() {
        syncPropertySelector();
        document.getElementById('aiPhotoModal').classList.add('open');
    }

    function closePhotoEstimator() {
        stopCamera();
        document.getElementById('aiPhotoModal').classList.remove('open');
    }

    function syncPropertySelector() {
        const wrap = document.getElementById('aiPropSelectWrap');
        const sel = document.getElementById('aiEstProperty');
        const props = getCustomerProperties();
        if (isCustomerLoggedIn() && props.length) {
            wrap.style.display = 'flex';
            sel.innerHTML = props.map(p => `<option value="${p.property_id}">${esc(p.address)} (${Number(p.sqft).toLocaleString()} sq ft)</option>`).join('');
            syncPropertyDetails();
        } else {
            wrap.style.display = 'none';
        }
    }

    function syncPropertyDetails() {
        const sel = document.getElementById('aiEstProperty');
        const props = getCustomerProperties();
        const p = props.find(x => String(x.property_id) === String(sel.value));
        if (p) {
            document.getElementById('aiEstSqft').value = p.sqft;
            document.getElementById('aiEstLocation').value = p.address;
        }
    }

    async function startCamera() {
        const video = document.getElementById('aiCameraVideo');
        const startBtn = document.getElementById('aiCamStartBtn');
        const snapBtn = document.getElementById('aiCamSnapBtn');
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            document.getElementById('aiPhotoFileInput').click();
            return;
        }
        try {
            state.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            video.srcObject = state.camStream;
            video.style.display = 'block';
            document.getElementById('aiPhotoPlaceholder').style.display = 'none';
            document.getElementById('aiPhotoPreview').style.display = 'none';
            startBtn.style.display = 'none';
            snapBtn.style.display = 'inline-flex';
        } catch (e) {
            // Fallback to native file/camera input if permission denied or no webcam
            document.getElementById('aiPhotoFileInput').click();
        }
    }

    function stopCamera() {
        if (state.camStream) {
            state.camStream.getTracks().forEach(t => t.stop());
            state.camStream = null;
        }
        const video = document.getElementById('aiCameraVideo');
        if (video) video.style.display = 'none';
        const startBtn = document.getElementById('aiCamStartBtn');
        const snapBtn = document.getElementById('aiCamSnapBtn');
        if (startBtn) startBtn.style.display = 'inline-flex';
        if (snapBtn) snapBtn.style.display = 'none';
    }

    function snapCamera() {
        const video = document.getElementById('aiCameraVideo');
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 800;
        canvas.height = video.videoHeight || 600;
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        stopCamera();
        processCanvasImage(canvas);
    }

    function handleFileSelect(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const maxW = 900;
                const scale = img.width > maxW ? (maxW / img.width) : 1;
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                processCanvasImage(canvas);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function loadSamplePhoto(kind) {
        stopCamera();
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 420;
        const ctx = canvas.getContext('2d');

        // Sky
        const sky = ctx.createLinearGradient(0, 0, 0, 170);
        sky.addColorStop(0, '#7dd3fc');
        sky.addColorStop(1, '#e0f2fe');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 640, 170);

        if (kind === 'lawn') {
            ctx.fillStyle = '#4d7c0f';
            ctx.fillRect(0, 170, 640, 250);
            // Bare soil patches
            ctx.fillStyle = '#854d0e';
            ctx.beginPath(); ctx.ellipse(210, 290, 110, 48, 0.2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(470, 250, 85, 36, -0.1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#a16207';
            ctx.fillRect(40, 340, 560, 60);
            state.selectedWork = new Set(['sod', 'mulch']);
        } else if (kind === 'patio') {
            ctx.fillStyle = '#65a30d';
            ctx.fillRect(0, 170, 640, 250);
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(120, 220, 400, 170);
            ctx.strokeStyle = '#64748b';
            for (let x = 120; x <= 520; x += 40) { ctx.beginPath(); ctx.moveTo(x, 220); ctx.lineTo(x, 390); ctx.stroke(); }
            for (let y = 220; y <= 390; y += 34) { ctx.beginPath(); ctx.moveTo(120, y); ctx.lineTo(520, y); ctx.stroke(); }
            state.selectedWork = new Set(['patio', 'lighting']);
        } else {
            ctx.fillStyle = '#3f6212';
            ctx.fillRect(0, 170, 640, 250);
            ctx.fillStyle = '#14532d';
            ctx.beginPath(); ctx.arc(180, 160, 115, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(460, 145, 130, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#451a03';
            ctx.fillRect(165, 210, 28, 120);
            ctx.fillRect(445, 200, 32, 135);
            state.selectedWork = new Set(['tree', 'mulch']);
        }
        document.querySelectorAll('#aiWorkChips .ai-work-chip').forEach((btn, i) => {
            btn.classList.toggle('selected', state.selectedWork.has(WORK_TYPES[i].id));
        });
        processCanvasImage(canvas);
    }

    function processCanvasImage(canvas) {
        // Compute pixel color distribution for AI visual condition detection
        const thumb = document.createElement('canvas');
        thumb.width = 120;
        thumb.height = 90;
        const tctx = thumb.getContext('2d');
        tctx.drawImage(canvas, 0, 0, 120, 90);
        const px = tctx.getImageData(0, 0, 120, 90).data;

        let green = 0, soil = 0, stone = 0, shade = 0;
        const total = px.length / 4;
        for (let i = 0; i < px.length; i += 4) {
            const r = px[i], g = px[i + 1], b = px[i + 2];
            const lum = (r + g + b) / 3;
            if (lum < 65) shade++;
            else if (g > r + 10 && g > b + 6) green++;
            else if (r > g + 8 && g >= b && lum < 185) soil++;
            else if (Math.abs(r - g) < 18 && Math.abs(g - b) < 18 && lum >= 65 && lum <= 215) stone++;
        }

        state.imageMetrics = {
            has_photo: true,
            green_pct: Math.round((green / total) * 1000) / 10,
            soil_pct: Math.round((soil / total) * 1000) / 10,
            stone_pct: Math.round((stone / total) * 1000) / 10,
            shade_pct: Math.round((shade / total) * 1000) / 10,
        };
        state.photoDataUrl = canvas.toDataURL('image/jpeg', 0.8);

        const imgEl = document.getElementById('aiPhotoPreview');
        imgEl.src = state.photoDataUrl;
        imgEl.style.display = 'block';
        document.getElementById('aiPhotoPlaceholder').style.display = 'none';

        document.getElementById('aiPhotoMetricsRow').innerHTML = `
            <span class="ai-metric-pill" style="background:#dcfce7;color:#166534;">🌱 Lawn/Foliage: ${state.imageMetrics.green_pct}%</span>
            <span class="ai-metric-pill" style="background:#fef3c7;color:#92400e;">🟫 Bare Soil/Beds: ${state.imageMetrics.soil_pct}%</span>
            <span class="ai-metric-pill" style="background:#e2e8f0;color:#1e293b;">🪨 Stone/Hardscape: ${state.imageMetrics.stone_pct}%</span>
            <span class="ai-metric-pill">🌳 Canopy/Shade: ${state.imageMetrics.shade_pct}%</span>
        `;
    }

    async function runPhotoEstimate() {
        const sqft = Number(document.getElementById('aiEstSqft').value || 5000);
        const location = document.getElementById('aiEstLocation').value.trim();
        const desc = document.getElementById('aiEstDesc').value.trim();
        const workTypes = Array.from(state.selectedWork);

        const res = await fetch('/api/ai/photo_estimate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                description: desc,
                work_types: workTypes,
                sqft,
                location,
                image_metrics: state.imageMetrics
            })
        });
        const data = await res.json();
        if (data.status !== 'success') {
            alert(data.error || 'Could not compute estimate.');
            return;
        }
        state.lastEstimate = data.estimate;
        renderEstimateResult(data.estimate, data.nearby_contractors || []);
    }

    function renderEstimateResult(est, pros) {
        const box = document.getElementById('aiEstimateResult');
        box.style.display = 'block';
        const saveBtnHtml = isCustomerLoggedIn()
            ? `<button type="button" class="ai-btn ai-btn-primary" onclick="window.SandyAI.savePhotoRequestToDb()">💾 Submit Project Request &amp; Photo to Database</button>`
            : `<button type="button" class="ai-btn ai-btn-outline" onclick="window.SandyAI.closePhotoEstimator()">Log in as Customer to Save Request</button>`;

        box.innerHTML = `
            <div class="ai-est-box">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:1rem;">
                    <div>
                        <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;color:#166534;">AI Photo Price Estimate</div>
                        <div class="ai-est-price">${money(est.estimated_price)}</div>
                        <div style="font-size:0.84rem;color:#166534;font-weight:600;">
                            Estimated Range: ${money(est.price_low)} – ${money(est.price_high)} &bull; Timeline: ${esc(est.timeline)} &bull; Area: ${Number(est.sqft).toLocaleString()} sq ft
                        </div>
                    </div>
                    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">${saveBtnHtml}</div>
                </div>
                <div style="margin-top:0.75rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.5rem;">
                    <div style="background:#fff;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid #bbf7d0;">
                        <div style="font-size:0.72rem;color:#475569;font-weight:700;">MATERIALS</div>
                        <div style="font-weight:800;">${money(est.breakdown.materials)}</div>
                    </div>
                    <div style="background:#fff;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid #bbf7d0;">
                        <div style="font-size:0.72rem;color:#475569;font-weight:700;">LABOR</div>
                        <div style="font-weight:800;">${money(est.breakdown.labor)}</div>
                    </div>
                    <div style="background:#fff;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid #bbf7d0;">
                        <div style="font-size:0.72rem;color:#475569;font-weight:700;">SITE PREP &amp; EQUIP</div>
                        <div style="font-weight:800;">${money(est.breakdown.prep_and_equipment)}</div>
                    </div>
                </div>
                <div style="margin-top:0.75rem;font-size:0.85rem;color:#14532d;">
                    <strong>🔍 Visual Photo Diagnosis:</strong> ${esc(est.photo_analysis.notes)}<br>
                    <strong>💡 AI Scope &amp; Design Ideas:</strong> ${esc(est.ideas_generated)}
                </div>
            </div>

            <div style="margin-top:1rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem;">
                    <h4 style="font-size:0.98rem;font-weight:800;">📍 Recommended Nearby Landscapers for This Work</h4>
                    <button type="button" class="ai-btn ai-btn-sec" onclick="window.SandyAI.openNearbyFinder(document.getElementById('aiEstLocation').value)">See All Nearby Pros</button>
                </div>
                <div class="ai-pro-grid">${pros.map(renderContractorCard).join('')}</div>
            </div>
        `;
    }

    function renderContractorCard(p) {
        const specs = (p.specialties || []).map(s => `<span class="ai-badge-blue">${esc(s)}</span>`).join(' ');
        return `
            <div class="ai-pro-card">
                <div>
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.4rem;">
                        <strong style="font-size:0.95rem;">${esc(p.business_name)}</strong>
                        <span class="ai-badge-green">${p.distance_miles} mi</span>
                    </div>
                    <div style="font-size:0.78rem;color:#475569;margin:0.2rem 0;">
                        ★ ${p.rating} &bull; ${p.completed_jobs} completed jobs &bull; ${esc(p.service_area)}
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:0.25rem;margin:0.4rem 0;">${specs}</div>
                    <div style="font-size:0.76rem;color:#166534;font-weight:600;">${esc(p.match_reason)}</div>
                </div>
                <div style="border-top:1px solid #e2e8f0;padding-top:0.5rem;margin-top:0.4rem;display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;">
                    <span>👤 ${esc(p.contact_name)}<br>📞 ${esc(p.phone_number)}</span>
                    <a href="mailto:${esc(p.email)}" class="ai-btn ai-btn-outline" style="padding:0.3rem 0.65rem;font-size:0.76rem;text-decoration:none;">Contact</a>
                </div>
            </div>
        `;
    }

    async function savePhotoRequestToDb() {
        const propId = document.getElementById('aiEstProperty').value;
        const userDesc = document.getElementById('aiEstDesc').value.trim();
        const est = state.lastEstimate;
        if (!propId || !est) return;
        const desc = userDesc || `${est.work_labels.join(', ')} (${est.sqft.toLocaleString()} sq ft)`;

        const res = await fetch('/api/portal/create_photo_request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                property_id: Number(propId),
                description: desc,
                work_types: est.work_types,
                sqft: est.sqft,
                image_metrics: state.imageMetrics,
                photo_data_url: state.photoDataUrl
            })
        });
        const data = await res.json();
        if (data.status !== 'success') {
            alert(data.error || 'Could not save request.');
            return;
        }
        closePhotoEstimator();
        if (typeof window.showAlert === 'function') window.showAlert('success', data.message);
        if (typeof window.showSql === 'function') window.showSql(data.sql, data.timestamp);
        if (typeof window.load === 'function') await window.load();
        if (typeof window.go === 'function') window.go('requests');
    }

    function openNearbyFinder(prefillLocation) {
        const inp = document.getElementById('aiNearbyLocation');
        const props = getCustomerProperties();
        if (prefillLocation) inp.value = prefillLocation;
        else if (!inp.value && props.length) inp.value = props[0].address;
        document.getElementById('aiNearbyModal').classList.add('open');
        searchNearby();
    }

    function closeNearbyFinder() {
        document.getElementById('aiNearbyModal').classList.remove('open');
    }

    function useMyLocation() {
        const inp = document.getElementById('aiNearbyLocation');
        if (!navigator.geolocation) {
            inp.value = 'Virginia Beach, VA';
            searchNearby();
            return;
        }
        inp.value = 'Locating...';
        navigator.geolocation.getCurrentPosition(
            pos => {
                // Map Blacksburg / Hampton Roads / regional coordinates cleanly
                const lat = pos.coords.latitude, lon = pos.coords.longitude;
                if (lat > 36.6 && lat < 37.5 && lon > -76.6 && lon < -75.8) inp.value = 'Virginia Beach, VA';
                else if (lat > 37.0 && lat < 37.5 && lon > -80.7 && lon < -79.8) inp.value = 'Blacksburg, VA';
                else inp.value = `${lat.toFixed(3)}, ${lon.toFixed(3)} (VA)`;
                searchNearby();
            },
            () => {
                inp.value = 'Virginia Beach, VA';
                searchNearby();
            },
            { timeout: 4000 }
        );
    }

    async function searchNearby() {
        const location = document.getElementById('aiNearbyLocation').value.trim();
        const work_type = document.getElementById('aiNearbyWork').value;
        const grid = document.getElementById('aiNearbyResults');
        grid.innerHTML = '<div style="padding:1rem;color:#64748b;">Searching verified local landscapers...</div>';

        const res = await fetch('/api/ai/nearby_landscapers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ location, work_type })
        });
        const data = await res.json();
        const pros = data.contractors || [];
        grid.innerHTML = pros.length
            ? pros.map(renderContractorCard).join('')
            : '<div style="padding:1rem;color:#64748b;">No matching landscapers found.</div>';
    }

    window.SandyAI = {
        toggleChat, sendChat, sendQuick,
        openPhotoEstimator, closePhotoEstimator, syncPropertyDetails,
        startCamera, snapCamera, handleFileSelect, loadSamplePhoto, runPhotoEstimate, savePhotoRequestToDb,
        openNearbyFinder, closeNearbyFinder, useMyLocation, searchNearby
    };

    function boot() {
        injectStyles();
        injectMarkup();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();

