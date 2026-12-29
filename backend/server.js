const express = require('express');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'imagination-jee-maths-super-secure-key-2026';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ==========================================
// Authentication Middleware
// ==========================================
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

    if (!token) {
        return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired session. Please log in again.' });
        }

        try {
            const user = await db.findUserById(decoded.id);
            if (!user) {
                return res.status(404).json({ error: 'User account no longer exists.' });
            }

            req.user = user;
            next();
        } catch (dbErr) {
            console.error('Session verify error:', dbErr);
            return res.status(500).json({ error: 'Database error verifying session.' });
        }
    });
}

function requireApproved(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required.' });
    }

    if (req.user.status === 'pending') {
        return res.status(403).json({ 
            error: 'Account approval pending. An administrator must approve your registration first.',
            status: 'pending'
        });
    }

    if (req.user.status === 'rejected') {
        return res.status(403).json({ 
            error: 'Access denied. Your registration has been declined by the administrator.',
            status: 'rejected'
        });
    }

    if (req.user.status !== 'approved') {
        return res.status(403).json({ error: 'Access unauthorized.' });
    }

    next();
}

function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required.' });
    }

    if (req.user.role !== 'admin' || req.user.status !== 'approved') {
        return res.status(403).json({ error: 'Administrator access required.' });
    }

    next();
}

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        platform: 'Imagination JEE Maths',
        mode: db.useMongo ? 'MongoDB Atlas (Cloud Production)' : 'Local JSON Database',
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// Auth Routes
// ==========================================

// Public registration endpoint (Option 3: Disabled to keep outsiders away)
app.post('/api/auth/register', (req, res) => {
    return res.status(403).json({
        error: 'Public registration is disabled. Only pre-enrolled mathematics students can access this platform. Please contact your teacher to obtain your account credentials.'
    });
});

// Login (Students & Teachers)
app.post('/api/auth/login', async (req, res) => {
    try {
        let { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }

        email = email.trim().toLowerCase();

        const user = await db.findUserByEmail(email);
        if (!user) {
            return res.status(401).json({
                error: 'Access restricted. No account found with this email. Only enrolled students can log in. Please contact your mathematics teacher.'
            });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Incorrect password. Please verify and try again.' });
        }

        // Check account active status
        if (user.status === 'rejected') {
            return res.status(403).json({
                error: 'Your student account has been deactivated. Please contact your mathematics teacher.'
            });
        }

        if (user.status === 'pending') {
            return res.status(403).json({
                error: 'Your account is pending activation by your teacher.'
            });
        }

        // Generate JWT token (60 days validity for seamless continuous access)
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '60d' }
        );

        res.json({
            message: 'Login successful.',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                status: user.status
            }
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({
            error: 'Database connection error: ' + (err.message || 'Internal server error.')
        });
    }
});

// Current user profile
app.get('/api/auth/me', authenticateToken, (req, res) => {
    const { password, _id, ...safeUser } = req.user;
    res.json({ user: safeUser });
});

// ==========================================
// Admin Routes (Teachers / Administrators only)
// ==========================================

// Teacher creates a new student account (Option 3: Private batch enrollment)
app.post('/api/admin/students', authenticateToken, requireAdmin, async (req, res) => {
    try {
        let { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Student full name, email, and password are required.' });
        }

        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        }

        email = email.trim().toLowerCase();

        const student = await db.createUser({
            name,
            email,
            password,
            role: 'student',
            status: 'approved' // Teacher created accounts are pre-approved immediately
        });

        res.status(201).json({
            message: 'Student account created and enrolled successfully.',
            student
        });
    } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to create student account.' });
    }
});

// Teacher resets student password
app.patch('/api/admin/students/:id/reset-password', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { newPassword } = req.body;
        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
        }

        const updated = await db.resetUserPassword(req.params.id, newPassword);
        if (!updated) {
            return res.status(404).json({ error: 'Student not found.' });
        }

        res.json({ message: 'Student password reset successfully.', student: updated });
    } catch (err) {
        console.error('Reset password error:', err);
        res.status(500).json({ error: 'Failed to reset student password.' });
    }
});

// Get all users
app.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const users = await db.getAllUsers();
        res.json({ users });
    } catch (err) {
        console.error('Error getting users:', err);
        res.status(500).json({ error: 'Database error fetching users.' });
    }
});

// Update user status (approve / reject)
app.patch('/api/admin/users/:id/status', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['pending', 'approved', 'rejected'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status. Must be pending, approved, or rejected.' });
        }

        const updated = await db.updateUserStatus(req.params.id, status, req.user.email);
        if (!updated) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.json({ message: `User status updated to ${status}.`, user: updated });
    } catch (err) {
        console.error('Error updating status:', err);
        res.status(500).json({ error: 'Failed to update user status.' });
    }
});

// Update user role (promote to admin or demote to student)
app.patch('/api/admin/users/:id/role', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { role } = req.body;
        if (!['student', 'admin'].includes(role)) {
            return res.status(400).json({ error: 'Invalid role. Must be student or admin.' });
        }

        const updated = await db.updateUserRole(req.params.id, role);
        if (!updated) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.json({ message: `User role updated to ${role}.`, user: updated });
    } catch (err) {
        console.error('Error updating role:', err);
        res.status(500).json({ error: 'Failed to update user role.' });
    }
});

// Delete user
app.delete('/api/admin/users/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        if (req.params.id === req.user.id) {
            return res.status(400).json({ error: 'You cannot delete your own admin account.' });
        }

        const deleted = await db.deleteUser(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.json({ message: 'User deleted successfully.' });
    } catch (err) {
        console.error('Error deleting user:', err);
        res.status(500).json({ error: 'Failed to delete user.' });
    }
});

// ==========================================
// Announcements Routes (Class links, notices)
// ==========================================

// Get all announcements (any approved student or admin)
app.get('/api/announcements', authenticateToken, requireApproved, async (req, res) => {
    try {
        const announcements = await db.getAllAnnouncements();
        res.json({ announcements });
    } catch (err) {
        console.error('Error getting announcements:', err);
        res.status(500).json({ error: 'Failed to load announcements.' });
    }
});

