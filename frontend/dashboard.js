/*  ============================================================
    dashboard.js  –  Dashboard connected to database & REST API
    ============================================================ */

/* ---------- Sidebar toggle ---------- */
const menuBtn  = document.getElementById("menuBtn");
const sidebar  = document.getElementById("sidebar");
const overlay  = document.getElementById("overlay");
const closeBtn = document.getElementById("closeBtn");

function openSidebar() {
    sidebar.classList.add("open");
    overlay.classList.add("show");
    menuBtn.setAttribute("aria-expanded", "true");
}

function closeSidebar() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
    menuBtn.setAttribute("aria-expanded", "false");
}

menuBtn.addEventListener("click", () => {
    if (sidebar.classList.contains("open")) {
        closeSidebar();
    } else {
        openSidebar();
    }
});

closeBtn.addEventListener("click", closeSidebar);
overlay.addEventListener("click", closeSidebar);

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSidebar();
});

/* ---------- Sidebar navigation between pages ---------- */
const navItems = document.querySelectorAll(".nav-item[data-page]");
const pages    = document.querySelectorAll(".page");

function showPage(pageId) {
    const target = document.getElementById(pageId);
    if (!target) return;

    pages.forEach(page => page.classList.toggle("active", page.id === pageId));

    navItems.forEach(item => {
        item.classList.toggle("active", item.dataset.page === pageId);
    });

    history.replaceState(null, "", `#${pageId}`);
    closeSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

navItems.forEach(item => {
    item.addEventListener("click", event => {
        event.preventDefault();
        showPage(item.dataset.page);
    });
});

/* Open the correct page when using a page hash */
function loadPageFromHash() {
    const pageId = location.hash.slice(1);
    if (pageId && document.getElementById(pageId)?.classList.contains("page")) {
        showPage(pageId);
    }
}

window.addEventListener("hashchange", loadPageFromHash);
loadPageFromHash();

/* ============================================================
   AUTH-AWARE & DATABASE INTEGRATION
   ============================================================ */

authReady.then(async (currentUser) => {

    /* ---------- Navbar info & logout ---------- */
    const greeting = document.getElementById("userGreeting");
    const logoutBtn = document.getElementById("navLogoutBtn");

    if (greeting) {
        greeting.textContent = currentUser.name
            ? `Hi, ${currentUser.name}`
            : currentUser.email;
    }

    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            logout();
        });
    }

    /* ---------- Teacher / Admin privileges ---------- */
    if (currentUser.role === "admin") {
        const topAdmin = document.getElementById("topAdminBtn");
        if (topAdmin) topAdmin.style.display = "inline-flex";

        const adminLink = document.getElementById("adminNavLink");
        if (adminLink) adminLink.style.display = "";

        const adminActions = document.getElementById("adminQuickActions");
        if (adminActions) adminActions.style.display = "";
    }

    /* ---------- Load Announcements & Class Links from Database ---------- */
    async function loadDashboardAnnouncements() {
        const container = document.getElementById("dashboardAnnouncements");
        if (!container) return;

        try {
            const res = await authFetch('/api/announcements');
            if (!res.ok) throw new Error('Failed to fetch announcements');
            const data = await res.json();
            const announcements = data.announcements || [];

            if (announcements.length === 0) {
                container.innerHTML = `
                    <div class="empty-announcements">
                        <div class="empty-ann-icon">📢</div>
                        <h3>No announcements yet</h3>
                        <p>Your teachers haven't posted any updates or links yet. Check back soon!</p>
                    </div>`;
                return;
            }

            container.innerHTML = announcements.map(a => {
                const date = a.createdAt
                    ? new Date(a.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric", month: "short", year: "numeric",
                        hour: "2-digit", minute: "2-digit"
                    })
                    : "";

                return `
                <div class="dashboard-ann-card">
                    <div class="dash-ann-top">
                        <h3>${escapeHtml(a.title)}</h3>
                        <span class="dash-ann-date">${date}</span>
                    </div>
                    <p class="dash-ann-body">${escapeHtml(a.body)}</p>
                    ${a.link ? `
                    <a href="${escapeHtml(a.link)}" target="_blank" rel="noopener noreferrer" class="dash-ann-link">
                        ${escapeHtml(a.linkLabel || "Open Class Link")} ↗
                    </a>` : ""}
                    <span class="dash-ann-author">— ${escapeHtml(a.postedBy || "Teacher")}</span>
                </div>`;
            }).join("");

        } catch (err) {
            console.error("Error loading announcements:", err);
            container.innerHTML = `
                <div class="empty-announcements">
                    <p>Unable to load announcements from server.</p>
                </div>`;
        }
    }

    loadDashboardAnnouncements();

    /* ============================================================
       LECTURE PLANNER (Persisted in Database per user)
       ============================================================ */
    const lectureForm  = document.getElementById("lectureForm");
    const lectureList  = document.getElementById("lectureList");
    const lectureCount = document.getElementById("lectureCount");

    let lectures = [];

    async function fetchLectures() {
        try {
            const res = await authFetch('/api/lectures');
            if (res.ok) {
                const data = await res.json();
                lectures = data.lectures || [];
                renderLectures();
            }
        } catch (err) {
            console.error("Error fetching lectures:", err);
        }
    }

    function renderLectures() {
        if (!lectureCount || !lectureList) return;

        lectureCount.textContent =
            `${lectures.length} ${lectures.length === 1 ? "lecture" : "lectures"}`;

        lectureList.replaceChildren();

        if (lectures.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "No lectures planned yet. Add your first lecture above.";
            lectureList.appendChild(empty);
            return;
        }

        lectures
            .slice()
            .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
            .forEach(lecture => {
                const item = document.createElement("div");
                item.className = `lecture-item${lecture.completed ? " completed" : ""}`;

                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.className = "lecture-check";
                checkbox.checked = lecture.completed;
                checkbox.setAttribute("aria-label", "Mark lecture completed");

                checkbox.addEventListener("change", async () => {
                    lecture.completed = checkbox.checked;
                    renderLectures();
                    try {
                        await authFetch(`/api/lectures/${lecture.id}/toggle`, {
                            method: 'PATCH',
                            body: JSON.stringify({ completed: checkbox.checked })
                        });
                    } catch (e) {
                        console.error(e);
                    }
                });

                const details = document.createElement("div");
                details.className = "lecture-details";

                const title = document.createElement("h4");
                title.textContent = lecture.name;

                const date = document.createElement("p");
                date.textContent = `${lecture.date} · ${lecture.time}`;

                details.append(title, date);

                if (lecture.notes) {
                    const notes = document.createElement("p");
                    notes.textContent = lecture.notes;
                    details.appendChild(notes);
                }

                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "delete-lecture";
                remove.textContent = "Delete";
                remove.addEventListener("click", async () => {
                    lectures = lectures.filter(entry => entry.id !== lecture.id);
                    renderLectures();
                    try {
                        await authFetch(`/api/lectures/${lecture.id}`, { method: 'DELETE' });
                    } catch (e) {
                        console.error(e);
                    }
                });

                item.append(checkbox, details, remove);
                lectureList.appendChild(item);
            });
    }

    if (lectureForm) {
        lectureForm.addEventListener("submit", async event => {
            event.preventDefault();

            const name = document.getElementById("lectureName").value.trim();
            const date = document.getElementById("lectureDate").value;
            const time = document.getElementById("lectureTime").value;
            const notes = document.getElementById("lectureNotes").value.trim();

            try {
                const res = await authFetch('/api/lectures', {
                    method: 'POST',
                    body: JSON.stringify({ name, date, time, notes })
                });

                if (res.ok) {
                    const data = await res.json();
                    lectures.push(data.lecture);
                    lectureForm.reset();
                    renderLectures();
                }
            } catch (err) {
                console.error("Error creating lecture:", err);
            }
        });

        fetchLectures();
    }

    /* ============================================================
       MONTHLY PRACTICE LEADERBOARD (Midnight IST Auto-Update)
       ============================================================ */
    let lbCountdownTimer = null;

    function formatDuration(totalSec) {
        const sec = Math.max(0, Math.round(Number(totalSec) || 0));
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const rem = sec % 60;
        if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
        if (mins > 0) return `${mins}m ${rem}s`;
        return `${rem}s`;
    }

    function formatMidnightCountdown(ms) {
        if (ms <= 0) return 'Updating at midnight…';
        const totalSec = Math.floor(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const pad = n => String(n).padStart(2, '0');
        return `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
    }

    async function loadMonthlyLeaderboard() {
        const listEl = document.getElementById('leaderboardList');
        const myCard = document.getElementById('lbMyCard');
        const eyebrow = document.getElementById('lbMonthEyebrow');
        const lastUpEl = document.getElementById('lbLastUpdated');
        const nextUpEl = document.getElementById('lbNextUpdate');
        const adminRefreshBtn = document.getElementById('btnAdminRefreshLb');
        if (!listEl) return;

        if (currentUser.role === 'admin' && adminRefreshBtn) {
            adminRefreshBtn.style.display = 'inline-block';
        }

        try {
            const res = await authFetch('/api/leaderboard');
            if (!res.ok) throw new Error('Failed to load leaderboard');
            const data = await res.json();

            if (eyebrow && data.monthLabel) {
                eyebrow.textContent = `${data.monthLabel.toUpperCase()} • PRACTICE LEADERBOARD`;
            }

            if (lastUpEl && data.lastUpdatedAt) {
                lastUpEl.textContent = `Snapshot updated: ${new Date(data.lastUpdatedAt).toLocaleString('en-IN', {
                    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true
                })}`;
            }

            if (nextUpEl && data.nextUpdateAt) {
                const offsetMs = data.serverNow ? (new Date(data.serverNow).getTime() - Date.now()) : 0;
                const nextMs = new Date(data.nextUpdateAt).getTime();
                clearInterval(lbCountdownTimer);
                const tick = () => {
                    const diff = nextMs - (Date.now() + offsetMs);
                    if (diff <= 0) {
                        nextUpEl.textContent = 'Midnight reached! Reloading standings…';
                        clearInterval(lbCountdownTimer);
                        loadMonthlyLeaderboard();
                        return;
                    }
                    nextUpEl.textContent = `Next midnight update (12:00 AM IST) in ${formatMidnightCountdown(diff)}`;
                };
                tick();
                lbCountdownTimer = setInterval(tick, 1000);
            }

            // Show user's own standing + today's pending progress
            if (myCard) {
                const mine = data.myStanding;
                const pending = data.pendingToday || { solvedCount: 0, totalTimeSeconds: 0 };
                myCard.style.display = 'grid';
                myCard.innerHTML = `
                    <div class="lb-my-stat">
                        <strong>${mine ? '#' + mine.rank : '—'}</strong>
                        <span>Your Monthly Rank</span>
                    </div>
                    <div class="lb-my-stat">
                        <strong>${mine ? mine.solvedCount : 0}</strong>
                        <span>Solved (As of 12 AM)</span>
                    </div>
                    <div class="lb-my-stat">
                        <strong>${mine ? formatDuration(mine.totalTimeSeconds) : '0s'}</strong>
                        <span>Total Solve Time</span>
                    </div>
                    <div class="lb-my-stat">
                        <strong>+${pending.solvedCount}</strong>
                        <span>Solved Today (Updates 12 AM)</span>
                    </div>
                `;
            }

            const entries = data.entries || [];
            if (entries.length === 0) {
                listEl.innerHTML = `
                    <div class="empty-announcements" style="border:none;">
                        <div class="empty-ann-icon">🏆</div>
                        <h3>No standings published yet for ${escapeHtml(data.monthLabel || 'this month')}</h3>
                        <p>Solve questions in the Practice Arena! Standings update automatically every night at <strong>12:00 AM IST</strong>.</p>
                    </div>`;
                return;
            }

            listEl.innerHTML = `
                <div class="lb-table-wrap">
                    <table class="lb-table">
                        <thead>
                            <tr>
                                <th>Rank</th>
                                <th>Student</th>
                                <th>Solved (${escapeHtml(data.monthLabel || 'This Month')})</th>
                                <th>Total Time</th>
                                <th>Avg / Question</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${entries.map(e => {
                                const isMe = e.userId === currentUser.id;
                                const medal = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : '';
                                const rankCls = e.rank <= 3 ? `lb-rank-${e.rank}` : '';
                                return `
                                <tr class="${isMe ? 'is-me' : ''}">
                                    <td><span class="lb-rank-badge ${rankCls}">${medal} #${e.rank}</span></td>
                                    <td>
                                        <strong>${escapeHtml(e.userName)}</strong>
                                        ${isMe ? '<span class="lb-you-pill">YOU</span>' : ''}
                                    </td>
                                    <td><strong>${e.solvedCount}</strong> Qs</td>
                                    <td style="font-family:monospace; font-weight:700;">${formatDuration(e.totalTimeSeconds)}</td>
                                    <td style="color:#64748B;">${formatDuration(e.avgTimeSeconds)}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>`;
        } catch (err) {
            console.error('Error loading leaderboard:', err);
            listEl.innerHTML = '<div class="loading-state" style="color:#DC2626;">Unable to load monthly leaderboard.</div>';
        }
    }

    const btnAdminRefreshLb = document.getElementById('btnAdminRefreshLb');
    if (btnAdminRefreshLb) {
        btnAdminRefreshLb.addEventListener('click', async () => {
            btnAdminRefreshLb.disabled = true;
            btnAdminRefreshLb.textContent = 'Refreshing…';
            try {
                await authFetch('/api/admin/leaderboard/refresh', { method: 'POST' });
                await loadMonthlyLeaderboard();
            } finally {
                btnAdminRefreshLb.disabled = false;
                btnAdminRefreshLb.textContent = '🔄 Refresh Now (Admin)';
            }
        });
    }

    loadMonthlyLeaderboard();
});

function escapeHtml(text) {
    if (!text) return "";
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}
