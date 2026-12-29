/* ============================================================
   tests.js – JEE Main 3-Hour Mock Test Portal (PCM + 72h Lock)
   ============================================================ */

authReady.then(async (currentUser) => {
    const isAdmin = currentUser && currentUser.role === 'admin';

    // Navbar setup
    const navUserName = document.getElementById('navUserName');
    if (navUserName) navUserName.textContent = currentUser.name ? `Hi, ${currentUser.name.split(' ')[0]}` : currentUser.email;

    const navLogoutBtn = document.getElementById('navLogoutBtn');
    if (navLogoutBtn) navLogoutBtn.addEventListener('click', () => logout());

    const navMenuToggle = document.getElementById('navMenuToggle');
    const navLinks = document.getElementById('navLinks');
    if (navMenuToggle && navLinks) {
        navMenuToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
    }

    if (isAdmin) {
        const pill = document.getElementById('adminNavPill');
        if (pill) pill.style.display = 'inline-flex';
        const banner = document.getElementById('adminTestBanner');
        if (banner) banner.style.display = 'flex';
    }

    // Views
    const mainNavbar = document.getElementById('mainNavbar');
    const mainFooter = document.getElementById('mainFooter');
    const lobbyView = document.getElementById('testsLobbyView');
    const examView = document.getElementById('examView');
    const lockedView = document.getElementById('lockedView');
    const resultView = document.getElementById('resultView');

    // State
    let serverOffsetMs = 0; // serverTime - localDate.now()
    let allTests = [];
    let lobbyFilter = 'all';
    let lobbyTimerInterval = null;
    let lockedTimerInterval = null;

    // Active exam state
    let activeTest = null;
    let activeAttempt = null;
    let activeSection = 'physics';
    let activeIndex = 0;
    let responses = {}; // { qId: { answer, markedForReview, visited } }
    let examTimerInterval = null;
    let autosaveTimeout = null;
    let isSubmitting = false;

    // Result review state
    let resultData = null;
    let reviewSection = 'physics';
    let reviewFilter = 'all';

    const SECTION_ORDER = ['physics', 'chemistry', 'maths'];
    const SECTION_LABELS = { physics: 'Physics', chemistry: 'Chemistry', maths: 'Mathematics' };

    function serverNowMs() {
        return Date.now() + serverOffsetMs;
    }

    function syncServerClock(isoString) {
        if (!isoString) return;
        const t = new Date(isoString).getTime();
        if (!isNaN(t)) serverOffsetMs = t - Date.now();
    }

    function showView(viewName) {
        clearInterval(lockedTimerInterval);
        lobbyView.style.display = viewName === 'lobby' ? '' : 'none';
        examView.style.display = viewName === 'exam' ? 'flex' : 'none';
        lockedView.style.display = viewName === 'locked' ? '' : 'none';
        resultView.style.display = viewName === 'result' ? '' : 'none';

        const inExam = viewName === 'exam';
        mainNavbar.style.display = inExam ? 'none' : '';
        mainFooter.style.display = inExam ? 'none' : '';
        document.body.classList.toggle('exam-active', inExam);

        if (!inExam) {
            clearInterval(examTimerInterval);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    function formatDateTime(iso) {
        if (!iso) return '—';
        return new Date(iso).toLocaleString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    }

    function formatCountdown(ms) {
        if (ms <= 0) return '00:00:00';
        const totalSec = Math.floor(ms / 1000);
        const days = Math.floor(totalSec / 86400);
        const hrs = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        const pad = n => String(n).padStart(2, '0');
        return days > 0 ? `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }

    function typesetMath(el) {
        if (el && window.MathJax && window.MathJax.typesetPromise) {
            window.MathJax.typesetPromise([el]).catch(() => {});
        }
    }

    /* ============================================================
       1. TESTS LOBBY
       ============================================================ */
    const testsGrid = document.getElementById('testsGrid');
    const lobbyFilterBar = document.getElementById('lobbyFilterBar');

    if (lobbyFilterBar) {
        lobbyFilterBar.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                lobbyFilterBar.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                lobbyFilter = btn.dataset.filter;
                renderLobby();
            });
        });
    }

    async function loadTests() {
        testsGrid.innerHTML = '<div class="state-card">Loading mock tests…</div>';
        try {
            const res = await authFetch('/api/tests');
            if (!res.ok) throw new Error('Failed to load tests');
            const data = await res.json();
            syncServerClock(data.serverNow);
            allTests = data.tests || [];
            renderLobby();
            startLobbyTick();
        } catch (err) {
            console.error('Error loading tests:', err);
            testsGrid.innerHTML = '<div class="state-card">Unable to load mock tests. Please try again.</div>';
        }
    }

    function renderLobby() {
        const now = serverNowMs();
        const filtered = allTests.filter(t => {
            if (lobbyFilter === 'all') return true;
            const startMs = new Date(t.startTime).getTime();
            const endMs = new Date(t.endTime).getTime();
            const wState = now < startMs ? 'upcoming' : (now >= endMs ? 'ended' : 'live');
            if (lobbyFilter === 'live') return wState === 'live' && (!t.attempt || t.attempt.status === 'in_progress');
            if (lobbyFilter === 'upcoming') return wState === 'upcoming';
            if (lobbyFilter === 'completed') return wState === 'ended' || (t.attempt && t.attempt.status !== 'in_progress');
            return true;
        });

        if (filtered.length === 0) {
            testsGrid.innerHTML = `
                <div class="state-card">
                    <div style="font-size:38px; margin-bottom:10px;">📝</div>
                    <strong style="display:block; color:#1E293B; margin-bottom:4px;">No mock tests found</strong>
                    <span>${isAdmin ? 'Create your first 3-hour JEE Main mock test in the Admin Panel.' : 'Your teacher will schedule upcoming tests here soon.'}</span>
                </div>`;
            return;
        }

        testsGrid.innerHTML = filtered.map(t => {
            const startMs = new Date(t.startTime).getTime();
            const endMs = new Date(t.endTime).getTime();
            const relMs = new Date(t.resultReleaseTime).getTime();
            const wState = now < startMs ? 'upcoming' : (now >= endMs ? 'ended' : 'live');
            const att = t.attempt;
            const submitted = att && att.status !== 'in_progress';
            const inProgress = att && att.status === 'in_progress';
            const unlocked = t.resultUnlocked || (relMs && now >= relMs) || isAdmin;

            let badgeHtml = '';
            if (t.status === 'draft') {
                badgeHtml = `<span class="status-pill pill-draft">Draft (Admin Only)</span>`;
            } else if (submitted) {
                badgeHtml = unlocked
                    ? `<span class="status-pill pill-unlocked">✅ Result Published</span>`
                    : `<span class="status-pill pill-locked">🔒 Result in 72h</span>`;
            } else if (inProgress) {
                badgeHtml = `<span class="status-pill pill-progress">● In Progress</span>`;
            } else if (wState === 'live') {
                badgeHtml = `<span class="status-pill pill-live">● Live Now</span>`;
            } else if (wState === 'upcoming') {
                badgeHtml = `<span class="status-pill pill-upcoming">Upcoming</span>`;
            } else {
                badgeHtml = `<span class="status-pill pill-ended">Window Closed</span>`;
            }

            let countdownHtml = '';
            if (submitted && !unlocked) {
                countdownHtml = `
                    <div class="test-countdown-strip is-locked">
                        <span>🔒 Result unlocks in</span>
                        <span class="live-tick" data-target="${escapeHtml(t.resultReleaseTime)}">${formatCountdown(relMs - now)}</span>
                    </div>`;
            } else if (!submitted && wState === 'upcoming') {
                countdownHtml = `
                    <div class="test-countdown-strip">
                        <span>⏳ Starts in</span>
                        <span class="live-tick" data-target="${escapeHtml(t.startTime)}">${formatCountdown(startMs - now)}</span>
                    </div>`;
            } else if (!submitted && wState === 'live') {
                countdownHtml = `
                    <div class="test-countdown-strip is-live">
                        <span>🟢 Window closes in</span>
                        <span class="live-tick" data-target="${escapeHtml(t.endTime)}">${formatCountdown(endMs - now)}</span>
                    </div>`;
            }

            let scoreBanner = '';
            if (submitted && unlocked && att.scoreSummary) {
                scoreBanner = `
                    <div class="score-mini-banner">
                        <span>Your Score</span>
                        <span>${att.scoreSummary.totalMarks} / ${att.scoreSummary.maxMarks} (${att.scoreSummary.percentage}%)</span>
                    </div>`;
            }

            const qCounts = t.questionCounts || { physics: 0, chemistry: 0, maths: 0, total: 0 };
            let actionsHtml = '';

            if (submitted) {
                if (unlocked) {
                    actionsHtml = `<button type="button" class="btn btn-success btn-view-result" data-id="${escapeHtml(t.id)}">View Result &amp; Solutions →</button>`;
                } else {
                    actionsHtml = `<button type="button" class="btn btn-outline btn-view-locked" data-id="${escapeHtml(t.id)}">🔒 Check Unlock Countdown</button>`;
                }
            } else if (inProgress) {
                actionsHtml = `<button type="button" class="btn btn-primary btn-resume-test" data-id="${escapeHtml(t.id)}">Resume Test →</button>`;
            } else if ((wState === 'live' && qCounts.total > 0) || (isAdmin && qCounts.total > 0)) {
                actionsHtml = `<button type="button" class="btn btn-primary btn-open-instr" data-id="${escapeHtml(t.id)}">${isAdmin && wState !== 'live' ? 'Preview / Attempt (Admin)' : 'Start Test →'}</button>`;
            } else if (qCounts.total === 0) {
                actionsHtml = `<button type="button" class="btn btn-outline" disabled>Questions Not Added Yet</button>`;
            } else if (wState === 'upcoming') {
                actionsHtml = `<button type="button" class="btn btn-outline" disabled>Starts Soon</button>`;
            } else {
                actionsHtml = `<button type="button" class="btn btn-outline" disabled>Test Window Closed</button>`;
            }

            if (isAdmin) {
                actionsHtml += `<a href="admin.html#tests" class="btn btn-purple-outline btn-sm" style="flex:0 0 auto;">Results</a>`;
            }

            return `
            <article class="test-card">
                <div class="test-card-top">
                    ${badgeHtml}
                    <span style="font-size:12px; font-weight:700; color:#64748B;">${t.durationMinutes || 180} Min &bull; ${t.maxMarks || 300} Marks</span>
                </div>
                <div>
                    <h3>${escapeHtml(t.title)}</h3>
                    ${t.description ? `<p class="test-card-desc" style="margin-top:6px;">${escapeHtml(t.description)}</p>` : ''}
                </div>
                <div class="test-subjects-bar">
                    <span class="subj-chip">Physics: ${qCounts.physics}/25</span>
                    <span class="subj-chip">Chemistry: ${qCounts.chemistry}/25</span>
                    <span class="subj-chip">Maths: ${qCounts.maths}/25</span>
                </div>
                <div class="test-meta-list">
                    <div class="test-meta-item">
                        <strong>Window Opens</strong>
                        <span>${formatDateTime(t.startTime)}</span>
                    </div>
                    <div class="test-meta-item">
                        <strong>Window Closes</strong>
                        <span>${formatDateTime(t.endTime)}</span>
                    </div>
                    <div class="test-meta-item">
                        <strong>Marking Scheme</strong>
                        <span>+${t.marksPerQuestion} / -${t.negativeMcq} MCQ</span>
                    </div>
                    <div class="test-meta-item">
                        <strong>Results Unlock (72h)</strong>
                        <span>${formatDateTime(t.resultReleaseTime)}</span>
                    </div>
                </div>
                ${countdownHtml}
                ${scoreBanner}
                <div class="test-card-actions">${actionsHtml}</div>
            </article>`;
        }).join('');

        // Wire buttons
        testsGrid.querySelectorAll('.btn-open-instr').forEach(btn => {
            btn.addEventListener('click', () => {
                const t = allTests.find(x => x.id === btn.dataset.id);
                if (t) openInstructions(t);
            });
        });

        testsGrid.querySelectorAll('.btn-resume-test').forEach(btn => {
            btn.addEventListener('click', () => startTestAttempt(btn.dataset.id));
        });

        testsGrid.querySelectorAll('.btn-view-locked').forEach(btn => {
            btn.addEventListener('click', () => {
                const t = allTests.find(x => x.id === btn.dataset.id);
                if (t) showLockedScreen(t.title, t.resultReleaseTime, t.attempt ? t.attempt.submittedAt : null);
            });
        });

        testsGrid.querySelectorAll('.btn-view-result').forEach(btn => {
            btn.addEventListener('click', () => loadTestResult(btn.dataset.id));
        });
    }

    function startLobbyTick() {
        clearInterval(lobbyTimerInterval);
        lobbyTimerInterval = setInterval(() => {
            if (lobbyView.style.display === 'none') return;
            const now = serverNowMs();
            document.querySelectorAll('.live-tick').forEach(el => {
                const target = new Date(el.dataset.target).getTime();
                const diff = target - now;
                if (diff <= 0) {
                    el.textContent = '00:00:00';
                } else {
                    el.textContent = formatCountdown(diff);
                }
            });
        }, 1000);
    }

    /* ============================================================
       2. INSTRUCTIONS MODAL
       ============================================================ */
    const instrModal = document.getElementById('instructionsModal');
    const instrAgreeChk = document.getElementById('instrAgreeChk');
    const btnConfirmStart = document.getElementById('btnConfirmStart');
    let pendingTestId = null;

    function openInstructions(test) {
        pendingTestId = test.id;
        document.getElementById('instrTitle').textContent = test.title;
        const qCounts = test.questionCounts || { total: 0 };
        document.getElementById('instrMetaGrid').innerHTML = `
            <div class="instr-meta-box"><strong>${test.durationMinutes || 180}m</strong><span>Duration</span></div>
            <div class="instr-meta-box"><strong>${qCounts.total}</strong><span>Questions</span></div>
            <div class="instr-meta-box"><strong>${test.maxMarks || 0}</strong><span>Max Marks</span></div>
            <div class="instr-meta-box"><strong>72 hrs</strong><span>Result Lock</span></div>
        `;
        instrAgreeChk.checked = false;
        btnConfirmStart.disabled = true;
        instrModal.style.display = 'flex';
    }

    function closeInstructions() {
        instrModal.style.display = 'none';
        pendingTestId = null;
    }

    document.getElementById('btnCloseInstr').addEventListener('click', closeInstructions);
    document.getElementById('btnCancelInstr').addEventListener('click', closeInstructions);
    instrAgreeChk.addEventListener('change', () => {
        btnConfirmStart.disabled = !instrAgreeChk.checked;
    });
    btnConfirmStart.addEventListener('click', () => {
        if (!pendingTestId) return;
        const id = pendingTestId;
        closeInstructions();
        startTestAttempt(id);
    });

    /* ============================================================
       3. LIVE CBT EXAM ENGINE
       ============================================================ */
    const paletteSidebar = document.getElementById('paletteSidebar');
    const paletteOverlay = document.getElementById('paletteOverlay');

    function openPaletteDrawer() {
        paletteSidebar.classList.add('open');
        paletteOverlay.classList.add('open');
    }

    function closePaletteDrawer() {
        paletteSidebar.classList.remove('open');
        paletteOverlay.classList.remove('open');
    }

    document.getElementById('btnPaletteToggle').addEventListener('click', openPaletteDrawer);
    document.getElementById('btnPaletteClose').addEventListener('click', closePaletteDrawer);
    paletteOverlay.addEventListener('click', closePaletteDrawer);

    async function startTestAttempt(testId) {
        try {
            const res = await authFetch(`/api/tests/${encodeURIComponent(testId)}/start`, { method: 'POST' });
            const data = await res.json();

            if (!res.ok) {
                if (data.alreadySubmitted) {
                    const t = allTests.find(x => x.id === testId);
                    showLockedScreen(t ? t.title : 'Mock Test', data.resultReleaseTime, null);
                    return;
                }
                alert(data.error || 'Unable to start test.');
                return;
            }

            syncServerClock(data.serverNow);
            activeTest = data.test;
            activeAttempt = data.attempt;
            responses = { ...(activeAttempt.responses || {}) };

            // Restore any newer local backup if exists
            try {
                const rawBackup = localStorage.getItem(`imagination_test_backup_${activeTest.id}`);
                if (rawBackup) {
                    const backup = JSON.parse(rawBackup);
                    if (backup && backup.attemptId === activeAttempt.id && backup.responses) {
                        responses = { ...responses, ...backup.responses };
                    }
                }
            } catch (_) {}

            // Choose first section that has questions
            activeSection = SECTION_ORDER.find(s => (activeTest.sections[s] || []).length > 0) || 'physics';
            activeIndex = 0;

            document.getElementById('examTestTitle').textContent = activeTest.title;
            updateSaveStatus('Saved ✓');
            showView('exam');
            markCurrentVisited();
            renderExamQuestion();
            renderPalette();
            updateSubjectCounts();
            startExamTimer();

            window.addEventListener('beforeunload', handleBeforeUnload);
        } catch (err) {
            console.error('Error starting test:', err);
            alert('Network error starting test. Please try again.');
        }
    }

    function handleBeforeUnload(e) {
        if (examView.style.display !== 'none' && !isSubmitting) {
            e.preventDefault();
            e.returnValue = '';
        }
    }

    function getCurrentSectionList() {
        if (!activeTest || !activeTest.sections) return [];
        return activeTest.sections[activeSection] || [];
    }

    function getCurrentQuestion() {
        const list = getCurrentSectionList();
        return list[activeIndex] || null;
    }

    function ensureResp(qId) {
        if (!responses[qId]) {
            responses[qId] = { answer: null, markedForReview: false, visited: false };
        }
        return responses[qId];
    }

    function markCurrentVisited() {
        const q = getCurrentQuestion();
        if (q) ensureResp(q.id).visited = true;
    }

    function getQuestionStatus(q) {
        const r = responses[q.id];
        if (!r || !r.visited) return 'not-visited';
        const hasAns = r.answer !== null && r.answer !== undefined && String(r.answer).trim() !== '';
        if (hasAns && r.markedForReview) return 'answered-marked';
        if (r.markedForReview) return 'marked';
        if (hasAns) return 'answered';
        return 'not-answered';
    }

    // Subject tab clicks
    document.querySelectorAll('#subjectTabs .subj-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const sec = tab.dataset.section;
            if (!activeTest) return;
            activeSection = sec;
            activeIndex = 0;
            markCurrentVisited();
            renderSubjectTabs();
            renderExamQuestion();
            renderPalette();
            queueAutosave();
        });
    });

    function renderSubjectTabs() {
        document.querySelectorAll('#subjectTabs .subj-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.section === activeSection);
        });
    }

    function updateSubjectCounts() {
        if (!activeTest) return;
        let totalAnswered = 0;
        let totalQuestions = 0;

        for (const sec of SECTION_ORDER) {
            const list = activeTest.sections[sec] || [];
            const answered = list.filter(q => {
                const r = responses[q.id];
                return r && r.answer !== null && r.answer !== undefined && String(r.answer).trim() !== '';
            }).length;
            totalAnswered += answered;
            totalQuestions += list.length;
            const badge = document.getElementById(`subjCount-${sec}`);
            if (badge) badge.textContent = `${answered}/${list.length}`;
        }

        const pCount = document.getElementById('paletteToggleCount');
        if (pCount) pCount.textContent = `${totalAnswered}/${totalQuestions}`;

        const pct = totalQuestions > 0 ? Math.round((totalAnswered / totalQuestions) * 100) : 0;
        const fill = document.getElementById('examProgressFill');
        const text = document.getElementById('examProgressText');
        if (fill) fill.style.width = `${pct}%`;
        if (text) text.textContent = `${totalAnswered} of ${totalQuestions} answered (${pct}%)`;
    }

    // Toast notification helper
    let toastTimer = null;
    function showExamToast(msg) {
        const el = document.getElementById('examToast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
    }

    // Font size controls
    let examFontPx = 16.5;
    function applyExamFont() {
        const qText = document.getElementById('examQuestionText');
        if (qText) qText.style.fontSize = `${examFontPx}px`;
        document.querySelectorAll('.exam-opt').forEach(o => {
            o.style.fontSize = `${Math.max(13.5, examFontPx - 1)}px`;
        });
    }
    const btnFontDec = document.getElementById('btnFontDec');
    const btnFontInc = document.getElementById('btnFontInc');
    if (btnFontDec) btnFontDec.addEventListener('click', () => {
        examFontPx = Math.max(13.5, examFontPx - 1.5);
        applyExamFont();
    });
    if (btnFontInc) btnFontInc.addEventListener('click', () => {
        examFontPx = Math.min(22, examFontPx + 1.5);
        applyExamFont();
    });

    // Palette filter state
    let paletteFilter = 'all';
    document.querySelectorAll('#paletteFilterBar .pf-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            paletteFilter = btn.dataset.pf;
            document.querySelectorAll('#paletteFilterBar .pf-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderPalette();
        });
    });

    function renderExamQuestion() {
        renderSubjectTabs();
        const list = getCurrentSectionList();
        const q = getCurrentQuestion();
        const qTextEl = document.getElementById('examQuestionText');
        const qImgEl = document.getElementById('examQuestionImage');
        const respEl = document.getElementById('examResponseArea');

        if (!q) {
            document.getElementById('qNumBadge').textContent = `${SECTION_LABELS[activeSection]}`;
            document.getElementById('qSecBadge').textContent = 'No Questions';
            document.getElementById('qMarksBadge').textContent = '—';
            qTextEl.textContent = `No questions have been added to ${SECTION_LABELS[activeSection]} yet.`;
            qImgEl.style.display = 'none';
            respEl.innerHTML = '';
            return;
        }

        const r = ensureResp(q.id);
        const isMcq = q.type === 'single';
        document.getElementById('qNumBadge').textContent = `${SECTION_LABELS[activeSection]} • Q${q.number}`;
        document.getElementById('qSecBadge').textContent = isMcq ? 'Section A • Single Choice MCQ' : 'Section B • Numerical Value';
        document.getElementById('qMarksBadge').textContent = isMcq
            ? `+${activeTest.marksPerQuestion} / -${activeTest.negativeMcq}`
            : `+${activeTest.marksPerQuestion} / -${activeTest.negativeNumerical}`;

        qTextEl.textContent = q.questionText;

        const cleanImg = safeUrl(q.imageUrl);
        if (cleanImg) {
            qImgEl.innerHTML = `<img src="${escapeHtml(cleanImg)}" alt="Question diagram" loading="lazy">`;
            qImgEl.style.display = '';
        } else {
            qImgEl.style.display = 'none';
            qImgEl.innerHTML = '';
        }

        if (isMcq) {
            respEl.innerHTML = `
                <div class="exam-options">
                    ${(q.options || []).map(opt => {
                        const sel = r.answer && String(r.answer).toUpperCase() === String(opt.id).toUpperCase();
                        return `
                        <button type="button" class="exam-opt${sel ? ' selected' : ''}" data-opt="${escapeHtml(opt.id)}">
                            <span class="opt-letter">${escapeHtml(opt.id)}</span>
                            <span class="opt-text">${escapeHtml(opt.text)}</span>
                        </button>`;
                    }).join('')}
                </div>`;

            respEl.querySelectorAll('.exam-opt').forEach(btn => {
                btn.addEventListener('click', () => {
                    r.answer = btn.dataset.opt;
                    r.visited = true;
                    respEl.querySelectorAll('.exam-opt').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    updateSubjectCounts();
                    renderPalette();
                    queueAutosave();
                });
            });
        } else {
            const val = r.answer !== null && r.answer !== undefined ? String(r.answer) : '';
            respEl.innerHTML = `
                <div class="num-panel">
                    <label for="examNumInput">Enter Numerical Value (Integer or Decimal):</label>
                    <input type="text" inputmode="decimal" id="examNumInput" class="num-input-box" value="${escapeHtml(val)}" placeholder="e.g. 12 or -3.5" autocomplete="off">
                    <div class="num-keypad" id="numKeypad">
                        <button type="button" class="kp-btn" data-key="7">7</button>
                        <button type="button" class="kp-btn" data-key="8">8</button>
                        <button type="button" class="kp-btn" data-key="9">9</button>
                        <button type="button" class="kp-btn" data-key="4">4</button>
                        <button type="button" class="kp-btn" data-key="5">5</button>
                        <button type="button" class="kp-btn" data-key="6">6</button>
                        <button type="button" class="kp-btn" data-key="1">1</button>
                        <button type="button" class="kp-btn" data-key="2">2</button>
                        <button type="button" class="kp-btn" data-key="3">3</button>
                        <button type="button" class="kp-btn" data-key="-">−</button>
                        <button type="button" class="kp-btn" data-key="0">0</button>
                        <button type="button" class="kp-btn" data-key=".">.</button>
                        <button type="button" class="kp-btn kp-warn" data-key="BACK">⌫</button>
                        <button type="button" class="kp-btn kp-warn kp-span" data-key="CLEAR">Clear Input</button>
                    </div>
                </div>`;

            const numInput = document.getElementById('examNumInput');
            const applyNumVal = (v) => {
                numInput.value = v;
                r.answer = v.trim() === '' ? null : v.trim();
                r.visited = true;
                updateSubjectCounts();
                renderPalette();
                queueAutosave();
            };

            numInput.addEventListener('input', (e) => {
                const cleaned = e.target.value.replace(/[^0-9.\-]/g, '');
                if (cleaned !== e.target.value) e.target.value = cleaned;
                applyNumVal(cleaned);
            });

            document.getElementById('numKeypad').querySelectorAll('.kp-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const key = btn.dataset.key;
                    let cur = numInput.value;
                    if (key === 'BACK') cur = cur.slice(0, -1);
                    else if (key === 'CLEAR') cur = '';
                    else if (key === '-') cur = cur.startsWith('-') ? cur.slice(1) : '-' + cur;
                    else if (key === '.') { if (!cur.includes('.')) cur += '.'; }
                    else cur += key;
                    applyNumVal(cur);
                });
            });
        }

        document.getElementById('btnExamPrev').disabled = activeIndex === 0 && SECTION_ORDER.indexOf(activeSection) === 0;
        document.getElementById('questionScrollArea').scrollTop = 0;

        applyExamFont();
        typesetMath(document.getElementById('questionScrollArea'));
    }

    function renderPalette() {
        const list = getCurrentSectionList();
        document.getElementById('paletteTitle').textContent = `${SECTION_LABELS[activeSection]} Palette`;

        const counts = { answered: 0, 'not-answered': 0, marked: 0, 'answered-marked': 0, 'not-visited': 0 };
        list.forEach(q => { counts[getQuestionStatus(q)]++; });

        document.getElementById('paletteStats').innerHTML = `
            <div class="pstat"><span class="pal-dot dot-answered">${counts.answered}</span> Answered</div>
            <div class="pstat"><span class="pal-dot dot-not-answered">${counts['not-answered']}</span> Not Answered</div>
            <div class="pstat"><span class="pal-dot dot-marked">${counts.marked}</span> Marked</div>
            <div class="pstat"><span class="pal-dot dot-not-visited">${counts['not-visited']}</span> Not Visited</div>
            <div class="pstat" style="grid-column:span 2;"><span class="pal-dot dot-answered-marked">${counts['answered-marked']}</span> Answered &amp; Marked for Review</div>
        `;

        const mcqGrid = document.getElementById('paletteGridMcq');
        const numGrid = document.getElementById('paletteGridNum');
        mcqGrid.innerHTML = '';
        numGrid.innerHTML = '';

        list.forEach((q, idx) => {
            const st = getQuestionStatus(q);
            const btn = document.createElement('button');
            btn.type = 'button';
            let hide = false;
            if (paletteFilter === 'left' && (st === 'answered' || st === 'answered-marked')) hide = true;
            if (paletteFilter === 'marked' && st !== 'marked' && st !== 'answered-marked') hide = true;
            btn.className = `pal-btn st-${st}${idx === activeIndex ? ' current' : ''}${hide ? ' is-hidden-by-filter' : ''}`;
            btn.textContent = q.number;
            btn.addEventListener('click', () => {
                activeIndex = idx;
                markCurrentVisited();
                renderExamQuestion();
                renderPalette();
                closePaletteDrawer();
                queueAutosave();
            });
            if (q.type === 'single') mcqGrid.appendChild(btn);
            else numGrid.appendChild(btn);
        });

        if (mcqGrid.children.length === 0) mcqGrid.innerHTML = '<span style="grid-column:1/-1;font-size:12px;color:#94A3B8;">No MCQ questions</span>';
        if (numGrid.children.length === 0) numGrid.innerHTML = '<span style="grid-column:1/-1;font-size:12px;color:#94A3B8;">No numerical questions</span>';
    }

    function moveNext() {
        const list = getCurrentSectionList();
        if (activeIndex < list.length - 1) {
            activeIndex++;
        } else {
            // Jump to next section with questions
            const curSecIdx = SECTION_ORDER.indexOf(activeSection);
            for (let i = 1; i < SECTION_ORDER.length; i++) {
                const nextSec = SECTION_ORDER[(curSecIdx + i) % SECTION_ORDER.length];
                if ((activeTest.sections[nextSec] || []).length > 0) {
                    activeSection = nextSec;
                    activeIndex = 0;
                    break;
                }
            }
        }
        markCurrentVisited();
        renderExamQuestion();
        renderPalette();
        updateSubjectCounts();
        queueAutosave();
    }

    function movePrev() {
        if (activeIndex > 0) {
            activeIndex--;
        } else {
            const curSecIdx = SECTION_ORDER.indexOf(activeSection);
            for (let i = curSecIdx - 1; i >= 0; i--) {
                const prevSec = SECTION_ORDER[i];
                const prevList = activeTest.sections[prevSec] || [];
                if (prevList.length > 0) {
                    activeSection = prevSec;
                    activeIndex = prevList.length - 1;
                    break;
                }
            }
        }
        markCurrentVisited();
        renderExamQuestion();
        renderPalette();
    }

    document.getElementById('btnExamPrev').addEventListener('click', movePrev);

    document.getElementById('btnClearResponse').addEventListener('click', () => {
        const q = getCurrentQuestion();
        if (!q) return;
        const r = ensureResp(q.id);
        r.answer = null;
        r.markedForReview = false;
        r.visited = true;
        renderExamQuestion();
        renderPalette();
        updateSubjectCounts();
        queueAutosave();
        showExamToast('Answer cleared');
    });

    document.getElementById('btnMarkReview').addEventListener('click', () => {
        const q = getCurrentQuestion();
        if (q) {
            const r = ensureResp(q.id);
            r.markedForReview = true;
            r.visited = true;
        }
        showExamToast('Marked for review');
        moveNext();
    });

    document.getElementById('btnSaveNext').addEventListener('click', () => {
        const q = getCurrentQuestion();
        if (q) {
            const r = ensureResp(q.id);
            r.markedForReview = false;
            r.visited = true;
        }
        moveNext();
    });

    // Auto-sync when connection comes back online
    window.addEventListener('online', () => {
        if (activeTest && activeAttempt && !isSubmitting) {
            saveResponsesNow();
            showExamToast('Back online — responses synced ✓');
        }
    });

    // Desktop keyboard shortcuts (ignored inside inputs/modals)
    document.addEventListener('keydown', (e) => {
        if (examView.style.display === 'none' || isSubmitting) return;
        if (submitModal.style.display !== 'none') return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        if (e.key === 'ArrowRight') { e.preventDefault(); moveNext(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); movePrev(); }
        else {
            const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', 'a': 'A', 'b': 'B', 'c': 'C', 'd': 'D', 'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D' };
            const opt = map[e.key];
            if (opt) {
                const btn = document.querySelector(`#examResponseArea .exam-opt[data-opt="${opt}"]`);
                if (btn) btn.click();
            }
        }
    });

    // Autosave helpers
    function updateSaveStatus(text) {
        const el = document.getElementById('saveStatus');
        if (el) el.textContent = text;
    }

    function backupLocally() {
        if (!activeTest || !activeAttempt) return;
        try {
            localStorage.setItem(`imagination_test_backup_${activeTest.id}`, JSON.stringify({
                attemptId: activeAttempt.id,
                responses,
                savedAt: Date.now()
            }));
        } catch (_) {}
    }

    function queueAutosave() {
        backupLocally();
        updateSaveStatus('Saving…');
        clearTimeout(autosaveTimeout);
        autosaveTimeout = setTimeout(saveResponsesNow, 700);
    }

    async function saveResponsesNow() {
        if (!activeTest || !activeAttempt || isSubmitting) return;
        try {
            const res = await authFetch(`/api/tests/${encodeURIComponent(activeTest.id)}/responses`, {
                method: 'PUT',
                body: JSON.stringify({ responses })
            });
            if (res.ok) {
                const data = await res.json();
                if (data.serverNow) syncServerClock(data.serverNow);
                if (data.autoSubmitted) {
                    finalizeAfterSubmit(data.resultReleaseTime, null, false, null);
                    return;
                }
                updateSaveStatus('Saved ✓');
            } else {
                updateSaveStatus('Offline backup saved');
            }
        } catch (_) {
            updateSaveStatus('Offline backup saved');
        }
    }

    function startExamTimer() {
        clearInterval(examTimerInterval);
        const timerValue = document.getElementById('timerValue');
        const timerBox = document.getElementById('timerBox');

        const tick = () => {
            if (!activeAttempt || !activeTest) return;
            const deadlineMs = Math.min(
                new Date(activeAttempt.expiresAt).getTime(),
                new Date(activeTest.endTime).getTime()
            );
            const remaining = deadlineMs - serverNowMs();

            if (remaining <= 0) {
                timerValue.textContent = '00:00:00';
                clearInterval(examTimerInterval);
                submitTestNow(true);
                return;
            }

            timerValue.textContent = formatCountdown(remaining);
            timerBox.classList.remove('warning', 'danger');
            if (remaining <= 10 * 60 * 1000) timerBox.classList.add('danger');
            else if (remaining <= 30 * 60 * 1000) timerBox.classList.add('warning');
        };

        tick();
        examTimerInterval = setInterval(tick, 1000);
    }

    // 2-Step Double-Check Submit confirmation modal
    const submitModal = document.getElementById('submitModal');
    const submitStep1Body = document.getElementById('submitStep1Body');
    const submitStep2Body = document.getElementById('submitStep2Body');
    const submitStep1Footer = document.getElementById('submitStep1Footer');
    const submitStep2Footer = document.getElementById('submitStep2Footer');
    const submitDoubleChk = document.getElementById('submitDoubleChk');
    const submitConfirmText = document.getElementById('submitConfirmText');
    const btnFinalSubmit = document.getElementById('btnFinalSubmit');

    function setSubmitModalStep(step) {
        const isStep2 = step === 2;
        document.getElementById('submitStepEyebrow').textContent = isStep2 ? 'STEP 2 OF 2 • DOUBLE-CHECK' : 'STEP 1 OF 2 • REVIEW';
        document.getElementById('submitModalTitle').textContent = isStep2 ? 'Confirm Permanent Submission' : 'Review Before Submitting';
        submitStep1Body.style.display = isStep2 ? 'none' : '';
        submitStep1Footer.style.display = isStep2 ? 'none' : 'flex';
        submitStep2Body.style.display = isStep2 ? '' : 'none';
        submitStep2Footer.style.display = isStep2 ? 'flex' : 'none';

        if (isStep2) {
            submitDoubleChk.checked = false;
            submitConfirmText.value = '';
            btnFinalSubmit.disabled = true;
        }
    }

    function updateFinalSubmitLock() {
        const typedOk = submitConfirmText.value.trim().toUpperCase() === 'SUBMIT';
        btnFinalSubmit.disabled = !(submitDoubleChk.checked && typedOk);
    }

    submitDoubleChk.addEventListener('change', updateFinalSubmitLock);
    submitConfirmText.addEventListener('input', updateFinalSubmitLock);

    function findFirstQuestionByStatus(mode) {
        for (const sec of SECTION_ORDER) {
            const list = activeTest.sections[sec] || [];
            for (let idx = 0; idx < list.length; idx++) {
                const st = getQuestionStatus(list[idx]);
                if (mode === 'left' && st !== 'answered' && st !== 'answered-marked') return { sec, idx };
                if (mode === 'marked' && (st === 'marked' || st === 'answered-marked')) return { sec, idx };
            }
        }
        return null;
    }

    function openSubmitModal() {
        if (!activeTest) return;
        closePaletteDrawer();
        setSubmitModalStep(1);

        let totalQ = 0, totalAns = 0, totalMarked = 0, totalUn = 0;
        const rowsHtml = SECTION_ORDER.map(sec => {
            const list = activeTest.sections[sec] || [];
            let ans = 0, marked = 0;
            list.forEach(q => {
                const st = getQuestionStatus(q);
                if (st === 'answered' || st === 'answered-marked') ans++;
                if (st === 'marked' || st === 'answered-marked') marked++;
            });
            const un = list.length - ans;
            totalQ += list.length; totalAns += ans; totalMarked += marked; totalUn += un;
            return `<tr>
                <td><strong>${SECTION_LABELS[sec]}</strong></td>
                <td>${list.length}</td>
                <td style="color:#16A34A;font-weight:700;">${ans}</td>
                <td style="color:#DC2626;font-weight:700;">${un}</td>
                <td style="color:#7C3AED;font-weight:700;">${marked}</td>
            </tr>`;
        }).join('');

        document.getElementById('submitSummaryTable').innerHTML = `
            <table class="summary-table">
                <thead>
                    <tr><th>Section</th><th>Total</th><th>Answered</th><th>Left</th><th>Marked</th></tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                    <tr style="background:#F8FAFC;font-weight:800;">
                        <td>Total</td><td>${totalQ}</td>
                        <td style="color:#16A34A;">${totalAns}</td>
                        <td style="color:#DC2626;">${totalUn}</td>
                        <td style="color:#7C3AED;">${totalMarked}</td>
                    </tr>
                </tbody>
            </table>`;

        document.getElementById('submitStep2Stats').textContent =
            `Answered: ${totalAns}/${totalQ} • Unanswered: ${totalUn} • Marked: ${totalMarked}`;

        const warnBox = document.getElementById('submitWarningBox');
        if (totalUn > 0 || totalMarked > 0) {
            warnBox.style.display = '';
            warnBox.textContent = `Heads up: You still have ${totalUn} unanswered question(s) and ${totalMarked} marked for review.`;
        } else {
            warnBox.style.display = 'none';
        }

        const jumpBox = document.getElementById('submitQuickJump');
        const firstLeft = findFirstQuestionByStatus('left');
        const firstMarked = findFirstQuestionByStatus('marked');
        if (firstLeft || firstMarked) {
            jumpBox.style.display = 'flex';
            jumpBox.innerHTML = `
                ${firstLeft ? `<button type="button" class="btn btn-outline btn-sm" id="btnJumpLeft">Jump to Unanswered (${SECTION_LABELS[firstLeft.sec]} Q${activeTest.sections[firstLeft.sec][firstLeft.idx].number})</button>` : ''}
                ${firstMarked ? `<button type="button" class="btn btn-purple-outline btn-sm" id="btnJumpMarked">Jump to Marked (${SECTION_LABELS[firstMarked.sec]} Q${activeTest.sections[firstMarked.sec][firstMarked.idx].number})</button>` : ''}
            `;
            const jl = document.getElementById('btnJumpLeft');
            if (jl) jl.addEventListener('click', () => {
                submitModal.style.display = 'none';
                activeSection = firstLeft.sec;
                activeIndex = firstLeft.idx;
                markCurrentVisited();
                renderExamQuestion();
                renderPalette();
            });
            const jm = document.getElementById('btnJumpMarked');
            if (jm) jm.addEventListener('click', () => {
                submitModal.style.display = 'none';
                activeSection = firstMarked.sec;
                activeIndex = firstMarked.idx;
                markCurrentVisited();
                renderExamQuestion();
                renderPalette();
            });
        } else {
            jumpBox.style.display = 'none';
        }

        submitModal.style.display = 'flex';
    }

    document.getElementById('btnOpenSubmitModal').addEventListener('click', openSubmitModal);
    document.getElementById('btnPaletteSubmit').addEventListener('click', openSubmitModal);
    document.getElementById('btnCloseSubmit').addEventListener('click', () => submitModal.style.display = 'none');
    document.getElementById('btnCancelSubmit').addEventListener('click', () => submitModal.style.display = 'none');
    document.getElementById('btnGoStep2').addEventListener('click', () => setSubmitModalStep(2));
    document.getElementById('btnBackStep1').addEventListener('click', () => setSubmitModalStep(1));
    btnFinalSubmit.addEventListener('click', () => submitTestNow(false));

    async function submitTestNow(isAuto = false) {
        if (!activeTest || isSubmitting) return;
        isSubmitting = true;
        clearTimeout(autosaveTimeout);
        clearInterval(examTimerInterval);

        const finalBtn = document.getElementById('btnFinalSubmit');
        finalBtn.disabled = true;
        finalBtn.textContent = 'Submitting…';

        try {
            const res = await authFetch(`/api/tests/${encodeURIComponent(activeTest.id)}/submit`, {
                method: 'POST',
                body: JSON.stringify({ responses, auto: isAuto })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Submission failed');

            if (data.serverNow) syncServerClock(data.serverNow);
            finalizeAfterSubmit(data.resultReleaseTime, data.submittedAt, data.resultUnlocked, activeTest.id);
        } catch (err) {
            console.error('Submit error:', err);
            alert('Error submitting test: ' + err.message + '. Please check connection and click Submit again.');
            isSubmitting = false;
            finalBtn.disabled = false;
            finalBtn.textContent = 'Confirm Final Submit';
        }
    }

    function finalizeAfterSubmit(releaseTime, submittedAt, unlocked, testIdForResult) {
        submitModal.style.display = 'none';
        window.removeEventListener('beforeunload', handleBeforeUnload);
        if (activeTest) {
            try { localStorage.removeItem(`imagination_test_backup_${activeTest.id}`); } catch (_) {}
        }
        const title = activeTest ? activeTest.title : 'Mock Test';
        isSubmitting = false;
        const finalBtn = document.getElementById('btnFinalSubmit');
        finalBtn.disabled = false;
        finalBtn.textContent = 'Confirm Final Submit';

        if (unlocked && testIdForResult) {
            activeTest = null; activeAttempt = null;
            loadTestResult(testIdForResult);
        } else {
            activeTest = null; activeAttempt = null;
            showLockedScreen(title, releaseTime, submittedAt);
        }
    }

    /* ============================================================
       4. 72-HOUR RESULT LOCK SCREEN
       ============================================================ */
    function showLockedScreen(title, releaseIso, submittedAtIso) {
        showView('locked');
        document.getElementById('lockedTestTitle').textContent = title || 'Test Submitted';
        document.getElementById('lockedReleaseDate').textContent = releaseIso
            ? `Unlocks on ${formatDateTime(releaseIso)}`
            : 'Unlocks 72 hours after the test ends';
        document.getElementById('lockedSubmittedAt').textContent = submittedAtIso
            ? `Submitted on: ${formatDateTime(submittedAtIso)}`
            : '';

        const cdEl = document.getElementById('lockedCountdown');
        const update = () => {
            if (!releaseIso) { cdEl.textContent = '—'; return; }
            const diff = new Date(releaseIso).getTime() - serverNowMs();
            if (diff <= 0) {
                cdEl.textContent = 'UNLOCKED!';
                clearInterval(lockedTimerInterval);
            } else {
                cdEl.textContent = formatCountdown(diff);
            }
        };
        update();
        lockedTimerInterval = setInterval(update, 1000);
    }

    document.getElementById('btnLockedBack').addEventListener('click', () => {
        showView('lobby');
        loadTests();
    });

    /* ============================================================
       5. FULL RESULT & SOLUTIONS VIEW
       ============================================================ */
    document.getElementById('btnResultBack').addEventListener('click', () => {
        showView('lobby');
        loadTests();
    });

    async function loadTestResult(testId) {
        try {
            const res = await authFetch(`/api/tests/${encodeURIComponent(testId)}/result`);
            const data = await res.json();

            if (res.status === 403 && data.locked) {
                if (data.serverNow) syncServerClock(data.serverNow);
                showLockedScreen(data.testTitle, data.resultReleaseTime, data.submittedAt);
                return;
            }

            if (!res.ok) throw new Error(data.error || 'Failed to load result');

            resultData = data;
            reviewSection = SECTION_ORDER.find(s => (data.test.sections[s] || []).length > 0) || 'physics';
            reviewFilter = 'all';

            renderResultView();
            showView('result');
        } catch (err) {
            console.error('Result load error:', err);
            alert(err.message || 'Could not load result.');
        }
    }

    function renderResultView() {
        const { test, summary, rank, totalCandidates } = resultData;
        const attempted = summary.correct + summary.wrong;
        const accuracy = attempted > 0 ? Math.round((summary.correct / attempted) * 100) : 0;

        document.getElementById('resultHero').innerHTML = `
            <h1>${escapeHtml(test.title)}</h1>
            <div class="result-kpis">
                <div class="kpi-box"><strong>${summary.totalMarks}/${summary.maxMarks}</strong><span>Total Score</span></div>
                <div class="kpi-box"><strong>${summary.percentage}%</strong><span>Percentage</span></div>
                <div class="kpi-box"><strong>#${rank || '—'} / ${totalCandidates || 1}</strong><span>Rank</span></div>
                <div class="kpi-box"><strong>${accuracy}%</strong><span>Accuracy</span></div>
                <div class="kpi-box"><strong>${summary.correct}</strong><span>Correct</span></div>
                <div class="kpi-box"><strong>${summary.wrong}</strong><span>Wrong</span></div>
                <div class="kpi-box"><strong>${summary.unattempted}</strong><span>Unattempted</span></div>
            </div>
        `;

        document.getElementById('resultSubjects').innerHTML = SECTION_ORDER.map(sec => {
            const s = summary.sections[sec] || { marks: 0, maxMarks: 0, correct: 0, wrong: 0, unattempted: 0, mcqCorrect: 0, mcqWrong: 0, numCorrect: 0, numWrong: 0 };
            return `
            <div class="subj-result-card">
                <h3><span>${SECTION_LABELS[sec]}</span> <span class="sr-marks">${s.marks} / ${s.maxMarks}</span></h3>
                <div class="sr-grid">
                    <div class="sr-cell sr-c"><strong>${s.correct}</strong>Correct</div>
                    <div class="sr-cell sr-w"><strong>${s.wrong}</strong>Wrong</div>
                    <div class="sr-cell sr-u"><strong>${s.unattempted}</strong>Left</div>
                </div>
                <div style="margin-top:10px; font-size:11.5px; color:#64748B; display:flex; justify-content:space-between;">
                    <span>MCQ: ${s.mcqCorrect}✓ / ${s.mcqWrong}✕</span>
                    <span>Num: ${s.numCorrect}✓ / ${s.numWrong}✕</span>
                </div>
            </div>`;
        }).join('');

        document.querySelectorAll('#reviewSubjTabs .r-tab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.sec === reviewSection);
        });
        document.querySelectorAll('#reviewFilterPills .rf-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.rf === reviewFilter);
        });

        renderReviewList();
    }

    document.querySelectorAll('#reviewSubjTabs .r-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            reviewSection = btn.dataset.sec;
            document.querySelectorAll('#reviewSubjTabs .r-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderReviewList();
        });
    });

    document.querySelectorAll('#reviewFilterPills .rf-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            reviewFilter = btn.dataset.rf;
            document.querySelectorAll('#reviewFilterPills .rf-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderReviewList();
        });
    });

    function renderReviewList() {
        const listEl = document.getElementById('reviewList');
        const qs = (resultData.test.sections[reviewSection] || []).slice().sort((a, b) => a.number - b.number);
        const bd = resultData.questionBreakdown || {};

        const filtered = qs.filter(q => {
            if (reviewFilter === 'all') return true;
            const info = bd[q.id];
            return info && info.status === reviewFilter;
        });

        if (filtered.length === 0) {
            listEl.innerHTML = '<div class="state-card">No questions match this filter.</div>';
            return;
        }

        listEl.innerHTML = filtered.map(q => {
            const info = bd[q.id] || { status: 'unattempted', studentAnswer: null, correctAnswer: q.correctAnswer, marksAwarded: 0 };
            const statusLabel = info.status === 'correct'
                ? `<span class="status-pill pill-unlocked">✓ Correct (+${info.marksAwarded})</span>`
                : info.status === 'wrong'
                    ? `<span class="status-pill" style="background:#FEE2E2;color:#991B1B;">✕ Wrong (${info.marksAwarded})</span>`
                    : `<span class="status-pill pill-ended">Unattempted (0)</span>`;

            const img = safeUrl(q.imageUrl);
            const optsHtml = q.type === 'single' ? `
                <div class="rc-opts">
                    ${(q.options || []).map(opt => {
                        const isCor = String(opt.id).toUpperCase() === String(info.correctAnswer).toUpperCase();
                        const isStuWrong = info.status === 'wrong' && info.studentAnswer && String(opt.id).toUpperCase() === String(info.studentAnswer).toUpperCase();
                        const cls = isCor ? 'is-cor' : (isStuWrong ? 'is-stu-wrong' : '');
                        return `<div class="rc-opt ${cls}"><strong>${escapeHtml(opt.id)}:</strong> ${escapeHtml(opt.text)} ${isCor ? '✓' : (isStuWrong ? '✕' : '')}</div>`;
                    }).join('')}
                </div>` : '';

            return `
            <div class="review-card rc-${info.status}">
                <div class="rc-top">
                    <span class="q-num-badge">Q${q.number} &bull; ${q.type === 'single' ? 'MCQ' : 'Numerical'}</span>
                    ${statusLabel}
                </div>
                <div class="rc-qtext">${escapeHtml(q.questionText)}</div>
                ${img ? `<div style="margin-bottom:10px;"><img src="${escapeHtml(img)}" alt="Question image" style="max-width:100%;max-height:240px;border-radius:10px;border:1px solid #E2E8F0;"></div>` : ''}
                ${optsHtml}
                <div class="rc-ans-row">
                    Your Answer: <span style="color:${info.status === 'correct' ? '#16A34A' : info.status === 'wrong' ? '#DC2626' : '#64748B'};">${escapeHtml(info.studentAnswer ?? 'Not Attempted')}</span>
                    &nbsp;|&nbsp;
                    Correct Answer: <span style="color:#16A34A;">${escapeHtml(info.correctAnswer)}</span>
                </div>
                <div class="rc-expl"><strong>Solution:</strong> ${escapeHtml(q.explanation || 'No explanation provided.')}</div>
            </div>`;
        }).join('');

        typesetMath(listEl);
    }

    // Init
    loadTests();
});

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function safeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed) || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
        return trimmed;
    }
    return '';
}