// Post announcement (admin only)
app.post('/api/announcements', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { title, body, link, linkLabel } = req.body;

        if (!title || !body) {
            return res.status(400).json({ error: 'Title and message body are required.' });
        }

        const newAnn = await db.createAnnouncement({
            title,
            body,
            link,
            linkLabel,
            postedBy: req.user.name || req.user.email
        });

        res.status(201).json({ message: 'Announcement posted successfully.', announcement: newAnn });
    } catch (err) {
        console.error('Error posting announcement:', err);
        res.status(500).json({ error: 'Failed to post announcement.' });
    }
});

// Delete announcement (admin only)
app.delete('/api/announcements/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await db.deleteAnnouncement(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Announcement not found.' });
        }

        res.json({ message: 'Announcement deleted successfully.' });
    } catch (err) {
        console.error('Error deleting announcement:', err);
        res.status(500).json({ error: 'Failed to delete announcement.' });
    }
});

// ==========================================
// Lecture Planner Routes (User's personal study plan)
// ==========================================

app.get('/api/lectures', authenticateToken, requireApproved, async (req, res) => {
    try {
        const lectures = await db.getUserLectures(req.user.id);
        res.json({ lectures });
    } catch (err) {
        console.error('Error fetching lectures:', err);
        res.status(500).json({ error: 'Failed to fetch lectures.' });
    }
});

app.post('/api/lectures', authenticateToken, requireApproved, async (req, res) => {
    try {
        const { name, date, time, notes } = req.body;
        if (!name || !date || !time) {
            return res.status(400).json({ error: 'Name, date, and time are required.' });
        }

        const lecture = await db.createLecture(req.user.id, { name, date, time, notes });
        res.status(201).json({ lecture });
    } catch (err) {
        console.error('Error creating lecture:', err);
        res.status(500).json({ error: 'Failed to save lecture.' });
    }
});

app.patch('/api/lectures/:id/toggle', authenticateToken, requireApproved, async (req, res) => {
    try {
        const { completed } = req.body;
        const lecture = await db.toggleLecture(req.user.id, req.params.id, completed);
        if (!lecture) return res.status(404).json({ error: 'Lecture not found.' });
        res.json({ lecture });
    } catch (err) {
        console.error('Error toggling lecture:', err);
        res.status(500).json({ error: 'Failed to update lecture status.' });
    }
});

app.delete('/api/lectures/:id', authenticateToken, requireApproved, async (req, res) => {
    try {
        const deleted = await db.deleteLecture(req.user.id, req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Lecture not found.' });
        res.json({ message: 'Lecture deleted.' });
    } catch (err) {
        console.error('Error deleting lecture:', err);
        res.status(500).json({ error: 'Failed to delete lecture.' });
    }
});

// ==========================================
// JEE Mathematics Practice & Question Bank Routes
// ==========================================

// Get all chapters with question counts (Student & Teacher)
app.get('/api/practice/chapters', authenticateToken, requireApproved, async (req, res) => {
    try {
        const chapters = await db.getChaptersWithCounts();
        res.json({ chapters });
    } catch (err) {
        console.error('Error getting chapters:', err);
        res.status(500).json({ error: 'Failed to load chapters.' });
    }
});

// Get practice questions for a specific chapter (Students - answers stripped for integrity)
app.get('/api/practice/questions', authenticateToken, requireApproved, async (req, res) => {
    try {
        const { chapter } = req.query;
        if (!chapter) {
            return res.status(400).json({ error: 'Chapter identifier is required.' });
        }
        const questions = await db.getQuestionsByChapter(chapter, false);
        res.json({ questions });
    } catch (err) {
        console.error('Error getting practice questions:', err);
        res.status(500).json({ error: 'Failed to load questions.' });
    }
});

// Verify student answer and return immediate feedback + solution
app.post('/api/practice/verify', authenticateToken, requireApproved, async (req, res) => {
    try {
        const { questionId, studentAnswer, timeSpentSeconds } = req.body;
        if (!questionId || studentAnswer === undefined || studentAnswer === null || studentAnswer === '') {
            return res.status(400).json({ error: 'Question ID and student answer are required.' });
        }

        const cleanSeconds = Math.max(1, Math.min(36000, Math.round(Number(timeSpentSeconds) || 1)));
        const result = await db.verifyAnswer(questionId, studentAnswer);

        let leaderboardInfo = { recorded: false, alreadySolvedThisMonth: false, timeSpentSeconds: cleanSeconds };
        if (result.isCorrect) {
            const solveRes = await db.recordPracticeSolve({
                userId: req.user.id,
                userName: req.user.name,
                userEmail: req.user.email,
                role: req.user.role,
                questionId,
                timeSpentSeconds: cleanSeconds
            });
            if (solveRes) {
                leaderboardInfo = {
                    recorded: !solveRes.alreadySolvedThisMonth,
                    alreadySolvedThisMonth: solveRes.alreadySolvedThisMonth,
                    timeSpentSeconds: cleanSeconds
                };
            }
        }

        res.json({ ...result, ...leaderboardInfo });
    } catch (err) {
        console.error('Error verifying answer:', err);
        res.status(400).json({ error: err.message || 'Failed to verify answer.' });
    }
});

// Teacher: Get all questions with answers for a chapter
app.get('/api/admin/questions', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { chapter } = req.query;
        const questions = await db.getQuestionsByChapter(chapter || null, true);
        res.json({ questions });
    } catch (err) {
        console.error('Error getting admin questions:', err);
        res.status(500).json({ error: 'Failed to load question bank.' });
    }
});

