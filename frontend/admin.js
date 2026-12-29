/*  ============================================================
    admin.js  –  Private Coaching Admin Panel Logic
    Option 3: Pre-enrollment & Private Account Management
    ============================================================ */

authReady.then(async (currentUser) => {

    /* Only teachers/admins can access this page */
    if (currentUser.role !== "admin") {
        window.location.href = "/dashboard";
        return;
    }

    document.getElementById("adminEmail").textContent = currentUser.email;

    /* Logout */
    document.getElementById("logoutBtn").addEventListener("click", () => {
        logout();
    });

    /* Tab switching */
    const tabBtns   = document.querySelectorAll(".tab-btn");
    const tabPanels = document.querySelectorAll(".tab-content");

    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => b.classList.remove("active"));
            tabPanels.forEach(p => p.classList.remove("active"));
            btn.classList.add("active");
            const panel = document.getElementById("tab-" + btn.dataset.tab);
            if (panel) panel.classList.add("active");
        });
    });

    // Support opening a specific tab via URL hash (e.g. admin.html#tests)
    const initialHashTab = (location.hash || "").slice(1);
    if (initialHashTab) {
        const hashBtn = document.querySelector(`.tab-btn[data-tab="${initialHashTab}"]`);
        if (hashBtn) hashBtn.click();
    }

    /* Filter switching */
    const filterBtns = document.querySelectorAll(".filter-btn");
    let currentFilter = "all";

    filterBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            filterBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentFilter = btn.dataset.filter;
            renderUsers();
        });
    });

    /* ============================================================
       STUDENT MANAGEMENT (Option 3: Pre-enrollment)
       ============================================================ */
    let allUsers = [];

    // Password generator helper
    const btnGen = document.getElementById("btnGenPassword");
    const pwdInput = document.getElementById("newStudentPassword");
    if (btnGen && pwdInput) {
        btnGen.addEventListener("click", () => {
            const randomCode = Math.floor(1000 + Math.random() * 9000);
            pwdInput.value = `Maths@${randomCode}`;
        });
    }

    // Enroll student form handler
    const createForm = document.getElementById("createStudentForm");
    const enrollFeedback = document.getElementById("enrollFeedback");

    createForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const name     = document.getElementById("newStudentName").value.trim();
        const email    = document.getElementById("newStudentEmail").value.trim().toLowerCase();
        const password = document.getElementById("newStudentPassword").value.trim();
        const submitBtn = createForm.querySelector("button[type=submit]");

        submitBtn.disabled = true;
        submitBtn.textContent = "Creating student account…";
        enrollFeedback.textContent = "";

        try {
            const res = await authFetch('/api/admin/students', {
                method: 'POST',
                body: JSON.stringify({ name, email, password })
            });

            const data = await res.json();

            if (!res.ok) {
                enrollFeedback.style.color = "#DC2626";
                enrollFeedback.textContent = data.error || "Failed to create student account.";
                return;
            }

            enrollFeedback.style.color = "#16A34A";
            enrollFeedback.innerHTML = `✓ Student <strong>${escapeHtml(name)}</strong> enrolled successfully! Give them this password: <code>${escapeHtml(password)}</code>`;

            createForm.reset();
            await loadUsers();

        } catch (err) {
            console.error("Error creating student:", err);
            enrollFeedback.style.color = "#DC2626";
            enrollFeedback.textContent = "Server error creating student account.";
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "➕ Create & Enroll Student";
        }
    });

    async function loadUsers() {
        try {
            const res = await authFetch('/api/admin/users');
            if (!res.ok) throw new Error('Failed to fetch users');
            const data = await res.json();
            allUsers = data.users || [];
            updateCounts();
            renderUsers();
        } catch (err) {
            console.error("Error loading users from database:", err);
            document.getElementById("userList").innerHTML =
                '<div class="empty-state">Could not connect to database. Please check server.</div>';
        }
    }

    function updateCounts() {
        const approved = allUsers.filter(u => u.status === "approved" && u.role === "student").length;
        const rejected = allUsers.filter(u => u.status === "rejected").length;

        document.getElementById("approvedCount").textContent = approved;
        document.getElementById("rejectedCount").textContent = rejected;
        document.getElementById("allCount").textContent      = allUsers.length;
    }

    function renderUsers() {
        const container = document.getElementById("userList");
        const filtered  = currentFilter === "all"
            ? allUsers
            : allUsers.filter(u => u.status === currentFilter);

        if (filtered.length === 0) {
            container.innerHTML =
                `<div class="empty-state">No students found under this filter.</div>`;
            return;
        }

        container.innerHTML = filtered.map(user => {
            const date = user.createdAt
                ? new Date(user.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric", month: "short", year: "numeric"
                })
                : "—";

            const isActive = user.status === "approved";
            const statusBadge = isActive
                ? `<span class="status-badge status-approved">Active</span>`
                : `<span class="status-badge status-rejected">Suspended</span>`;

            const actions = user.role === "admin"
                ? `<span class="admin-tag">Teacher / Admin</span>`
                : `
                <div class="user-actions">
                    <button class="action-btn reset-pwd-btn" data-id="${user.id}" data-name="${escapeHtml(user.name)}" title="Change password for student">🔑 Reset Password</button>
                    ${isActive
                        ? `<button class="action-btn suspend-btn" data-id="${user.id}" title="Temporarily block access">🚫 Suspend</button>`
                        : `<button class="action-btn approve-btn" data-id="${user.id}" title="Restore access">✓ Activate</button>`
                    }
                    <button class="action-btn delete-btn" data-id="${user.id}" data-name="${escapeHtml(user.name)}" title="Delete student record">🗑️ Delete</button>
                </div>`;

            return `
            <div class="user-card">
                <div class="user-info">
                    <div class="user-avatar">${escapeHtml((user.name || "?")[0].toUpperCase())}</div>
                    <div>
                        <h4>${escapeHtml(user.name || "Unknown")}</h4>
                        <p>${escapeHtml(user.email || "")}</p>
                        <span class="user-date">Enrolled: ${date}</span>
                    </div>
                </div>
                <div class="user-right">
                    ${statusBadge}
                    ${actions}
                </div>
            </div>`;
        }).join("");

        // Attach action handlers
        container.querySelectorAll(".reset-pwd-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                const newPwd = prompt(`Enter new password for student "${btn.dataset.name}":`, "Maths@2026");
                if (!newPwd || newPwd.trim().length < 6) {
                    if (newPwd !== null) alert("Password must be at least 6 characters long.");
                    return;
                }

                try {
                    const res = await authFetch(`/api/admin/students/${btn.dataset.id}/reset-password`, {
                        method: 'PATCH',
                        body: JSON.stringify({ newPassword: newPwd.trim() })
                    });
                    if (!res.ok) throw new Error('Password reset failed');
                    alert(`Password for ${btn.dataset.name} updated to: ${newPwd.trim()}`);
                } catch (err) {
                    alert("Failed to reset student password.");
                }
            });
        });

        container.querySelectorAll(".suspend-btn").forEach(btn => {
            btn.addEventListener("click", () => updateUserStatus(btn.dataset.id, "rejected"));
        });

        container.querySelectorAll(".approve-btn").forEach(btn => {
            btn.addEventListener("click", () => updateUserStatus(btn.dataset.id, "approved"));
        });

        container.querySelectorAll(".delete-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                if (confirm(`Are you sure you want to completely remove ${btn.dataset.name} from the platform?`)) {
                    await authFetch(`/api/admin/users/${btn.dataset.id}`, { method: 'DELETE' });
                    await loadUsers();
                }
            });
        });
    }

    async function updateUserStatus(userId, newStatus) {
        try {
            const res = await authFetch(`/api/admin/users/${userId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: newStatus })
            });

            if (!res.ok) throw new Error('Status update failed');
            await loadUsers();
        } catch (err) {
            console.error("Error updating user status:", err);
            alert("Failed to update user status.");
        }
    }

    /* Initial load of users */
    loadUsers();

    /* ============================================================
       ANNOUNCEMENTS MANAGEMENT (Links & Important Info for classes)
       ============================================================ */
    const annForm = document.getElementById("announcementForm");

    annForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const title     = document.getElementById("annTitle").value.trim();
        const body      = document.getElementById("annBody").value.trim();
        const link      = document.getElementById("annLink").value.trim();
        const linkLabel = document.getElementById("annLinkLabel").value.trim();
        const submitBtn = annForm.querySelector("button[type=submit]");

        submitBtn.disabled    = true;
        submitBtn.textContent = "Saving to database…";

        try {
            const res = await authFetch('/api/announcements', {
                method: 'POST',
                body: JSON.stringify({ title, body, link, linkLabel })
            });

            if (!res.ok) throw new Error('Failed to save announcement');

            annForm.reset();
            await loadAnnouncements();
        } catch (err) {
            console.error("Error saving announcement:", err);
            alert("Failed to post announcement. Please try again.");
        } finally {
            submitBtn.disabled    = false;
            submitBtn.textContent = "📢 Post to Student Dashboard";
        }
    });

    async function loadAnnouncements() {
        const container = document.getElementById("announcementList");
        try {
            const res = await authFetch('/api/announcements');
            if (!res.ok) throw new Error('Failed to load announcements');
            const data = await res.json();
            const announcements = data.announcements || [];

            if (announcements.length === 0) {
                container.innerHTML = '<div class="empty-state">No announcements in database yet.</div>';
                return;
            }

            container.innerHTML = announcements.map(a => {
                const date = a.createdAt
                    ? new Date(a.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
                    })
                    : "";

                return `
                <div class="ann-card">
                    <div class="ann-header">
                        <h4>${escapeHtml(a.title)}</h4>
                        <button class="delete-ann" data-id="${a.id}" title="Delete announcement">✕</button>
                    </div>
                    <p class="ann-body">${escapeHtml(a.body)}</p>
                    ${a.link ? `<a href="${escapeHtml(a.link)}" target="_blank" rel="noopener noreferrer" class="ann-link">
                        ${escapeHtml(a.linkLabel || a.link)} ↗
                    </a>` : ""}
                    <div class="ann-meta">
                        <span>By ${escapeHtml(a.postedBy || "Admin")}</span>
                        <span>${date}</span>
                    </div>
                </div>`;
            }).join("");

            container.querySelectorAll(".delete-ann").forEach(btn => {
                btn.addEventListener("click", async () => {
                    if (confirm("Delete this announcement from database?")) {
                        await authFetch(`/api/announcements/${btn.dataset.id}`, { method: 'DELETE' });
                        await loadAnnouncements();
                    }
                });
            });

            // Render MathJax formulas in announcements list
            if (window.MathJax && window.MathJax.typesetPromise) {
                window.MathJax.typesetPromise([container]).catch(() => {});
            }

        } catch (err) {
            console.error("Error fetching announcements:", err);
            container.innerHTML = '<div class="empty-state">Error loading announcements.</div>';
        }
    }

    loadAnnouncements();

    /* ============================================================
       JEE QUESTION BANK MANAGEMENT (Teachers add questions per chapter)
       ============================================================ */
    const qChapterSelect     = document.getElementById("qChapterSelect");
    const filterQuestionChap = document.getElementById("filterQuestionChapter");
    const qTypeSelect        = document.getElementById("qTypeSelect");
    const dynamicOptionsArea = document.getElementById("dynamicOptionsArea");
    const addQuestionForm    = document.getElementById("addQuestionForm");
    const qFormFeedback      = document.getElementById("qFormFeedback");
    const adminQuestionList  = document.getElementById("adminQuestionList");

    let adminChapters = [];

    // 1. Load chapters into dropdowns
    async function initChapterDropdowns() {
        try {
            const res = await authFetch('/api/practice/chapters');
            if (res.ok) {
                const data = await res.json();
                adminChapters = data.chapters || [];

                const imgPracticeChapter = document.getElementById("imgPracticeChapter");
                adminChapters.forEach(ch => {
                    const opt1 = document.createElement("option");
                    opt1.value = ch.id;
                    opt1.textContent = `${ch.name} (${ch.questionCount} Qs)`;
                    qChapterSelect.appendChild(opt1);

                    const opt2 = document.createElement("option");
                    opt2.value = ch.id;
                    opt2.textContent = ch.name;
                    filterQuestionChap.appendChild(opt2);

                    if (imgPracticeChapter) {
                        const opt3 = document.createElement("option");
                        opt3.value = ch.id;
                        opt3.textContent = `${ch.name} (${ch.questionCount} Qs)`;
                        imgPracticeChapter.appendChild(opt3);
                    }
                });
            }
        } catch (e) {
            console.error('Error loading chapters in admin:', e);
        }
    }

    // 2. Render dynamic options input area
    function renderDynamicOptions(type) {
        if (!dynamicOptionsArea) return;

        if (type === "single") {
            dynamicOptionsArea.innerHTML = `
                <div style="background:#F8FAFC; padding:16px; border-radius:12px; border:1px solid var(--border);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <span style="font-size:13px; font-weight:700; color:var(--text);">Options (4 Options - Select 1 Correct Answer)</span>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="radio" name="singleCorrectOpt" value="A" checked id="radioA" style="width:18px; height:18px; accent-color:var(--blue); cursor:pointer;">
                            <label for="radioA" style="font-weight:700; width:24px;">A:</label>
                            <input type="text" id="optA" placeholder="Option A text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="radio" name="singleCorrectOpt" value="B" id="radioB" style="width:18px; height:18px; accent-color:var(--blue); cursor:pointer;">
                            <label for="radioB" style="font-weight:700; width:24px;">B:</label>
                            <input type="text" id="optB" placeholder="Option B text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="radio" name="singleCorrectOpt" value="C" id="radioC" style="width:18px; height:18px; accent-color:var(--blue); cursor:pointer;">
                            <label for="radioC" style="font-weight:700; width:24px;">C:</label>
                            <input type="text" id="optC" placeholder="Option C text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="radio" name="singleCorrectOpt" value="D" id="radioD" style="width:18px; height:18px; accent-color:var(--blue); cursor:pointer;">
                            <label for="radioD" style="font-weight:700; width:24px;">D:</label>
                            <input type="text" id="optD" placeholder="Option D text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                    </div>
                </div>
            `;
        } else if (type === "multiple") {
            dynamicOptionsArea.innerHTML = `
                <div style="background:#FAF5FF; padding:16px; border-radius:12px; border:1px solid #E9D5FF;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <span style="font-size:13px; font-weight:700; color:#6B21A8;">Options (Check all that are correct - One or more):</span>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="checkbox" name="multiCorrectOpt" value="A" id="chkA" style="width:18px; height:18px; accent-color:#7C3AED; cursor:pointer;">
                            <label for="chkA" style="font-weight:700; width:24px;">A:</label>
                            <input type="text" id="optA" placeholder="Option A text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="checkbox" name="multiCorrectOpt" value="B" id="chkB" style="width:18px; height:18px; accent-color:#7C3AED; cursor:pointer;">
                            <label for="chkB" style="font-weight:700; width:24px;">B:</label>
                            <input type="text" id="optB" placeholder="Option B text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="checkbox" name="multiCorrectOpt" value="C" id="chkC" style="width:18px; height:18px; accent-color:#7C3AED; cursor:pointer;">
                            <label for="chkC" style="font-weight:700; width:24px;">C:</label>
                            <input type="text" id="optC" placeholder="Option C text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <input type="checkbox" name="multiCorrectOpt" value="D" id="chkD" style="width:18px; height:18px; accent-color:#7C3AED; cursor:pointer;">
                            <label for="chkD" style="font-weight:700; width:24px;">D:</label>
                            <input type="text" id="optD" placeholder="Option D text or value" required style="flex:1; padding:10px; border:1px solid var(--border); border-radius:8px; font-size:14px;">
                        </div>
                    </div>
                </div>
            `;
        } else if (type === "numerical") {
            dynamicOptionsArea.innerHTML = `
                <div style="background:#ECFDF5; padding:16px; border-radius:12px; border:1px solid #A7F3D0;">
                    <label for="numCorrectAnswer" style="font-size:13px; font-weight:700; color:#065F46; display:block; margin-bottom:6px;">Correct Numerical Value (Integer or Decimal)</label>
                    <input type="number" step="any" id="numCorrectAnswer" placeholder="e.g. 6 or 0.5" required style="width:100%; max-width:320px; padding:12px; border:1px solid #A7F3D0; border-radius:8px; font-size:16px; font-family:monospace; font-weight:700; color:#065F46;">
                </div>
            `;
        }
    }

    if (qTypeSelect) {
        qTypeSelect.addEventListener("change", (e) => {
            renderDynamicOptions(e.target.value);
        });
        renderDynamicOptions("single"); // default
    }

    // 3. Handle Add Question Form Submit
    if (addQuestionForm) {
        addQuestionForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            const chapterId   = qChapterSelect.value;
            const type        = qTypeSelect.value;
            const difficulty  = document.getElementById("qDifficultySelect").value;
            const questionText = document.getElementById("qProblemText").value.trim();
            const explanation = document.getElementById("qExplanation").value.trim();
            const submitBtn   = document.getElementById("btnSaveQuestion");

            if (!chapterId) {
                alert("Please select a JEE Chapter.");
                return;
            }

            let options = [];
            let correctAnswer = null;

            if (type === "single") {
                const optA = document.getElementById("optA").value.trim();
                const optB = document.getElementById("optB").value.trim();
                const optC = document.getElementById("optC").value.trim();
                const optD = document.getElementById("optD").value.trim();
                options = [
                    { id: "A", text: optA },
                    { id: "B", text: optB },
                    { id: "C", text: optC },
                    { id: "D", text: optD }
                ];
                const checkedRadio = document.querySelector('input[name="singleCorrectOpt"]:checked');
                correctAnswer = checkedRadio ? checkedRadio.value : "A";

            } else if (type === "multiple") {
                const optA = document.getElementById("optA").value.trim();
                const optB = document.getElementById("optB").value.trim();
                const optC = document.getElementById("optC").value.trim();
                const optD = document.getElementById("optD").value.trim();
                options = [
                    { id: "A", text: optA },
                    { id: "B", text: optB },
                    { id: "C", text: optC },
                    { id: "D", text: optD }
                ];
                const checkedBoxes = Array.from(document.querySelectorAll('input[name="multiCorrectOpt"]:checked')).map(cb => cb.value);
                if (checkedBoxes.length === 0) {
                    alert("Please check at least one correct option for Multiple Choice.");
                    return;
                }
                correctAnswer = checkedBoxes;

            } else if (type === "numerical") {
                const numAns = document.getElementById("numCorrectAnswer").value.trim();
                if (!numAns) {
                    alert("Please enter the correct numerical value.");
                    return;
                }
                correctAnswer = numAns;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = "Saving question…";
            qFormFeedback.textContent = "";

            try {
                const res = await authFetch('/api/admin/questions', {
                    method: 'POST',
                    body: JSON.stringify({
                        chapterId,
                        type,
                        questionText,
                        options,
                        correctAnswer,
                        explanation,
                        difficulty
                    })
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to save question');

                qFormFeedback.style.color = "#16A34A";
                qFormFeedback.textContent = "✓ Question added successfully to chapter!";

                document.getElementById("qProblemText").value = "";
                document.getElementById("qExplanation").value = "";
                renderDynamicOptions(type); // reset options inputs

                await loadAdminQuestions(filterQuestionChap.value);

            } catch (err) {
                console.error('Error saving question:', err);
                qFormFeedback.style.color = "#DC2626";
                qFormFeedback.textContent = err.message || "Failed to add question.";
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = "➕ Save Question to Chapter";
            }
        });
    }

    // 4. Load Admin Question Bank
    async function loadAdminQuestions(chapterFilter = "") {
        if (!adminQuestionList) return;
        adminQuestionList.innerHTML = '<div class="loading-state">Loading questions…</div>';

        try {
            const url = chapterFilter ? `/api/admin/questions?chapter=${encodeURIComponent(chapterFilter)}` : '/api/admin/questions';
            const res = await authFetch(url);
            if (!res.ok) throw new Error('Failed to fetch questions');
            const data = await res.json();
            const questions = data.questions || [];

            if (questions.length === 0) {
                adminQuestionList.innerHTML = '<div class="empty-state">No questions found in this chapter. Add your first question above!</div>';
                return;
            }

            adminQuestionList.innerHTML = questions.map((q, idx) => {
                let ansStr = "";
                if (Array.isArray(q.correctAnswer)) {
                    ansStr = q.correctAnswer.join(", ");
                } else {
                    ansStr = String(q.correctAnswer);
                }

                return `
                <div class="ann-card" style="margin-bottom:18px;">
                    <div class="ann-header">
                        <div>
                            <span class="chapter-cat-badge" style="margin-right:6px;">${escapeHtml(q.chapterName)}</span>
                            <span style="font-size:11px; font-weight:700; padding:3px 8px; border-radius:6px; background:#F1F5F9; color:#475569;">${escapeHtml(q.difficulty || "JEE Main")}</span>
                            <span style="font-size:11px; font-weight:700; padding:3px 8px; border-radius:6px; background:#EFF6FF; color:#1D4ED8; margin-left:6px;">${escapeHtml(q.type.toUpperCase())}</span>
                        </div>
                        <button class="delete-q-btn" data-id="${q.id}" style="border:none; background:#FEE2E2; color:#DC2626; padding:6px 12px; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer;">✕ Delete</button>
                    </div>

                    <p style="font-size:15px; font-weight:600; color:#1E293B; margin:12px 0; line-height:1.6; white-space:pre-wrap;">${escapeHtml(q.questionText)}</p>

                    ${q.options && q.options.length > 0 ? `
                        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:8px; margin-bottom:12px;">
                            ${q.options.map(opt => {
                                const isCorrectOpt = Array.isArray(q.correctAnswer)
                                    ? q.correctAnswer.includes(opt.id)
                                    : String(q.correctAnswer).toUpperCase() === opt.id;

                                return `
                                <div style="padding:8px 12px; border-radius:8px; border:1px solid ${isCorrectOpt ? '#10B981' : '#E2E8F0'}; background:${isCorrectOpt ? '#ECFDF5' : '#F8FAFC'}; font-size:13px; color:${isCorrectOpt ? '#065F46' : '#334155'}; font-weight:${isCorrectOpt ? '700' : '500'};">
                                    <strong>${opt.id}:</strong> ${escapeHtml(opt.text)} ${isCorrectOpt ? '✓' : ''}
                                </div>`;
                            }).join("")}
                        </div>
                    ` : ''}

                    <div style="font-size:13px; font-weight:700; color:#065F46; margin-bottom:8px;">
                        Correct Answer: ${escapeHtml(ansStr)}
                    </div>

                    <div style="font-size:12px; color:#475569; background:#F8FAFC; padding:10px 14px; border-radius:8px; border:1px solid #E2E8F0; line-height:1.6; white-space:pre-wrap;">
                        <strong>Solution:</strong> ${escapeHtml(q.explanation || "No explanation.")}
                    </div>
                </div>`;
            }).join("");

            // Delete question handler
            adminQuestionList.querySelectorAll(".delete-q-btn").forEach(btn => {
                btn.addEventListener("click", async () => {
                    if (confirm("Are you sure you want to delete this question?")) {
                        try {
                            const res = await authFetch(`/api/admin/questions/${btn.dataset.id}`, { method: 'DELETE' });
                            if (res.ok) {
                                await loadAdminQuestions(filterQuestionChap.value);
                            }
                        } catch (e) {
                            alert("Failed to delete question.");
                        }
                    }
                });
            });

            // Render MathJax formulas in admin question list
            if (window.MathJax && window.MathJax.typesetPromise) {
                window.MathJax.typesetPromise([adminQuestionList]).catch(() => {});
            }

        } catch (err) {
            console.error('Error loading questions:', err);
            adminQuestionList.innerHTML = '<div class="empty-state">Error loading question bank.</div>';
        }
    }

    if (filterQuestionChap) {
        filterQuestionChap.addEventListener("change", (e) => {
            loadAdminQuestions(e.target.value);
        });
    }

    initChapterDropdowns();
    loadAdminQuestions();

    /* ===============================================================
       "DO YOU KNOW?" FACTS MANAGEMENT
    =============================================================== */

    async function loadFacts() {
        const list = document.getElementById('factList');
        if (!list) return;
        list.innerHTML = '<div class="loading-state">Loading facts from database…</div>';

        try {
            const res = await authFetch('/api/admin/facts');
            if (!res.ok) throw new Error('Failed to load facts');
            const data = await res.json();
            const facts = data.facts || [];
            const nowMs = data.serverNow ? new Date(data.serverNow).getTime() : Date.now();

            if (facts.length === 0) {
                list.innerHTML = '<div class="empty-state">No facts posted yet. Add a mathematical wonder above!</div>';
                return;
            }

            list.innerHTML = facts.map(f => {
                const imgUrl = safeUrl(f.imageUrl);
                const expiresMs = f.expiresAt ? new Date(f.expiresAt).getTime() : 0;
                const remMin = Math.max(0, Math.ceil((expiresMs - nowMs) / 60000));
                const remLabel = `${Math.floor(remMin / 60)}h ${remMin % 60}m left`;
                let statusBadge = '<span class="tm-badge" style="background:#F1F5F9;color:#64748B;">Expired (&gt;24h)</span>';
                if (f.isLiveOnHomepage) {
                    statusBadge = `<span class="tm-badge tm-badge-published">● Live on Homepage (${remLabel})</span>`;
                } else if (f.isActive) {
                    statusBadge = `<span class="tm-badge tm-badge-draft">Queued / Replaced (${remLabel})</span>`;
                }

                return `
                <div class="ann-card" style="border-left:4px solid ${f.isLiveOnHomepage ? '#16A34A' : f.isActive ? '#7C3AED' : '#CBD5E1'};">
                    <div class="ann-header">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <h4 style="color:#172033; margin:0;">${escapeHtml(f.title || 'Mathematical Fact')}</h4>
                            ${statusBadge}
                        </div>
                        <button type="button" class="delete-ann delete-fact-btn" data-id="${escapeHtml(f.id)}" title="Delete fact">✕ Delete</button>
                    </div>
                    <p class="ann-body">${escapeHtml(f.body)}</p>
                    ${imgUrl ? `<div style="margin:8px 0;"><img src="${escapeHtml(imgUrl)}" alt="Fact image" style="max-width:240px; max-height:150px; object-fit:cover; border-radius:10px; border:1px solid #E5E7EB;"></div>` : ''}
                    <div class="ann-meta">
                        <span>Posted by ${escapeHtml(f.postedBy || 'Admin')}</span>
                        <span>${f.createdAt ? new Date(f.createdAt).toLocaleString('en-IN') : ''}</span>
                    </div>
                </div>`;
            }).join('');

            list.querySelectorAll('.delete-fact-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!confirm('Delete this fact from the landing page?')) return;
                    try {
                        const delRes = await authFetch(`/api/facts/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                        if (delRes.ok) {
                            await loadFacts();
                        } else {
                            alert('Failed to delete fact.');
                        }
                    } catch (err) {
                        alert('Error: ' + err.message);
                    }
                });
            });

        } catch (err) {
            console.error('Error loading facts:', err);
            list.innerHTML = '<div class="empty-state" style="color:#DC2626;">Failed to load facts.</div>';
        }
    }

    // Post fact form
    const factForm = document.getElementById('factForm');
    if (factForm) {
        factForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const feedback = document.getElementById('factFeedback');
            const title    = document.getElementById('factTitle').value.trim();
            const body     = document.getElementById('factBody').value.trim();
            const imageUrl = document.getElementById('factImageUrl').value.trim();

            if (!body) {
                feedback.style.color = '#DC2626';
                feedback.textContent = 'Fact description is required.';
                return;
            }

            feedback.style.color = '#2563EB';
            feedback.textContent = 'Publishing fact…';

            try {
                const res = await authFetch('/api/facts', {
                    method: 'POST',
                    body: JSON.stringify({ title, body, imageUrl: imageUrl || null })
                });

                if (res.ok) {
                    feedback.style.color = '#16A34A';
                    feedback.textContent = '✅ Fact published to landing page!';
                    factForm.reset();
                    loadFacts();
                    setTimeout(() => { feedback.textContent = ''; }, 3000);
                } else {
                    const d = await res.json();
                    feedback.style.color = '#DC2626';
                    feedback.textContent = d.error || 'Failed to post fact.';
                }
            } catch (err) {
                feedback.style.color = '#DC2626';
                feedback.textContent = 'Network error: ' + err.message;
            }
        });
    }

    loadFacts();

    /* ===============================================================
       JEE MAIN 3-HOUR MOCK TESTS MANAGEMENT (PCM + 72h Lock + Marks)
    =============================================================== */
    const createTestForm = document.getElementById('createTestForm');
    const adminTestList = document.getElementById('adminTestList');
    const testBuilderPanel = document.getElementById('testBuilderPanel');
    const testResultsPanel = document.getElementById('testResultsPanel');
    const testEndInput = document.getElementById('testEndInput');
    const testReleasePreview = document.getElementById('testReleasePreview');
    const tqNumber = document.getElementById('tqNumber');
    const tqDynamicAnswer = document.getElementById('tqDynamicAnswer');
    const tqTypeNotice = document.getElementById('tqTypeNotice');

    let adminTests = [];
    let currentBuilderTest = null;
    let currentBuilderSection = 'physics';
    let currentResultsData = null;

    const SEC_LABEL = { physics: 'Physics', chemistry: 'Chemistry', maths: 'Mathematics' };

    function fmtDT(iso) {
        if (!iso) return '—';
        return new Date(iso).toLocaleString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    }

    function toLocalInputValue(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    // Populate Q1-Q25 dropdown
    if (tqNumber) {
        for (let i = 1; i <= 25; i++) {
            const opt = document.createElement('option');
            opt.value = String(i);
            opt.textContent = i <= 20 ? `Q${i} — Section A (Single Choice MCQ)` : `Q${i} — Section B (Numerical Value)`;
            tqNumber.appendChild(opt);
        }
        tqNumber.addEventListener('change', () => renderTqAnswerFields(Number(tqNumber.value)));
        renderTqAnswerFields(1);
    }

    function renderTqAnswerFields(qNum, existing = null) {
        if (!tqDynamicAnswer || !tqTypeNotice) return;
        if (qNum <= 20) {
            tqTypeNotice.textContent = `Section A • Single Choice MCQ (+${currentBuilderTest ? currentBuilderTest.marksPerQuestion : 4} / -${currentBuilderTest ? currentBuilderTest.negativeMcq : 1})`;
            tqTypeNotice.classList.remove('is-num');
            const cor = existing ? String(existing.correctAnswer || 'A').toUpperCase() : 'A';
            const getOpt = id => {
                if (!existing || !Array.isArray(existing.options)) return '';
                const m = existing.options.find(o => String(o.id).toUpperCase() === id);
                return m ? m.text : '';
            };
            tqDynamicAnswer.innerHTML = `
                <div style="background:white; padding:12px; border-radius:10px; border:1px solid var(--border); display:flex; flex-direction:column; gap:8px;">
                    <span style="font-size:12px; font-weight:700; color:#475569;">Options (Select the 1 correct option)</span>
                    ${['A', 'B', 'C', 'D'].map(id => `
                        <div style="display:flex; align-items:center; gap:8px;">
                            <input type="radio" name="tqCorrectRadio" value="${id}" ${cor === id ? 'checked' : ''} style="width:17px; height:17px; accent-color:var(--blue);">
                            <strong style="width:20px;">${id}:</strong>
                            <input type="text" id="tqOpt${id}" class="tm-input" style="padding:8px 10px;" value="${escapeHtml(getOpt(id))}" placeholder="Option ${id} text or LaTeX" required>
                        </div>
                    `).join('')}
                </div>`;
        } else {
            tqTypeNotice.textContent = `Section B • Numerical Value (+${currentBuilderTest ? currentBuilderTest.marksPerQuestion : 4} / -${currentBuilderTest ? currentBuilderTest.negativeNumerical : 0})`;
            tqTypeNotice.classList.add('is-num');
            const corVal = existing ? String(existing.correctAnswer ?? '') : '';
            tqDynamicAnswer.innerHTML = `
                <div style="background:#ECFDF5; padding:12px; border-radius:10px; border:1px solid #A7F3D0;">
                    <label for="tqNumAnswer" class="tm-label" style="color:#065F46;">Correct Numerical Value (Integer or Decimal) *</label>
                    <input type="number" step="any" id="tqNumAnswer" class="tm-input" style="max-width:260px; font-family:monospace; font-weight:700;" value="${escapeHtml(corVal)}" placeholder="e.g. 5 or -2.5" required>
                </div>`;
        }
    }

    function updateReleasePreview() {
        if (!testEndInput || !testReleasePreview) return;
        if (!testEndInput.value) {
            testReleasePreview.innerHTML = '🔒 Student result unlock time (automatically 72 hours after window end): <strong>Pick an end time above</strong>';
            return;
        }
        const releaseDate = new Date(new Date(testEndInput.value).getTime() + 72 * 60 * 60 * 1000);
        testReleasePreview.innerHTML = `🔒 Student result unlock time (72h after window end): <strong>${escapeHtml(fmtDT(releaseDate.toISOString()))}</strong>`;
    }

    if (testEndInput) testEndInput.addEventListener('change', updateReleasePreview);

    function resetTestForm() {
        if (!createTestForm) return;
        createTestForm.reset();
        document.getElementById('editTestId').value = '';
        document.getElementById('testDurationInput').value = '180';
        document.getElementById('testMarksInput').value = '4';
        document.getElementById('testNegMcqInput').value = '1';
        document.getElementById('testNegNumInput').value = '0';
        document.getElementById('testFormHeading').textContent = '📝 Create 3-Hour JEE Main Mock Test';
        document.getElementById('btnSaveTest').textContent = '➕ Create Mock Test';
        document.getElementById('btnCancelTestEdit').style.display = 'none';
        updateReleasePreview();
    }

    const btnCancelTestEdit = document.getElementById('btnCancelTestEdit');
    if (btnCancelTestEdit) btnCancelTestEdit.addEventListener('click', resetTestForm);

    if (createTestForm) {
        createTestForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const feedback = document.getElementById('testFormFeedback');
            const saveBtn = document.getElementById('btnSaveTest');
            const editId = document.getElementById('editTestId').value;

            const startRaw = document.getElementById('testStartInput').value;
            const endRaw = document.getElementById('testEndInput').value;
            if (!startRaw || !endRaw) {
                feedback.style.color = '#DC2626';
                feedback.textContent = 'Please select both start and end times.';
                return;
            }

            const payload = {
                title: document.getElementById('testTitleInput').value.trim(),
                description: document.getElementById('testDescInput').value.trim(),
                status: document.getElementById('testStatusSelect').value,
                startTime: new Date(startRaw).toISOString(),
                endTime: new Date(endRaw).toISOString(),
                durationMinutes: Number(document.getElementById('testDurationInput').value) || 180,
                marksPerQuestion: Number(document.getElementById('testMarksInput').value) || 4,
                negativeMcq: Number(document.getElementById('testNegMcqInput').value),
                negativeNumerical: Number(document.getElementById('testNegNumInput').value)
            };

            saveBtn.disabled = true;
            feedback.style.color = '#2563EB';
            feedback.textContent = editId ? 'Updating test…' : 'Creating test…';

            try {
                const url = editId ? `/api/admin/tests/${encodeURIComponent(editId)}` : '/api/admin/tests';
                const method = editId ? 'PATCH' : 'POST';
                const res = await authFetch(url, { method, body: JSON.stringify(payload) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to save test');

                feedback.style.color = '#16A34A';
                feedback.textContent = editId ? '✓ Test updated successfully!' : '✓ Mock test created! Now click "Edit Questions" below to add 75 PCM questions.';
                resetTestForm();
                await loadAdminTests();
            } catch (err) {
                feedback.style.color = '#DC2626';
                feedback.textContent = err.message || 'Error saving test.';
            } finally {
                saveBtn.disabled = false;
            }
        });
    }

    async function loadAdminTests() {
        if (!adminTestList) return;
        adminTestList.innerHTML = '<div class="loading-state">Loading mock tests…</div>';
        try {
            const res = await authFetch('/api/admin/tests');
            if (!res.ok) throw new Error('Failed to load tests');
            const data = await res.json();
            adminTests = data.tests || [];

            if (adminTests.length === 0) {
                adminTestList.innerHTML = '<div class="empty-state">No mock tests scheduled yet. Create your first 3-hour JEE Main test above!</div>';
                return;
            }

            const now = Date.now();
            adminTestList.innerHTML = adminTests.map(t => {
                const startMs = new Date(t.startTime).getTime();
                const endMs = new Date(t.endTime).getTime();
                const isLive = t.status === 'published' && now >= startMs && now < endMs;
                const qc = t.questionCounts || { physics: 0, chemistry: 0, maths: 0, total: 0 };

                return `
                <div class="tm-test-card">
                    <div class="tm-test-card-head">
                        <div>
                            <h4>${escapeHtml(t.title)}</h4>
                            <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                <span class="tm-badge ${t.status === 'published' ? 'tm-badge-published' : 'tm-badge-draft'}">${t.status}</span>
                                ${isLive ? '<span class="tm-badge tm-badge-live">● Live Window</span>' : ''}
                                <span style="font-size:12px; color:#64748B;">${t.durationMinutes} min &bull; ${t.maxMarks} max marks</span>
                            </div>
                        </div>
                        <span style="font-size:12.5px; font-weight:700; color:#059669;">${t.submittedCount}/${t.attemptCount} Submitted</span>
                    </div>
                    <div class="tm-meta-row">
                        <span><strong>Opens:</strong> ${escapeHtml(fmtDT(t.startTime))}</span>
                        <span><strong>Closes:</strong> ${escapeHtml(fmtDT(t.endTime))}</span>
                        <span><strong>Result Unlocks (72h):</strong> ${escapeHtml(fmtDT(t.resultReleaseTime))}</span>
                    </div>
                    <div class="tm-meta-row">
                        <span><strong>Physics:</strong> ${qc.physics}/25</span>
                        <span><strong>Chemistry:</strong> ${qc.chemistry}/25</span>
                        <span><strong>Maths:</strong> ${qc.maths}/25</span>
                        <span><strong>Total:</strong> ${qc.total}/75 Qs</span>
                    </div>
                    <div class="tm-card-actions">
                        <button type="button" class="tm-btn tm-btn-blue tm-act-build" data-id="${escapeHtml(t.id)}">📝 Edit Questions (${qc.total}/75)</button>
                        <button type="button" class="tm-btn tm-btn-green tm-act-results" data-id="${escapeHtml(t.id)}">📊 View Marks (${t.attemptCount})</button>
                        <button type="button" class="tm-btn tm-btn-outline tm-act-edit" data-id="${escapeHtml(t.id)}">⏰ Edit Time / Info</button>
                        <button type="button" class="tm-btn tm-btn-purple tm-act-toggle" data-id="${escapeHtml(t.id)}" data-next="${t.status === 'published' ? 'draft' : 'published'}">
                            ${t.status === 'published' ? 'Unpublish (Draft)' : 'Publish Test'}
                        </button>
                        <button type="button" class="tm-btn tm-btn-danger tm-act-del" data-id="${escapeHtml(t.id)}" data-title="${escapeHtml(t.title)}">🗑️ Delete</button>
                    </div>
                </div>`;
            }).join('');

            adminTestList.querySelectorAll('.tm-act-build').forEach(btn => {
                btn.addEventListener('click', () => openTestBuilder(btn.dataset.id));
            });
            adminTestList.querySelectorAll('.tm-act-results').forEach(btn => {
                btn.addEventListener('click', () => openTestResults(btn.dataset.id));
            });
            adminTestList.querySelectorAll('.tm-act-edit').forEach(btn => {
                btn.addEventListener('click', () => {
                    const t = adminTests.find(x => x.id === btn.dataset.id);
                    if (!t) return;
                    document.getElementById('editTestId').value = t.id;
                    document.getElementById('testTitleInput').value = t.title;
                    document.getElementById('testDescInput').value = t.description || '';
                    document.getElementById('testStatusSelect').value = t.status;
                    document.getElementById('testStartInput').value = toLocalInputValue(t.startTime);
                    document.getElementById('testEndInput').value = toLocalInputValue(t.endTime);
                    document.getElementById('testDurationInput').value = t.durationMinutes || 180;
                    document.getElementById('testMarksInput').value = t.marksPerQuestion ?? 4;
                    document.getElementById('testNegMcqInput').value = t.negativeMcq ?? 1;
                    document.getElementById('testNegNumInput').value = t.negativeNumerical ?? 0;
                    document.getElementById('testFormHeading').textContent = `✏️ Edit Test: ${t.title}`;
                    document.getElementById('btnSaveTest').textContent = '💾 Save Test Changes';
                    document.getElementById('btnCancelTestEdit').style.display = 'inline-block';
                    updateReleasePreview();
                    document.getElementById('testFormCard').scrollIntoView({ behavior: 'smooth' });
                });
            });
            adminTestList.querySelectorAll('.tm-act-toggle').forEach(btn => {
                btn.addEventListener('click', async () => {
                    await authFetch(`/api/admin/tests/${encodeURIComponent(btn.dataset.id)}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: btn.dataset.next })
                    });
                    await loadAdminTests();
                });
            });
            adminTestList.querySelectorAll('.tm-act-del').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!confirm(`Delete "${btn.dataset.title}" and ALL student attempts/marks for it?`)) return;
                    const delRes = await authFetch(`/api/admin/tests/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                    if (delRes.ok) {
                        if (currentBuilderTest && currentBuilderTest.id === btn.dataset.id) testBuilderPanel.style.display = 'none';
                        testResultsPanel.style.display = 'none';
                        await loadAdminTests();
                    }
                });
            });
        } catch (err) {
            console.error('Error loading admin tests:', err);
            adminTestList.innerHTML = '<div class="empty-state" style="color:#DC2626;">Failed to load mock tests.</div>';
        }
    }

    const btnRefreshTests = document.getElementById('btnRefreshTests');
    if (btnRefreshTests) btnRefreshTests.addEventListener('click', loadAdminTests);

    // ---- Question Builder ----
    async function openTestBuilder(testId) {
        try {
            const res = await authFetch(`/api/admin/tests/${encodeURIComponent(testId)}`);
            if (!res.ok) throw new Error('Failed to load test');
            const data = await res.json();
            currentBuilderTest = data.test;
            document.getElementById('builderTestTitle').textContent = currentBuilderTest.title;
            testBuilderPanel.style.display = 'block';
            testResultsPanel.style.display = 'none';
            renderBuilderSection();
            testBuilderPanel.scrollIntoView({ behavior: 'smooth' });
        } catch (err) {
            alert(err.message || 'Unable to open question builder.');
        }
    }

    const btnCloseBuilder = document.getElementById('btnCloseBuilder');
    if (btnCloseBuilder) btnCloseBuilder.addEventListener('click', () => { testBuilderPanel.style.display = 'none'; });

    document.querySelectorAll('#builderSectionTabs .tm-sec-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            currentBuilderSection = tab.dataset.sec;
            document.querySelectorAll('#builderSectionTabs .tm-sec-tab').forEach(b => b.classList.remove('active'));
            tab.classList.add('active');
            renderBuilderSection();
        });
    });

    function renderBuilderSection() {
        if (!currentBuilderTest) return;
        const secs = currentBuilderTest.sections || { physics: [], chemistry: [], maths: [] };
        ['physics', 'chemistry', 'maths'].forEach(s => {
            const c = document.getElementById(`bCount-${s}`);
            if (c) c.textContent = (secs[s] || []).length;
        });

        const list = (secs[currentBuilderSection] || []).slice().sort((a, b) => a.number - b.number);
        document.getElementById('builderListHeading').textContent = `${SEC_LABEL[currentBuilderSection]} Questions (${list.length}/25)`;
        const imgTestSecLabel = document.getElementById('imgTestSecLabel');
        if (imgTestSecLabel) imgTestSecLabel.textContent = SEC_LABEL[currentBuilderSection];

        // Suggest next empty question number
        const usedNums = new Set(list.map(q => q.number));
        let nextFree = 1;
        while (nextFree <= 25 && usedNums.has(nextFree)) nextFree++;
        if (nextFree <= 25) {
            tqNumber.value = String(nextFree);
            renderTqAnswerFields(nextFree);
            const imgStart = document.getElementById('imgTestStartNum');
            if (imgStart) imgStart.value = String(nextFree);
        }

        const listEl = document.getElementById('builderQuestionsList');
        if (list.length === 0) {
            listEl.innerHTML = `<div class="empty-state">No questions in ${SEC_LABEL[currentBuilderSection]} yet. Add Q1–Q25 above or use Bulk JSON Import!</div>`;
            return;
        }

        listEl.innerHTML = list.map(q => {
            const img = safeUrl(q.imageUrl);
            return `
            <div class="ann-card" style="margin-bottom:12px;">
                <div class="ann-header">
                    <div>
                        <span style="font-size:11.5px; font-weight:800; padding:3px 9px; border-radius:6px; background:#EFF6FF; color:#1D4ED8;">Q${q.number}</span>
                        <span style="font-size:11px; font-weight:700; padding:3px 8px; border-radius:6px; background:${q.type === 'single' ? '#F1F5F9' : '#ECFDF5'}; color:${q.type === 'single' ? '#334155' : '#065F46'}; margin-left:6px;">${q.type === 'single' ? 'MCQ' : 'Numerical'}</span>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <button type="button" class="tm-btn tm-btn-outline tq-edit-btn" data-num="${q.number}">✏️ Edit</button>
                        <button type="button" class="tm-btn tm-btn-danger tq-del-btn" data-id="${escapeHtml(q.id)}">✕</button>
                    </div>
                </div>
                <p style="font-size:14px; font-weight:600; margin:10px 0; white-space:pre-wrap; line-height:1.55;">${escapeHtml(q.questionText)}</p>
                ${img ? `<img src="${escapeHtml(img)}" alt="diagram" style="max-width:220px;max-height:140px;border-radius:8px;border:1px solid #E2E8F0;margin-bottom:8px;">` : ''}
                ${q.type === 'single' ? `
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px,1fr)); gap:6px; margin-bottom:8px;">
                        ${(q.options || []).map(o => {
                            const isCor = String(o.id).toUpperCase() === String(q.correctAnswer).toUpperCase();
                            return `<div style="padding:6px 10px; border-radius:6px; font-size:12.5px; border:1px solid ${isCor ? '#10B981' : '#E2E8F0'}; background:${isCor ? '#ECFDF5' : '#F8FAFC'}; font-weight:${isCor ? '700' : '500'};"><strong>${escapeHtml(o.id)}:</strong> ${escapeHtml(o.text)} ${isCor ? '✓' : ''}</div>`;
                        }).join('')}
                    </div>` : `<div style="font-size:13px; font-weight:700; color:#065F46; margin-bottom:6px;">Correct Numerical Answer: ${escapeHtml(q.correctAnswer)}</div>`}
                ${q.explanation ? `<div style="font-size:12px; color:#475569; background:#F8FAFC; padding:8px 10px; border-radius:6px; white-space:pre-wrap;"><strong>Solution:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
            </div>`;
        }).join('');

        listEl.querySelectorAll('.tq-edit-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const q = list.find(item => item.number === Number(btn.dataset.num));
                if (!q) return;
                tqNumber.value = String(q.number);
                document.getElementById('tqText').value = q.questionText || '';
                document.getElementById('tqImage').value = q.imageUrl || '';
                document.getElementById('tqExplanation').value = q.explanation || '';
                renderTqAnswerFields(q.number, q);
                document.getElementById('testQuestionForm').scrollIntoView({ behavior: 'smooth' });
            });
        });

        listEl.querySelectorAll('.tq-del-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!confirm('Delete this question from the test?')) return;
                const delRes = await authFetch(
                    `/api/admin/tests/${encodeURIComponent(currentBuilderTest.id)}/sections/${currentBuilderSection}/questions/${encodeURIComponent(btn.dataset.id)}`,
                    { method: 'DELETE' }
                );
                if (delRes.ok) {
                    await openTestBuilder(currentBuilderTest.id);
                    await loadAdminTests();
                }
            });
        });

        if (window.MathJax && window.MathJax.typesetPromise) {
            window.MathJax.typesetPromise([listEl]).catch(() => {});
        }
    }

    const btnResetTestQForm = document.getElementById('btnResetTestQForm');
    if (btnResetTestQForm) {
        btnResetTestQForm.addEventListener('click', () => {
            document.getElementById('tqText').value = '';
            document.getElementById('tqImage').value = '';
            document.getElementById('tqExplanation').value = '';
            renderTqAnswerFields(Number(tqNumber.value));
        });
    }

    const testQuestionForm = document.getElementById('testQuestionForm');
    if (testQuestionForm) {
        testQuestionForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!currentBuilderTest) return;
            const feedback = document.getElementById('tqFeedback');
            const num = Number(tqNumber.value);
            const questionText = document.getElementById('tqText').value.trim();
            const imageUrl = document.getElementById('tqImage').value.trim();
            const explanation = document.getElementById('tqExplanation').value.trim();

            let options = [];
            let correctAnswer = '';
            if (num <= 20) {
                options = ['A', 'B', 'C', 'D'].map(id => ({ id, text: document.getElementById(`tqOpt${id}`).value.trim() }));
                const checked = document.querySelector('input[name="tqCorrectRadio"]:checked');
                correctAnswer = checked ? checked.value : 'A';
            } else {
                correctAnswer = document.getElementById('tqNumAnswer').value.trim();
            }

            feedback.style.color = '#2563EB';
            feedback.textContent = 'Saving question…';

            try {
                const res = await authFetch(
                    `/api/admin/tests/${encodeURIComponent(currentBuilderTest.id)}/sections/${currentBuilderSection}/questions`,
                    {
                        method: 'POST',
                        body: JSON.stringify({ number: num, questionText, imageUrl: imageUrl || null, options, correctAnswer, explanation })
                    }
                );
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to save question');

                feedback.style.color = '#16A34A';
                feedback.textContent = `✓ Saved ${SEC_LABEL[currentBuilderSection]} Q${num}!`;
                document.getElementById('tqText').value = '';
                document.getElementById('tqImage').value = '';
                document.getElementById('tqExplanation').value = '';

                // Reload builder test data
                const freshRes = await authFetch(`/api/admin/tests/${encodeURIComponent(currentBuilderTest.id)}`);
                if (freshRes.ok) {
                    const freshData = await freshRes.json();
                    currentBuilderTest = freshData.test;
                    renderBuilderSection();
                }
                await loadAdminTests();
            } catch (err) {
                feedback.style.color = '#DC2626';
                feedback.textContent = err.message || 'Error saving question.';
            }
        });
    }

    // Bulk JSON Import
    const btnCopyJsonTemplate = document.getElementById('btnCopyJsonTemplate');
    if (btnCopyJsonTemplate) {
        btnCopyJsonTemplate.addEventListener('click', () => {
            const sample = [
                {
                    number: 1,
                    questionText: "If $v = u + at$ with $u = 0, a = 2\\text{ m/s}^2, t = 5\\text{ s}$, find $v$.",
                    options: [
                        { id: "A", text: "5 m/s" },
                        { id: "B", text: "10 m/s" },
                        { id: "C", text: "15 m/s" },
                        { id: "D", text: "20 m/s" }
                    ],
                    correctAnswer: "B",
                    explanation: "$v = 0 + 2 \\times 5 = 10\\text{ m/s}$."
                },
                {
                    number: 21,
                    questionText: "Numerical: Find the value of $\\int_0^3 2x\\,dx$.",
                    correctAnswer: "9",
                    explanation: "$[x^2]_0^3 = 9 - 0 = 9$."
                }
            ];
            document.getElementById('bulkImportJson').value = JSON.stringify(sample, null, 2);
        });
    }

    const btnRunBulkImport = document.getElementById('btnRunBulkImport');
    if (btnRunBulkImport) {
        btnRunBulkImport.addEventListener('click', async () => {
            if (!currentBuilderTest) return;
            const fb = document.getElementById('bulkImportFeedback');
            const raw = document.getElementById('bulkImportJson').value.trim();
            if (!raw) {
                fb.style.color = '#DC2626';
                fb.textContent = 'Paste valid JSON first.';
                return;
            }
            let parsed;
            try {
                parsed = JSON.parse(raw);
            } catch (e) {
                fb.style.color = '#DC2626';
                fb.textContent = 'Invalid JSON syntax: ' + e.message;
                return;
            }

            const bodyPayload = Array.isArray(parsed)
                ? { section: currentBuilderSection, questions: parsed }
                : { sections: parsed };

            fb.style.color = '#2563EB';
            fb.textContent = 'Importing questions…';

            try {
                const res = await authFetch(`/api/admin/tests/${encodeURIComponent(currentBuilderTest.id)}/bulk-import`, {
                    method: 'POST',
                    body: JSON.stringify(bodyPayload)
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Import failed');

                fb.style.color = '#16A34A';
                fb.textContent = `✓ ${data.message}`;
                currentBuilderTest = data.test;
                renderBuilderSection();
                await loadAdminTests();
            } catch (err) {
                fb.style.color = '#DC2626';
                fb.textContent = err.message || 'Import error.';
            }
        });
    }

    // ---- Immediate Teacher Results & Marks Viewer ----
    async function openTestResults(testId) {
        testBuilderPanel.style.display = 'none';
        testResultsPanel.style.display = 'block';
        document.getElementById('resultsTableBody').innerHTML = '<tr><td colspan="11" style="text-align:center;padding:24px;color:#64748B;">Loading student marks…</td></tr>';
        testResultsPanel.scrollIntoView({ behavior: 'smooth' });

        try {
            const res = await authFetch(`/api/admin/tests/${encodeURIComponent(testId)}/results`);
            if (!res.ok) throw new Error('Failed to load results');
            const data = await res.json();
            currentResultsData = data;

            document.getElementById('resultsTestTitle').textContent = `${data.test.title} — Student Marks`;
            const attempts = data.attempts || [];
            const submitted = attempts.filter(a => a.status !== 'in_progress');
            const scores = submitted.map(a => a.summary.totalMarks);
            const avgScore = scores.length ? (scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(1) : '—';
            const maxScore = scores.length ? Math.max(...scores) : '—';

            document.getElementById('resultsSummaryStats').innerHTML = `
                <div class="tm-stat-box"><strong>${attempts.length}</strong><span>Total Attempted</span></div>
                <div class="tm-stat-box"><strong>${submitted.length}</strong><span>Submitted</span></div>
                <div class="tm-stat-box"><strong>${attempts.length - submitted.length}</strong><span>In Progress</span></div>
                <div class="tm-stat-box"><strong>${avgScore}</strong><span>Average Marks</span></div>
                <div class="tm-stat-box"><strong>${maxScore}</strong><span>Highest Marks</span></div>
                <div class="tm-stat-box"><strong style="font-size:13px;">${escapeHtml(fmtDT(data.test.resultReleaseTime))}</strong><span>Student Unlock (72h)</span></div>
            `;

            const tbody = document.getElementById('resultsTableBody');
            if (attempts.length === 0) {
                tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;padding:26px;color:#64748B;">No student has attempted this test yet.</td></tr>';
                return;
            }

            tbody.innerHTML = attempts.map(a => {
                const s = a.summary;
                const phy = s.sections.physics || { marks: 0 };
                const chem = s.sections.chemistry || { marks: 0 };
                const math = s.sections.maths || { marks: 0 };
                const stBadge = a.status === 'in_progress'
                    ? '<span class="tm-badge" style="background:#FFEDD5;color:#C2410C;">In Progress</span>'
                    : a.status === 'auto_submitted'
                        ? '<span class="tm-badge" style="background:#FEF3C7;color:#92400E;">Auto-Sub</span>'
                        : '<span class="tm-badge tm-badge-published">Submitted</span>';

                return `
                <tr>
                    <td><strong>${a.rank ? '#' + a.rank : '—'}</strong></td>
                    <td>
                        <div style="font-weight:700; color:#0F172A;">${escapeHtml(a.userName)}</div>
                        <small style="color:#64748B;">${escapeHtml(a.userEmail)}</small>
                    </td>
                    <td>${stBadge}</td>
                    <td><strong>${phy.marks}</strong>/${phy.maxMarks || 0}</td>
                    <td><strong>${chem.marks}</strong>/${chem.maxMarks || 0}</td>
                    <td><strong>${math.marks}</strong>/${math.maxMarks || 0}</td>
                    <td><strong style="color:#2563EB; font-size:14px;">${s.totalMarks}</strong>/${s.maxMarks}</td>
                    <td>${s.percentage}%</td>
                    <td><span style="color:#16A34A;font-weight:700;">${s.correct}</span> / <span style="color:#DC2626;font-weight:700;">${s.wrong}</span> / <span style="color:#64748B;">${s.unattempted}</span></td>
                    <td>${a.timeTakenMinutes} min</td>
                    <td><button type="button" class="tm-btn tm-btn-outline btn-view-sheet" data-test="${escapeHtml(data.test.id)}" data-attempt="${escapeHtml(a.attemptId)}">View Sheet</button></td>
                </tr>`;
            }).join('');

            tbody.querySelectorAll('.btn-view-sheet').forEach(btn => {
                btn.addEventListener('click', () => openStudentSheetModal(btn.dataset.test, btn.dataset.attempt));
            });
        } catch (err) {
            console.error('Error loading results:', err);
            document.getElementById('resultsTableBody').innerHTML = '<tr><td colspan="11" style="text-align:center;padding:24px;color:#DC2626;">Failed to load test results.</td></tr>';
        }
    }

    const btnCloseResults = document.getElementById('btnCloseResults');
    if (btnCloseResults) btnCloseResults.addEventListener('click', () => { testResultsPanel.style.display = 'none'; });

    // CSV Export
    const btnExportResultsCsv = document.getElementById('btnExportResultsCsv');
    if (btnExportResultsCsv) {
        btnExportResultsCsv.addEventListener('click', () => {
            if (!currentResultsData || !currentResultsData.attempts) return;
            const csvCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const header = ['Rank', 'Name', 'Email', 'Status', 'Physics', 'Chemistry', 'Maths', 'Total Marks', 'Max Marks', 'Percentage', 'Correct', 'Wrong', 'Unattempted', 'Time (min)', 'Submitted At'];
            const rows = currentResultsData.attempts.map(a => [
                a.rank || '',
                a.userName,
                a.userEmail,
                a.status,
                (a.summary.sections.physics || {}).marks ?? 0,
                (a.summary.sections.chemistry || {}).marks ?? 0,
                (a.summary.sections.maths || {}).marks ?? 0,
                a.summary.totalMarks,
                a.summary.maxMarks,
                a.summary.percentage,
                a.summary.correct,
                a.summary.wrong,
                a.summary.unattempted,
                a.timeTakenMinutes,
                a.submittedAt || ''
            ]);
            const csv = [header, ...rows].map(r => r.map(csvCell).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${(currentResultsData.test.title || 'jee-test').replace(/[^a-z0-9]+/gi, '_')}_results.csv`;
            a.click();
            URL.revokeObjectURL(url);
        });
    }

    // Student Response Sheet Modal (Teacher Inspector)
    const sheetModal = document.getElementById('adminSheetModal');
    const btnCloseSheetModal = document.getElementById('btnCloseSheetModal');
    if (btnCloseSheetModal) btnCloseSheetModal.addEventListener('click', () => { sheetModal.style.display = 'none'; });

    async function openStudentSheetModal(testId, attemptId) {
        sheetModal.style.display = 'flex';
        document.getElementById('sheetModalBody').innerHTML = '<div class="loading-state">Loading response sheet…</div>';
        try {
            const res = await authFetch(`/api/admin/tests/${encodeURIComponent(testId)}/results/${encodeURIComponent(attemptId)}`);
            if (!res.ok) throw new Error('Failed to load sheet');
            const data = await res.json();
            document.getElementById('sheetModalTitle').textContent = `${data.attempt.userName} — ${data.summary.totalMarks}/${data.summary.maxMarks} (${data.summary.percentage}%)`;
            document.getElementById('sheetModalMeta').textContent = `${data.attempt.userEmail} • Status: ${data.attempt.status} • Submitted: ${fmtDT(data.attempt.submittedAt)}`;

            const bd = data.questionBreakdown || {};
            const html = ['physics', 'chemistry', 'maths'].map(sec => {
                const qs = (data.test.sections[sec] || []).slice().sort((a, b) => a.number - b.number);
                if (qs.length === 0) return '';
                const secS = data.summary.sections[sec] || { marks: 0, maxMarks: 0 };
                return `
                    <h4 style="margin:16px 0 8px; color:#1E40AF;">${SEC_LABEL[sec]} — ${secS.marks}/${secS.maxMarks} Marks</h4>
                    ${qs.map(q => {
                        const info = bd[q.id] || { status: 'unattempted', studentAnswer: null, correctAnswer: q.correctAnswer, marksAwarded: 0 };
                        const color = info.status === 'correct' ? '#16A34A' : info.status === 'wrong' ? '#DC2626' : '#64748B';
                        return `
                        <div style="border:1px solid #E2E8F0; border-left:4px solid ${color}; border-radius:8px; padding:10px 12px; margin-bottom:8px; font-size:13px;">
                            <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                                <strong>Q${q.number} (${q.type === 'single' ? 'MCQ' : 'Numerical'})</strong>
                                <span style="color:${color}; font-weight:800;">${info.status.toUpperCase()} (${info.marksAwarded >= 0 ? '+' : ''}${info.marksAwarded})</span>
                            </div>
                            <div style="color:#1E293B; margin-bottom:4px; white-space:pre-wrap;">${escapeHtml(q.questionText)}</div>
                            <div style="font-size:12px; color:#475569;">Student: <strong>${escapeHtml(info.studentAnswer ?? '—')}</strong> &nbsp;|&nbsp; Correct: <strong style="color:#16A34A;">${escapeHtml(info.correctAnswer)}</strong></div>
                        </div>`;
                    }).join('')}
                `;
            }).join('');

            const bodyEl = document.getElementById('sheetModalBody');
            bodyEl.innerHTML = html || '<div class="empty-state">No questions in this test.</div>';
            if (window.MathJax && window.MathJax.typesetPromise) {
                window.MathJax.typesetPromise([bodyEl]).catch(() => {});
            }
        } catch (err) {
            document.getElementById('sheetModalBody').innerHTML = '<div class="empty-state" style="color:#DC2626;">Failed to load student sheet.</div>';
        }
    }

    loadAdminTests();

    /* ===============================================================
       IMAGE-TO-QUESTIONS AI SCANNER (SHARED FOR PRACTICE & TESTS)
    =============================================================== */
    function readAndCompressImage(file) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.startsWith('image/')) {
                reject(new Error('Please select a valid image file (JPEG, PNG, WebP, GIF).'));
                return;
            }
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('Could not read image file.'));
            reader.onload = () => {
                const dataUrl = reader.result;
                // Keep small images (< 1.5MB) untouched; resize/compress larger ones to fit serverless payload limits
                if (file.size <= 1.5 * 1024 * 1024) {
                    resolve({ dataUrl, mimeType: file.type });
                    return;
                }
                const img = new Image();
                img.onerror = () => resolve({ dataUrl, mimeType: file.type });
                img.onload = () => {
                    const maxW = 1800;
                    const scale = img.width > maxW ? maxW / img.width : 1;
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), mimeType: 'image/jpeg' });
                };
                img.src = dataUrl;
            };
            reader.readAsDataURL(file);
        });
    }

    function setupImageQuestionImporter(cfg) {
        const fileInput = document.getElementById(cfg.inputId);
        const dropZone = document.getElementById(cfg.dropZoneId);
        const previewImg = document.getElementById(cfg.previewId);
        const extractBtn = document.getElementById(cfg.extractBtnId);
        const clearBtn = document.getElementById(cfg.clearBtnId);
        const statusEl = document.getElementById(cfg.statusId);
        const reviewWrap = document.getElementById(cfg.reviewWrapId);
        const reviewList = document.getElementById(cfg.reviewListId);
        const commitBtn = document.getElementById(cfg.commitBtnId);

        if (!fileInput || !dropZone || !extractBtn) return;

        let selectedImage = null; // { dataUrl, mimeType }
        let extractedQuestions = [];

        async function handleFile(file) {
            try {
                statusEl.style.color = '#2563EB';
                statusEl.textContent = 'Preparing image…';
                selectedImage = await readAndCompressImage(file);
                previewImg.src = selectedImage.dataUrl;
                previewImg.style.display = 'block';
                extractBtn.disabled = false;
                clearBtn.style.display = 'inline-block';
                statusEl.style.color = '#16A34A';
                statusEl.textContent = `Ready (${file.name || 'pasted image'}). Click "Analyze Image" to extract questions.`;
            } catch (err) {
                statusEl.style.color = '#DC2626';
                statusEl.textContent = err.message;
            }
        }

        function resetAll() {
            selectedImage = null;
            extractedQuestions = [];
            fileInput.value = '';
            previewImg.style.display = 'none';
            previewImg.src = '';
            extractBtn.disabled = true;
            clearBtn.style.display = 'none';
            reviewWrap.style.display = 'none';
            reviewList.innerHTML = '';
            statusEl.textContent = '';
        }

        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
        });

        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
        });
        dropZone.addEventListener('paste', (e) => {
            const items = e.clipboardData && e.clipboardData.items;
            if (!items) return;
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    const f = item.getAsFile();
                    if (f) handleFile(f);
                    break;
                }
            }
        });

        clearBtn.addEventListener('click', resetAll);

        function renderExtractedReview() {
            if (extractedQuestions.length === 0) {
                reviewWrap.style.display = 'none';
                return;
            }
            reviewWrap.style.display = 'block';
            reviewList.innerHTML = extractedQuestions.map((q, idx) => {
                const confBadge = q.answerConfidence === 'from_image'
                    ? '<span class="ocr-conf-badge ocr-conf-img">Answer found in image</span>'
                    : '<span class="ocr-conf-badge ocr-conf-ai">AI-suggested answer (please verify)</span>';
                const ansVal = Array.isArray(q.correctAnswer) ? q.correctAnswer.join(',') : String(q.correctAnswer ?? '');
                const optsHtml = q.type === 'numerical' ? '' : `
                    <div class="tm-grid-2" style="margin:8px 0;">
                        ${['A', 'B', 'C', 'D'].map((optId, oIdx) => {
                            const txt = (q.options && q.options[oIdx]) ? q.options[oIdx].text : '';
                            return `<div>
                                <label class="tm-label">Option ${optId}</label>
                                <input type="text" class="tm-input ocr-opt-in" data-idx="${idx}" data-oidx="${oIdx}" value="${escapeHtml(txt)}">
                            </div>`;
                        }).join('')}
                    </div>`;

                return `
                <div class="ocr-item-card">
                    <div class="ocr-item-head">
                        <label style="display:flex; align-items:center; gap:8px; font-weight:800; font-size:13.5px; cursor:pointer;">
                            <input type="checkbox" class="ocr-include-chk" data-idx="${idx}" ${q._include !== false ? 'checked' : ''} style="width:17px;height:17px;accent-color:var(--blue);">
                            <span>Question #${idx + 1} (${q.type.toUpperCase()})</span>
                        </label>
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${confBadge}
                            ${cfg.targetMode === 'test' ? `
                                <label style="font-size:12px;font-weight:700;">Slot Q#:
                                    <input type="number" min="1" max="25" class="ocr-num-in" data-idx="${idx}" value="${q.number}" style="width:58px;padding:4px 6px;border:1px solid #CBD5E1;border-radius:6px;font-weight:700;">
                                </label>` : ''}
                        </div>
                    </div>
                    <label class="tm-label">Question Text</label>
                    <textarea rows="2" class="tm-input ocr-qtext-in" data-idx="${idx}">${escapeHtml(q.questionText)}</textarea>
                    ${optsHtml}
                    <div class="tm-grid-2" style="margin-top:8px;">
                        <div>
                            <label class="tm-label">Correct Answer ${q.type === 'multiple' ? '(e.g. A,C)' : q.type === 'single' ? '(A/B/C/D)' : '(Number)'}</label>
                            <input type="text" class="tm-input ocr-ans-in" data-idx="${idx}" value="${escapeHtml(ansVal)}">
                        </div>
                        <div>
                            <label class="tm-label">Explanation</label>
                            <input type="text" class="tm-input ocr-expl-in" data-idx="${idx}" value="${escapeHtml(q.explanation || '')}">
                        </div>
                    </div>
                </div>`;
            }).join('');

            // Bind inline edits directly back to extractedQuestions
            reviewList.querySelectorAll('.ocr-include-chk').forEach(el => {
                el.addEventListener('change', () => { extractedQuestions[el.dataset.idx]._include = el.checked; });
            });
            reviewList.querySelectorAll('.ocr-num-in').forEach(el => {
                el.addEventListener('input', () => { extractedQuestions[el.dataset.idx].number = Number(el.value) || 1; });
            });
            reviewList.querySelectorAll('.ocr-qtext-in').forEach(el => {
                el.addEventListener('input', () => { extractedQuestions[el.dataset.idx].questionText = el.value; });
            });
            reviewList.querySelectorAll('.ocr-opt-in').forEach(el => {
                el.addEventListener('input', () => {
                    const q = extractedQuestions[el.dataset.idx];
                    if (q.options && q.options[el.dataset.oidx]) q.options[el.dataset.oidx].text = el.value;
                });
            });
            reviewList.querySelectorAll('.ocr-ans-in').forEach(el => {
                el.addEventListener('input', () => {
                    const q = extractedQuestions[el.dataset.idx];
                    q.correctAnswer = q.type === 'multiple'
                        ? el.value.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
                        : el.value.trim();
                });
            });
            reviewList.querySelectorAll('.ocr-expl-in').forEach(el => {
                el.addEventListener('input', () => { extractedQuestions[el.dataset.idx].explanation = el.value; });
            });
        }

        extractBtn.addEventListener('click', async () => {
            if (!selectedImage) return;
            const meta = cfg.getMeta ? cfg.getMeta() : {};
            if (meta.error) {
                statusEl.style.color = '#DC2626';
                statusEl.textContent = meta.error;
                return;
            }

            extractBtn.disabled = true;
            extractBtn.textContent = 'Analyzing image…';
            statusEl.style.color = '#2563EB';
            statusEl.textContent = 'Reading questions & mathematical expressions from image…';

            try {
                const res = await authFetch('/api/admin/extract-questions-from-image', {
                    method: 'POST',
                    body: JSON.stringify({
                        imageBase64: selectedImage.dataUrl,
                        mimeType: selectedImage.mimeType,
                        targetMode: cfg.targetMode,
                        sectionHint: meta.sectionHint || '',
                        startingNumber: meta.startingNumber || 1
                    })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Extraction failed');

                extractedQuestions = (data.questions || []).map(q => ({ ...q, _include: true }));
                statusEl.style.color = '#16A34A';
                statusEl.textContent = `✓ ${data.message} Review below and click Upload.`;
                renderExtractedReview();
            } catch (err) {
                statusEl.style.color = '#DC2626';
                statusEl.textContent = err.message || 'Failed to analyze image.';
            } finally {
                extractBtn.disabled = false;
                extractBtn.textContent = cfg.extractLabel;
            }
        });

        commitBtn.addEventListener('click', async () => {
            const selected = extractedQuestions.filter(q => q._include !== false);
            if (selected.length === 0) {
                alert('Please keep at least 1 question checked to upload.');
                return;
            }
            commitBtn.disabled = true;
            commitBtn.textContent = 'Uploading…';
            try {
                await cfg.onCommit(selected, statusEl);
                resetAll();
            } catch (err) {
                statusEl.style.color = '#DC2626';
                statusEl.textContent = err.message || 'Upload failed.';
            } finally {
                commitBtn.disabled = false;
                commitBtn.textContent = cfg.commitLabel;
            }
        });
    }

    // 1) Practice Section Image Importer
    setupImageQuestionImporter({
        inputId: 'imgPracticeInput',
        dropZoneId: 'imgPracticeDropZone',
        previewId: 'imgPracticePreview',
        extractBtnId: 'btnExtractPracticeImg',
        clearBtnId: 'btnClearPracticeImg',
        statusId: 'imgPracticeStatus',
        reviewWrapId: 'imgPracticeReviewWrap',
        reviewListId: 'imgPracticeReviewList',
        commitBtnId: 'btnCommitPracticeImg',
        extractLabel: '🤖 Analyze Image & Extract Questions',
        commitLabel: '⬆️ Upload Selected to Chapter',
        targetMode: 'practice',
        getMeta: () => {
            const ch = document.getElementById('imgPracticeChapter').value;
            if (!ch) return { error: 'Please select a target JEE Chapter first.' };
            return { sectionHint: ch };
        },
        onCommit: async (selected, statusEl) => {
            const chapterId = document.getElementById('imgPracticeChapter').value;
            if (!chapterId) throw new Error('Please select a target JEE Chapter.');
            for (const q of selected) {
                const res = await authFetch('/api/admin/questions', {
                    method: 'POST',
                    body: JSON.stringify({
                        chapterId,
                        type: q.type,
                        questionText: q.questionText,
                        options: q.options || [],
                        correctAnswer: q.correctAnswer,
                        explanation: q.explanation || '',
                        difficulty: q.difficulty || 'JEE Main'
                    })
                });
                const d = await res.json();
                if (!res.ok) throw new Error(d.error || 'Failed to save one of the questions.');
            }
            await loadAdminQuestions(filterQuestionChap.value);
            statusEl.style.color = '#16A34A';
            statusEl.textContent = `✓ Uploaded ${selected.length} question(s) to Practice bank!`;
        }
    });

    // 2) Mock Test Section Image Importer
    setupImageQuestionImporter({
        inputId: 'imgTestInput',
        dropZoneId: 'imgTestDropZone',
        previewId: 'imgTestPreview',
        extractBtnId: 'btnExtractTestImg',
        clearBtnId: 'btnClearTestImg',
        statusId: 'imgTestStatus',
        reviewWrapId: 'imgTestReviewWrap',
        reviewListId: 'imgTestReviewList',
        commitBtnId: 'btnCommitTestImg',
        extractLabel: '🤖 Analyze Image & Extract',
        commitLabel: '⬆️ Upload Selected to Section',
        targetMode: 'test',
        getMeta: () => {
            if (!currentBuilderTest) return { error: 'Open a test in Question Builder first.' };
            return {
                sectionHint: SEC_LABEL[currentBuilderSection],
                startingNumber: Number(document.getElementById('imgTestStartNum').value) || 1
            };
        },
        onCommit: async (selected, statusEl) => {
            if (!currentBuilderTest) throw new Error('No test open in builder.');
            for (const q of selected) {
                const res = await authFetch(
                    `/api/admin/tests/${encodeURIComponent(currentBuilderTest.id)}/sections/${currentBuilderSection}/questions`,
                    {
                        method: 'POST',
                        body: JSON.stringify({
                            number: q.number,
                            questionText: q.questionText,
                            options: q.options || [],
                            correctAnswer: q.correctAnswer,
                            explanation: q.explanation || ''
                        })
                    }
                );
                const d = await res.json();
                if (!res.ok) throw new Error(d.error || `Failed to save Q${q.number}`);
            }
            await openTestBuilder(currentBuilderTest.id);
            await loadAdminTests();
            statusEl.style.color = '#16A34A';
            statusEl.textContent = `✓ Uploaded ${selected.length} question(s) to ${SEC_LABEL[currentBuilderSection]}!`;
        }
    });
});

function escapeHtml(text) {
    if (text === null || text === undefined) return "";
    const div = document.createElement("div");
    div.textContent = String(text);
    return div.innerHTML;
}

function safeUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed) || (trimmed.startsWith("/") && !trimmed.startsWith("//"))) {
        return trimmed;
    }
    return "";
}