// Teacher: Create a new question for any chapter
app.post('/api/admin/questions', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { chapterId, type, questionText, options, correctAnswer, explanation, difficulty } = req.body;

        if (!chapterId || !type || !questionText) {
            return res.status(400).json({ error: 'Chapter, question type, and question text are required.' });
        }

        if (type !== 'numerical' && (!options || options.length < 2)) {
            return res.status(400).json({ error: 'MCQ questions require at least 2 options (A, B, C, D).' });
        }

        if (correctAnswer === undefined || correctAnswer === null || correctAnswer === '' || (Array.isArray(correctAnswer) && correctAnswer.length === 0)) {
            return res.status(400).json({ error: 'Correct answer is required.' });
        }

        const question = await db.createQuestion({
            chapterId,
            type,
            questionText,
            options,
            correctAnswer,
            explanation,
            difficulty: difficulty || 'JEE Main',
            createdBy: req.user.name || req.user.email
        });

        res.status(201).json({ message: 'Question added successfully to chapter.', question });
    } catch (err) {
        console.error('Error creating question:', err);
        res.status(400).json({ error: err.message || 'Failed to create question.' });
    }
});

// Teacher: Delete a question
app.delete('/api/admin/questions/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await db.deleteQuestion(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Question not found.' });
        }
        res.json({ message: 'Question deleted successfully.' });
    } catch (err) {
        console.error('Error deleting question:', err);
        res.status(500).json({ error: 'Failed to delete question.' });
    }
});

// Teacher: Extract 1 or more questions from an uploaded image (JPEG, PNG, WebP, etc.)
app.post('/api/admin/extract-questions-from-image', authenticateToken, requireAdmin, async (req, res) => {
    try {
        let { imageBase64, mimeType, targetMode = 'practice', sectionHint = '', startingNumber = 1 } = req.body;

        if (!imageBase64 || typeof imageBase64 !== 'string') {
            return res.status(400).json({ error: 'Image data is required.' });
        }

        // Strip data URL prefix if present
        const dataUrlMatch = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
        if (dataUrlMatch) {
            mimeType = mimeType || dataUrlMatch[1];
            imageBase64 = dataUrlMatch[2];
        }

        const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
        const cleanMime = String(mimeType || 'image/jpeg').toLowerCase();
        if (!allowedTypes.includes(cleanMime)) {
            return res.status(400).json({ error: 'Unsupported image format. Please upload JPEG, JPG, PNG, WebP, or GIF.' });
        }

        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;

        if (!geminiKey && !openaiKey) {
            return res.status(400).json({
                error: 'AI Image Extractor is not configured yet. Please add GEMINI_API_KEY in your Vercel Environment Variables (free from Google AI Studio) and redeploy.'
            });
        }

        const startNum = Math.max(1, Math.min(25, Number(startingNumber) || 1));
        const modeGuidance = targetMode === 'test'
            ? `Target is a JEE Main Mock Test (${sectionHint || 'PCM'} section, starting at Q${startNum}). Questions 1-20 must be "single" choice MCQ (4 options A, B, C, D) and Questions 21-25 must be "numerical".`
            : `Target is JEE Mathematics Practice Bank (${sectionHint || 'Mathematics'}). Type can be "single" (1 correct MCQ), "multiple" (one or more correct MSQ), or "numerical".`;

        const prompt = `You are an expert JEE Physics/Chemistry/Mathematics question parser.
Analyze the attached image carefully. It may contain ONE question or a BUNCH of questions (e.g. a worksheet, screenshot, textbook page, or handwritten/printed paper).

${modeGuidance}

Extract EVERY question visible in the image and return ONLY valid JSON with this exact schema:
{
  "questions": [
    {
      "number": 1,
      "type": "single" | "multiple" | "numerical",
      "questionText": "Full question text with clean LaTeX like $x^2 + 2x$ for math/chem formulas",
      "options": [
        { "id": "A", "text": "Option A text (with LaTeX if needed)" },
        { "id": "B", "text": "Option B text" },
        { "id": "C", "text": "Option C text" },
        { "id": "D", "text": "Option D text" }
      ],
      "correctAnswer": "A" or ["A","C"] (for multiple) or "42" (for numerical),
      "answerConfidence": "from_image" | "solved_by_ai",
      "explanation": "Concise step-by-step solution using LaTeX",
      "difficulty": "JEE Main" | "JEE Advanced"
    }
  ]
}

Rules:
- Preserve all numbers, symbols, units, and equations accurately using $...$ for inline LaTeX.
- For "numerical" questions, set "options" to [] and "correctAnswer" to a numeric string.
- If the image marks or prints the answer key, use it and set "answerConfidence": "from_image". Otherwise solve carefully and set "answerConfidence": "solved_by_ai".
- Number questions sequentially starting from ${startNum}.`;

        let rawText = '';

        if (geminiKey) {
            const modelId = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
            const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
            const apiRes = await fetch(geminiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [
                            { text: prompt },
                            { inline_data: { mime_type: cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime, data: imageBase64 } }
                        ]
                    }],
                    generationConfig: {
                        responseMimeType: 'application/json',
                        temperature: 0.1
                    }
                })
            });

            const apiData = await apiRes.json();
            if (!apiRes.ok) {
                throw new Error((apiData.error && apiData.error.message) || 'Gemini Vision API error.');
            }
            rawText = apiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
        } else {
            const apiRes = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${openaiKey}`
                },
                body: JSON.stringify({
                    model: 'gpt-4o-mini',
                    response_format: { type: 'json_object' },
                    messages: [{
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            { type: 'image_url', image_url: { url: `data:${cleanMime};base64,${imageBase64}` } }
                        ]
                    }],
                    temperature: 0.1
                })
            });
            const apiData = await apiRes.json();
            if (!apiRes.ok) {
                throw new Error((apiData.error && apiData.error.message) || 'OpenAI Vision API error.');
            }
            rawText = apiData.choices?.[0]?.message?.content || '';
        }

        // Parse JSON (strip markdown fences if any)
        const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        let parsed;
        try {
            parsed = JSON.parse(cleanedJson);
        } catch (_) {
            const match = cleanedJson.match(/\{[\s\S]*\}/);
            if (!match) throw new Error('Could not parse extracted questions from AI response.');
            parsed = JSON.parse(match[0]);
        }

        const rawList = Array.isArray(parsed.questions) ? parsed.questions : (Array.isArray(parsed) ? parsed : []);
        if (rawList.length === 0) {
            return res.status(422).json({ error: 'No readable questions were detected in this image. Please try a clearer image.' });
        }

        const normalized = rawList.map((q, idx) => {
            const num = Number(q.number) || (startNum + idx);
            let type = ['single', 'multiple', 'numerical'].includes(q.type) ? q.type : 'single';
            if (targetMode === 'test') {
                type = num <= 20 ? 'single' : 'numerical';
            }

            const options = type === 'numerical'
                ? []
                : ['A', 'B', 'C', 'D'].map(optId => {
                    const found = Array.isArray(q.options) ? q.options.find(o => String(o.id).toUpperCase() === optId) : null;
                    return { id: optId, text: found ? String(found.text || '').trim() : '' };
                });

            let correctAnswer = q.correctAnswer;
            if (type === 'single') {
                const str = Array.isArray(correctAnswer) ? String(correctAnswer[0] || 'A') : String(correctAnswer || 'A');
                const letter = str.trim().toUpperCase().charAt(0);
                correctAnswer = ['A', 'B', 'C', 'D'].includes(letter) ? letter : 'A';
            } else if (type === 'multiple') {
                const arr = Array.isArray(correctAnswer) ? correctAnswer : String(correctAnswer || 'A').split(',');
                correctAnswer = arr.map(x => String(x).trim().toUpperCase()).filter(x => ['A', 'B', 'C', 'D'].includes(x));
                if (correctAnswer.length === 0) correctAnswer = ['A'];
            } else {
                correctAnswer = String(correctAnswer ?? '0').trim();
            }

            return {
                number: num,
                type,
                questionText: String(q.questionText || '').trim(),
                options,
                correctAnswer,
                answerConfidence: q.answerConfidence === 'from_image' ? 'from_image' : 'solved_by_ai',
                explanation: String(q.explanation || '').trim(),
                difficulty: q.difficulty === 'JEE Advanced' ? 'JEE Advanced' : 'JEE Main'
            };
        });

        res.json({
            message: `Extracted ${normalized.length} question(s) from image.`,
            questions: normalized
        });
    } catch (err) {
        console.error('Error extracting questions from image:', err);
        res.status(500).json({ error: err.message || 'Failed to extract questions from image.' });
    }
});

// ============================================================
// "Do You Know?" Facts Routes (1 active wonder, 24-hour TTL)
// ============================================================

// GET active featured fact – PUBLIC (returns ONLY the single latest fact within 24 hours)
app.get('/api/facts', async (req, res) => {
    try {
        const activeFacts = await db.getAllFacts(true);
        const featured = activeFacts.length > 0 ? [activeFacts[0]] : [];
        res.json({
            facts: featured,
            serverNow: new Date().toISOString()
        });
    } catch (err) {
        console.error('Error getting facts:', err);
        res.status(500).json({ error: 'Failed to load facts.' });
    }
});

// GET all facts (active + expired) – admin only
app.get('/api/admin/facts', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const allFacts = await db.getAllFacts(false);
        const latestActive = allFacts.find(f => f.isActive);
        const facts = allFacts.map(f => ({
            ...f,
            isLiveOnHomepage: Boolean(latestActive && f.id === latestActive.id)
        }));
        res.json({ facts, serverNow: new Date().toISOString() });
    } catch (err) {
        console.error('Error getting admin facts:', err);
        res.status(500).json({ error: 'Failed to load facts.' });
    }
});

// POST new fact – admin only
app.post('/api/facts', authenticateToken, requireAdmin, async (req, res) => {
    const { title, body, imageUrl } = req.body;
    if (!body || !body.trim()) {
        return res.status(400).json({ error: 'Fact body is required.' });
    }
    try {
        const newFact = await db.createFact({
            title,
            body,
            imageUrl,
            postedBy: req.user.email
        });
        res.status(201).json({ message: 'Fact posted successfully.', fact: newFact });
    } catch (err) {
        console.error('Error posting fact:', err);
        res.status(500).json({ error: 'Failed to post fact.' });
    }
});

// DELETE fact – admin only
app.delete('/api/facts/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await db.deleteFact(req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Fact not found.' });
        res.json({ message: 'Fact deleted successfully.' });
    } catch (err) {
        console.error('Error deleting fact:', err);
        res.status(500).json({ error: 'Failed to delete fact.' });
    }
});

// ============================================================
// JEE Main 3-Hour Mock Tests Routes (PCM: 25 Qs each, 72h Lock)
// ============================================================

const TEST_SECTIONS = ['physics', 'chemistry', 'maths'];

function getSectionCounts(test) {
    const secs = test.sections || {};
    const physics = Array.isArray(secs.physics) ? secs.physics.length : 0;
    const chemistry = Array.isArray(secs.chemistry) ? secs.chemistry.length : 0;
    const maths = Array.isArray(secs.maths) ? secs.maths.length : 0;
    return { physics, chemistry, maths, total: physics + chemistry + maths };
}

function sanitizeTestForStudent(test) {
    const sections = {};
    for (const sec of TEST_SECTIONS) {
        const list = (test.sections && Array.isArray(test.sections[sec])) ? test.sections[sec] : [];
        sections[sec] = [...list]
            .sort((a, b) => a.number - b.number)
            .map(q => ({
                id: q.id,
                number: q.number,
                type: q.type,
                questionText: q.questionText,
                imageUrl: q.imageUrl || null,
                options: q.type === 'single' ? (q.options || []) : []
            }));
    }
    return {
        id: test.id,
        title: test.title,
        description: test.description || '',
        startTime: test.startTime,
        endTime: test.endTime,
        durationMinutes: test.durationMinutes || 180,
        resultReleaseTime: test.resultReleaseTime || db.computeResultReleaseTime(test.endTime),
        marksPerQuestion: test.marksPerQuestion ?? 4,
        negativeMcq: test.negativeMcq ?? 1,
        negativeNumerical: test.negativeNumerical ?? 0,
        sections
    };
}

function isResultUnlockedForStudent(test) {
    const releaseIso = test.resultReleaseTime || db.computeResultReleaseTime(test.endTime);
    if (!releaseIso) return false;
    return Date.now() >= new Date(releaseIso).getTime();
}

async function ensureAttemptAutoSubmitted(test, attempt) {
    if (!attempt || attempt.status !== 'in_progress') return attempt;
    const expiresMs = new Date(attempt.expiresAt).getTime();
    const endMs = new Date(test.endTime).getTime();
    const deadlineMs = Math.min(expiresMs, endMs);
    if (Date.now() > deadlineMs) {
        return await db.finalizeAttempt(test, attempt, 'auto_submitted');
    }
    return attempt;
}

// STUDENT/ADMIN: List available tests with attempt status (respects 72h lock for students)
app.get('/api/tests', authenticateToken, requireApproved, async (req, res) => {
    try {
        const isAdmin = req.user.role === 'admin';
        const tests = await db.getAllTests(isAdmin);
        const attempts = await db.getUserAttempts(req.user.id);
        const attemptMap = new Map(attempts.map(a => [a.testId, a]));
        const serverNow = new Date().toISOString();
        const nowMs = Date.now();

        const enriched = [];
        for (const test of tests) {
            let attempt = attemptMap.get(test.id) || null;
            if (attempt && attempt.status === 'in_progress') {
                attempt = await ensureAttemptAutoSubmitted(test, attempt);
            }

            const counts = getSectionCounts(test);
            const releaseTime = test.resultReleaseTime || db.computeResultReleaseTime(test.endTime);
            const unlocked = isAdmin || (releaseTime && nowMs >= new Date(releaseTime).getTime());
            const startMs = new Date(test.startTime).getTime();
            const endMs = new Date(test.endTime).getTime();

            let windowState = 'live';
            if (nowMs < startMs) windowState = 'upcoming';
            else if (nowMs >= endMs) windowState = 'ended';

            const attemptInfo = attempt ? {
                id: attempt.id,
                status: attempt.status,
                startedAt: attempt.startedAt,
                expiresAt: attempt.expiresAt,
                submittedAt: attempt.submittedAt,
                resultUnlocked: unlocked,
                // STRICT 72-hour lock: NEVER send marks to student before releaseTime
                scoreSummary: (unlocked && attempt.status !== 'in_progress')
                    ? (attempt.scoreSummary || db.gradeAttempt(test, attempt.responses || {}).summary)
                    : null
            } : null;

            enriched.push({
                id: test.id,
                title: test.title,
                description: test.description || '',
                status: test.status,
                startTime: test.startTime,
                endTime: test.endTime,
                durationMinutes: test.durationMinutes || 180,
                resultReleaseTime: releaseTime,
                marksPerQuestion: test.marksPerQuestion ?? 4,
                negativeMcq: test.negativeMcq ?? 1,
                negativeNumerical: test.negativeNumerical ?? 0,
                questionCounts: counts,
                maxMarks: counts.total * (test.marksPerQuestion ?? 4),
                windowState,
                resultUnlocked: unlocked,
                attempt: attemptInfo
            });
        }

        res.json({ tests: enriched, serverNow });
    } catch (err) {
        console.error('Error listing tests:', err);
        res.status(500).json({ error: 'Failed to load tests.' });
    }
});

// STUDENT/ADMIN: Start or resume a test within the fixed time window
app.post('/api/tests/:id/start', authenticateToken, requireApproved, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        const isAdmin = req.user.role === 'admin';
        if (test.status !== 'published' && !isAdmin) {
            return res.status(403).json({ error: 'This test is not published yet.' });
        }

        const nowMs = Date.now();
        const startMs = new Date(test.startTime).getTime();
        const endMs = new Date(test.endTime).getTime();

        let existing = await db.getAttempt(test.id, req.user.id);
        if (existing) {
            existing = await ensureAttemptAutoSubmitted(test, existing);
            if (existing.status !== 'in_progress') {
                return res.status(400).json({
                    error: 'You have already submitted this test.',
                    alreadySubmitted: true,
                    resultReleaseTime: test.resultReleaseTime || db.computeResultReleaseTime(test.endTime)
                });
            }
        } else {
            if (!isAdmin) {
                if (nowMs < startMs) {
                    return res.status(403).json({ error: 'This test has not started yet. Please check the scheduled start time.' });
                }
                if (nowMs >= endMs) {
                    return res.status(403).json({ error: 'The test window has closed. You can no longer start this test.' });
                }
            }
            const counts = getSectionCounts(test);
            if (counts.total === 0) {
                return res.status(400).json({ error: 'This test has no questions added yet.' });
            }
        }

        const attempt = existing || await db.startOrResumeAttempt(test, req.user);
        res.json({
            test: sanitizeTestForStudent(test),
            attempt: {
                id: attempt.id,
                startedAt: attempt.startedAt,
                expiresAt: attempt.expiresAt,
                status: attempt.status,
                responses: attempt.responses || {}
            },
            serverNow: new Date().toISOString()
        });
    } catch (err) {
        console.error('Error starting test:', err);
        res.status(500).json({ error: 'Failed to start test.' });
    }
});

// STUDENT/ADMIN: Autosave responses during test
app.put('/api/tests/:id/responses', authenticateToken, requireApproved, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        let attempt = await db.getAttempt(test.id, req.user.id);
        if (!attempt) return res.status(404).json({ error: 'No active attempt found.' });

        if (attempt.status !== 'in_progress') {
            return res.status(409).json({
                error: 'Test already submitted.',
                status: attempt.status
            });
        }

        // Save incoming responses first (allow 15s network grace past deadline)
        const deadlineMs = Math.min(new Date(attempt.expiresAt).getTime(), new Date(test.endTime).getTime());
        const pastDeadline = Date.now() > deadlineMs + 15000;

        if (!pastDeadline) {
            attempt = await db.saveAttemptResponses(attempt.id, req.body.responses || {});
        }

        if (Date.now() > deadlineMs) {
            await db.finalizeAttempt(test, attempt, 'auto_submitted');
            return res.json({
                saved: true,
                autoSubmitted: true,
                resultReleaseTime: test.resultReleaseTime || db.computeResultReleaseTime(test.endTime),
                serverNow: new Date().toISOString()
            });
        }

        res.json({
            saved: true,
            autoSubmitted: false,
            serverNow: new Date().toISOString()
        });
    } catch (err) {
        console.error('Error saving test responses:', err);
        res.status(500).json({ error: 'Failed to save responses.' });
    }
});

// STUDENT/ADMIN: Submit test (strictly hides marks from students until 72h after test end)
app.post('/api/tests/:id/submit', authenticateToken, requireApproved, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        let attempt = await db.getAttempt(test.id, req.user.id);
        if (!attempt) return res.status(404).json({ error: 'No active attempt found.' });

        if (attempt.status === 'in_progress') {
            const deadlineMs = Math.min(new Date(attempt.expiresAt).getTime(), new Date(test.endTime).getTime());
            // Save final snapshot if within 30s grace window
            if (req.body && req.body.responses && Date.now() <= deadlineMs + 30000) {
                attempt = await db.saveAttemptResponses(attempt.id, req.body.responses);
            }
            const submitStatus = req.body && req.body.auto ? 'auto_submitted' : 'submitted';
            attempt = await db.finalizeAttempt(test, attempt, submitStatus);
        }

        const releaseTime = test.resultReleaseTime || db.computeResultReleaseTime(test.endTime);
        const unlocked = req.user.role === 'admin' || isResultUnlockedForStudent(test);

        res.json({
            message: 'Test submitted successfully.',
            status: attempt.status,
            submittedAt: attempt.submittedAt,
            resultReleaseTime: releaseTime,
            resultUnlocked: unlocked,
            scoreSummary: unlocked ? attempt.scoreSummary : null,
            serverNow: new Date().toISOString()
        });
    } catch (err) {
        console.error('Error submitting test:', err);
        res.status(500).json({ error: 'Failed to submit test.' });
    }
});

// STUDENT/ADMIN: View test result & answer key (ENFORCES 72-HOUR LOCK for students!)
app.get('/api/tests/:id/result', authenticateToken, requireApproved, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        let attempt = await db.getAttempt(test.id, req.user.id);
        if (!attempt) return res.status(404).json({ error: 'You have not attempted this test.' });

        attempt = await ensureAttemptAutoSubmitted(test, attempt);
        if (attempt.status === 'in_progress') {
            return res.status(400).json({ error: 'Your test is still in progress. Please submit it first.' });
        }

        const releaseTime = test.resultReleaseTime || db.computeResultReleaseTime(test.endTime);
        const unlocked = req.user.role === 'admin' || isResultUnlockedForStudent(test);

        if (!unlocked) {
            return res.status(403).json({
                locked: true,
                error: 'Results will be released 72 hours after the test ends.',
                testTitle: test.title,
                submittedAt: attempt.submittedAt,
                endTime: test.endTime,
                resultReleaseTime: releaseTime,
                serverNow: new Date().toISOString()
            });
        }

        const graded = db.gradeAttempt(test, attempt.responses || {});
        const allAttempts = await db.getAttemptsForTest(test.id);
        const submittedAttempts = allAttempts.filter(a => a.status !== 'in_progress');
        const ranked = submittedAttempts
            .map(a => ({
                userId: a.userId,
                marks: a.scoreSummary ? a.scoreSummary.totalMarks : db.gradeAttempt(test, a.responses || {}).summary.totalMarks,
                wrong: a.scoreSummary ? a.scoreSummary.wrong : db.gradeAttempt(test, a.responses || {}).summary.wrong,
                submittedAt: a.submittedAt
            }))
            .sort((a, b) => (b.marks - a.marks) || (a.wrong - b.wrong) || (new Date(a.submittedAt) - new Date(b.submittedAt)));

        const rank = ranked.findIndex(r => r.userId === req.user.id) + 1;

        res.json({
            locked: false,
            test: {
                id: test.id,
                title: test.title,
                description: test.description || '',
                startTime: test.startTime,
                endTime: test.endTime,
                resultReleaseTime: releaseTime,
                marksPerQuestion: test.marksPerQuestion ?? 4,
                negativeMcq: test.negativeMcq ?? 1,
                negativeNumerical: test.negativeNumerical ?? 0,
                sections: test.sections || { physics: [], chemistry: [], maths: [] }
            },
            attempt: {
                id: attempt.id,
                status: attempt.status,
                startedAt: attempt.startedAt,
                submittedAt: attempt.submittedAt,
                responses: attempt.responses || {}
            },
            summary: graded.summary,
            questionBreakdown: graded.questionBreakdown,
            rank,
            totalCandidates: ranked.length
        });
    } catch (err) {
        console.error('Error getting test result:', err);
        res.status(500).json({ error: 'Failed to load test result.' });
    }
});

// ADMIN: List all tests (draft + published) with counts & attempt stats
app.get('/api/admin/tests', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const tests = await db.getAllTests(true);
        const { counts: attemptCounts, submittedCounts } = await db.getAllAttemptCountsByTest();

        const data = tests.map(test => {
            const qCounts = getSectionCounts(test);
            return {
                id: test.id,
                title: test.title,
                description: test.description || '',
                startTime: test.startTime,
                endTime: test.endTime,
                durationMinutes: test.durationMinutes || 180,
                resultReleaseTime: test.resultReleaseTime || db.computeResultReleaseTime(test.endTime),
                marksPerQuestion: test.marksPerQuestion ?? 4,
                negativeMcq: test.negativeMcq ?? 1,
                negativeNumerical: test.negativeNumerical ?? 0,
                status: test.status,
                questionCounts: qCounts,
                maxMarks: qCounts.total * (test.marksPerQuestion ?? 4),
                attemptCount: attemptCounts[test.id] || 0,
                submittedCount: submittedCounts[test.id] || 0,
                createdAt: test.createdAt
            };
        });

        res.json({ tests: data });
    } catch (err) {
        console.error('Error loading admin tests:', err);
        res.status(500).json({ error: 'Failed to load tests.' });
    }
});

// ADMIN: Get full test (including all questions, answers & explanations)
app.get('/api/admin/tests/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });
        res.json({ test });
    } catch (err) {
        console.error('Error loading admin test:', err);
        res.status(500).json({ error: 'Failed to load test.' });
    }
});

// ADMIN: Create a new JEE Main mock test
app.post('/api/admin/tests', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const {
            title,
            description,
            startTime,
            endTime,
            durationMinutes,
            marksPerQuestion,
            negativeMcq,
            negativeNumerical,
            status
        } = req.body;

        if (!title || !startTime || !endTime) {
            return res.status(400).json({ error: 'Test title, start time, and end time are required.' });
        }

        const startMs = new Date(startTime).getTime();
        const endMs = new Date(endTime).getTime();
        if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
            return res.status(400).json({ error: 'End time must be after start time.' });
        }

        const test = await db.createTest({
            title,
            description,
            startTime,
            endTime,
            durationMinutes: durationMinutes || 180,
            marksPerQuestion: marksPerQuestion ?? 4,
            negativeMcq: negativeMcq ?? 1,
            negativeNumerical: negativeNumerical ?? 0,
            status: status || 'draft',
            createdBy: req.user.name || req.user.email
        });

        res.status(201).json({ message: 'Mock test created successfully.', test });
    } catch (err) {
        console.error('Error creating test:', err);
        res.status(500).json({ error: err.message || 'Failed to create test.' });
    }
});

// ADMIN: Update test metadata / time window / publish status
app.patch('/api/admin/tests/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const existing = await db.getTestById(req.params.id);
        if (!existing) return res.status(404).json({ error: 'Test not found.' });

        const nextStart = req.body.startTime !== undefined ? new Date(req.body.startTime).getTime() : new Date(existing.startTime).getTime();
        const nextEnd = req.body.endTime !== undefined ? new Date(req.body.endTime).getTime() : new Date(existing.endTime).getTime();
        if (isNaN(nextStart) || isNaN(nextEnd) || nextEnd <= nextStart) {
            return res.status(400).json({ error: 'End time must be after start time.' });
        }

        const updated = await db.updateTest(req.params.id, req.body);
        res.json({ message: 'Test updated successfully.', test: updated });
    } catch (err) {
        console.error('Error updating test:', err);
        res.status(500).json({ error: 'Failed to update test.' });
    }
});

// ADMIN: Delete test and all its attempts
app.delete('/api/admin/tests/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await db.deleteTest(req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Test not found.' });
        res.json({ message: 'Test deleted successfully.' });
    } catch (err) {
        console.error('Error deleting test:', err);
        res.status(500).json({ error: 'Failed to delete test.' });
    }
});

// ADMIN: Add or update a single question in a section (Q1-20 MCQ, Q21-25 Numerical)
app.post('/api/admin/tests/:id/sections/:section/questions', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { section } = req.params;
        if (!TEST_SECTIONS.includes(section)) {
            return res.status(400).json({ error: 'Section must be physics, chemistry, or maths.' });
        }

        const { id, number, questionText, imageUrl, options, correctAnswer, explanation } = req.body;
        const qNum = Number(number);
        if (!qNum || qNum < 1 || qNum > 25) {
            return res.status(400).json({ error: 'Question number must be between 1 and 25.' });
        }
        if (!questionText || !String(questionText).trim()) {
            return res.status(400).json({ error: 'Question text is required.' });
        }
        if (correctAnswer === undefined || correctAnswer === null || String(correctAnswer).trim() === '') {
            return res.status(400).json({ error: 'Correct answer is required.' });
        }
        if (qNum <= 20 && !['A', 'B', 'C', 'D'].includes(String(correctAnswer).trim().toUpperCase())) {
            return res.status(400).json({ error: 'For Q1–Q20 (Single Choice MCQ), correct answer must be A, B, C, or D.' });
        }
        if (qNum > 20 && isNaN(parseFloat(correctAnswer))) {
            return res.status(400).json({ error: 'For Q21–Q25 (Numerical), correct answer must be a valid number.' });
        }

        const question = await db.upsertTestQuestion(req.params.id, section, {
            id,
            number: qNum,
            questionText,
            imageUrl,
            options,
            correctAnswer,
            explanation
        });

        res.status(201).json({ message: `Saved ${section.toUpperCase()} Q${qNum}.`, question });
    } catch (err) {
        console.error('Error saving test question:', err);
        res.status(400).json({ error: err.message || 'Failed to save question.' });
    }
});

// ADMIN: Delete a question from a test section
app.delete('/api/admin/tests/:id/sections/:section/questions/:qId', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await db.deleteTestQuestion(req.params.id, req.params.section, req.params.qId);
        if (!deleted) return res.status(404).json({ error: 'Question not found.' });
        res.json({ message: 'Question deleted from test.' });
    } catch (err) {
        console.error('Error deleting test question:', err);
        res.status(500).json({ error: 'Failed to delete question.' });
    }
});

// ADMIN: Bulk import questions (JSON) for one section or all 3 sections
app.post('/api/admin/tests/:id/bulk-import', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        const { section, questions, sections } = req.body;
        const nextSections = { ...(test.sections || { physics: [], chemistry: [], maths: [] }) };
        let importedCount = 0;

        if (sections && typeof sections === 'object') {
            for (const sec of TEST_SECTIONS) {
                if (Array.isArray(sections[sec])) {
                    const normalized = db.normalizeTestSectionQuestions(sections[sec]);
                    nextSections[sec] = normalized;
                    importedCount += normalized.length;
                }
            }
        } else if (section && TEST_SECTIONS.includes(section) && Array.isArray(questions)) {
            const normalized = db.normalizeTestSectionQuestions(questions);
            nextSections[section] = normalized;
            importedCount += normalized.length;
        } else {
            return res.status(400).json({ error: 'Provide either { section, questions: [...] } or { sections: { physics: [...], chemistry: [...], maths: [...] } }.' });
        }

        const updated = await db.updateTest(req.params.id, { sections: nextSections });
        res.json({
            message: `Successfully imported ${importedCount} question(s).`,
            questionCounts: getSectionCounts(updated),
            test: updated
        });
    } catch (err) {
        console.error('Error bulk importing test questions:', err);
        res.status(400).json({ error: err.message || 'Failed to import questions.' });
    }
});

// ADMIN: IMMEDIATE full results & marks list of every student who attempted the test
app.get('/api/admin/tests/:id/results', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        const attempts = await db.getAttemptsForTest(test.id);
        const rows = [];

        for (let attempt of attempts) {
            attempt = await ensureAttemptAutoSubmitted(test, attempt);
            const graded = db.gradeAttempt(test, attempt.responses || {});
            const startMs = new Date(attempt.startedAt).getTime();
            const endRefMs = attempt.submittedAt ? new Date(attempt.submittedAt).getTime() : Date.now();
            const timeTakenMinutes = Math.max(0, Math.round((endRefMs - startMs) / 60000));

            rows.push({
                attemptId: attempt.id,
                userId: attempt.userId,
                userName: attempt.userName,
                userEmail: attempt.userEmail,
                status: attempt.status,
                startedAt: attempt.startedAt,
                submittedAt: attempt.submittedAt,
                timeTakenMinutes,
                summary: graded.summary
            });
        }

        rows.sort((a, b) => {
            if (a.status === 'in_progress' && b.status !== 'in_progress') return 1;
            if (b.status === 'in_progress' && a.status !== 'in_progress') return -1;
            return (b.summary.totalMarks - a.summary.totalMarks)
                || (a.summary.wrong - b.summary.wrong)
                || (new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0));
        });

        let rankCounter = 1;
        rows.forEach(r => {
            r.rank = r.status === 'in_progress' ? null : rankCounter++;
        });

        res.json({
            test: {
                id: test.id,
                title: test.title,
                startTime: test.startTime,
                endTime: test.endTime,
                resultReleaseTime: test.resultReleaseTime || db.computeResultReleaseTime(test.endTime),
                questionCounts: getSectionCounts(test),
                maxMarks: getSectionCounts(test).total * (test.marksPerQuestion ?? 4)
            },
            attempts: rows
        });
    } catch (err) {
        console.error('Error loading admin test results:', err);
        res.status(500).json({ error: 'Failed to load test results.' });
    }
});

// ADMIN: Inspect a single student's full response sheet & marking breakdown
app.get('/api/admin/tests/:id/results/:attemptId', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const test = await db.getTestById(req.params.id);
        if (!test) return res.status(404).json({ error: 'Test not found.' });

        const attempt = await db.getAttemptById(req.params.attemptId);
        if (!attempt || attempt.testId !== test.id) {
            return res.status(404).json({ error: 'Attempt not found.' });
        }

        const graded = db.gradeAttempt(test, attempt.responses || {});
        res.json({
            test,
            attempt: {
                id: attempt.id,
                userName: attempt.userName,
                userEmail: attempt.userEmail,
                status: attempt.status,
                startedAt: attempt.startedAt,
                submittedAt: attempt.submittedAt,
                responses: attempt.responses || {}
            },
            summary: graded.summary,
            questionBreakdown: graded.questionBreakdown
        });
    } catch (err) {
        console.error('Error loading attempt detail:', err);
        res.status(500).json({ error: 'Failed to load attempt detail.' });
    }
});

// ============================================================
// Monthly Practice Leaderboard Routes (Auto-updates Midnight IST)
// ============================================================

// Get current month's leaderboard (auto-builds today's 00:00 IST snapshot if missing)
app.get('/api/leaderboard', authenticateToken, requireApproved, async (req, res) => {
    try {
        const data = await db.getMonthlyLeaderboard(req.user.id);
        res.json(data);
    } catch (err) {
        console.error('Error loading leaderboard:', err);
        res.status(500).json({ error: 'Failed to load monthly leaderboard.' });
    }
});

// Admin: Optional manual snapshot refresh (includes solves up to right now)
app.post('/api/admin/leaderboard/refresh', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const snapshot = await db.buildAndSaveMidnightLeaderboardSnapshot(Date.now(), true);
        res.json({ message: 'Leaderboard snapshot refreshed.', snapshot });
    } catch (err) {
        console.error('Error refreshing leaderboard:', err);
        res.status(500).json({ error: 'Failed to refresh leaderboard.' });
    }
});

// Midnight Cron endpoint (Vercel Cron hits at 18:30 UTC = 00:00 IST daily)
app.get('/api/cron/leaderboard', async (req, res) => {
    try {
        const snapshot = await db.buildAndSaveMidnightLeaderboardSnapshot(Date.now(), false);
        res.json({ ok: true, snapshotDate: snapshot.snapshotDate, entries: snapshot.entries.length });
    } catch (err) {
        console.error('Midnight leaderboard cron error:', err);
        res.status(500).json({ error: 'Cron failed.' });
    }
});

function scheduleMidnightLeaderboardJob() {
    const parts = db.getIstTimeParts(Date.now());
    const delayMs = Math.max(5000, new Date(parts.nextMidnightIso).getTime() - Date.now() + 1500);
    setTimeout(async () => {
        try {
            await db.buildAndSaveMidnightLeaderboardSnapshot(Date.now(), false);
            console.log('🕛 [Leaderboard] Midnight IST snapshot updated.');
        } catch (e) {
            console.error('[Leaderboard] Midnight update error:', e);
        }
        scheduleMidnightLeaderboardJob();
    }, delayMs).unref();
}

// Standalone local execution
if (require.main === module) {
    scheduleMidnightLeaderboardJob();
    app.listen(PORT, () => {
        console.log(`\n======================================================`);
        console.log(`🚀 Imagination Server is running!`);
        console.log(`📍 Web URL: http://localhost:${PORT}`);
        console.log(`🔐 Default Admin: admin@imagination.com / Admin@123`);
        console.log(`💾 Database: ${db.useMongo ? 'MongoDB Atlas (Cloud Production)' : 'Local JSON'}`);
        console.log(`======================================================\n`);
    });
}

// Export for Vercel Serverless Function entrypoint
module.exports = app;
