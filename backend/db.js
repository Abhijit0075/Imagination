const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

let MongoClient = null;
try {
    MongoClient = require('mongodb').MongoClient;
} catch (_) {}

const DATA_DIR = path.join(__dirname, '..', '_do_not_push', 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

// Standard JEE Mathematics Chapters
const JEE_CHAPTERS = [
    { id: "limits-continuity", name: "Limits, Continuity & Differentiability", category: "Calculus" },
    { id: "differentiation-aod", name: "Application of Derivatives (AOD)", category: "Calculus" },
    { id: "integrals", name: "Definite & Indefinite Integrals", category: "Calculus" },
    { id: "differential-equations", name: "Differential Equations", category: "Calculus" },
    { id: "quadratic-equations", name: "Quadratic Equations", category: "Algebra" },
    { id: "complex-numbers", name: "Complex Numbers", category: "Algebra" },
    { id: "sequences-series", name: "Sequences & Series (AP, GP, HP)", category: "Algebra" },
    { id: "matrices-determinants", name: "Matrices & Determinants", category: "Algebra" },
    { id: "permutations-combinations", name: "Permutations & Combinations", category: "Algebra" },
    { id: "binomial-theorem", name: "Binomial Theorem", category: "Algebra" },
    { id: "straight-lines", name: "Straight Lines", category: "Coordinate Geometry" },
    { id: "circles", name: "Circles", category: "Coordinate Geometry" },
    { id: "conic-sections", name: "Conic Sections (Parabola, Ellipse, Hyperbola)", category: "Coordinate Geometry" },
    { id: "vectors-3d", name: "Vectors & 3D Geometry", category: "Vectors & 3D" },
    { id: "trigonometry", name: "Trigonometric Ratios & Equations", category: "Trigonometry" },
    { id: "probability-statistics", name: "Probability & Statistics", category: "Probability" }
];

// Starter JEE Mathematics Practice Questions
const STARTER_QUESTIONS = [
    {
        id: "q-calc-01",
        chapterId: "limits-continuity",
        chapterName: "Limits, Continuity & Differentiability",
        type: "single",
        questionText: "Evaluate the limit: lim (x → 0) [ (sin(3x) · ln(1 + 2x)) / x² ]",
        options: [
            { id: "A", text: "3" },
            { id: "B", text: "6" },
            { id: "C", text: "5" },
            { id: "D", text: "0" }
        ],
        correctAnswer: "B",
        explanation: "By standard limit formulas:\nlim (x→0) [sin(3x) / 3x] = 1 and lim (x→0) [ln(1 + 2x) / 2x] = 1.\nRewriting the expression:\nlim [ (sin 3x / x) · (ln(1 + 2x) / x) ] = [3 · (sin 3x / 3x)] · [2 · (ln(1 + 2x) / 2x)] = 3 · 2 = 6.\nTherefore, Option B is correct.",
        difficulty: "JEE Main",
        createdAt: new Date().toISOString()
    },
    {
        id: "q-alg-01",
        chapterId: "quadratic-equations",
        chapterName: "Quadratic Equations",
        type: "multiple",
        questionText: "If α and β are the roots of the equation x² - 6x + 2 = 0 with α > β, and aₙ = αⁿ - βⁿ for all n ≥ 1, which of the following statements are TRUE?",
        options: [
            { id: "A", text: "(a₁₀ - 2·a₈) / (2·a₉) = 3" },
            { id: "B", text: "a₁₀ = 6·a₉ - 2·a₈" },
            { id: "C", text: "Product of roots α · β = 2" },
            { id: "D", text: "Sum of roots α + β = -6" }
        ],
        correctAnswer: ["A", "B", "C"],
        explanation: "Since α and β satisfy x² - 6x + 2 = 0, we have αⁿ⁺² - 6αⁿ⁺¹ + 2αⁿ = 0.\nSubtracting the equations gives Newton's identity:\naₙ - 6aₙ₋₁ + 2aₙ₋₂ = 0.\nFor n = 10: a₁₀ - 6a₉ + 2a₈ = 0 => a₁₀ = 6a₉ - 2a₈ (Statement B is TRUE).\nRearranging: a₁₀ - 2a₈ = 6a₉ => (a₁₀ - 2a₈) / (2a₉) = 3 (Statement A is TRUE).\nAlso, product αβ = 2 (Statement C is TRUE) and sum α+β = 6 (Statement D is FALSE).\nHence, options A, B, and C are correct.",
        difficulty: "JEE Advanced",
        createdAt: new Date().toISOString()
    },
    {
        id: "q-int-01",
        chapterId: "integrals",
        chapterName: "Definite & Indefinite Integrals",
        type: "numerical",
        questionText: "Let I = ∫₀^(π/2) [ sin³(x) / (sin³(x) + cos³(x)) ] dx. Find the exact numerical value of (4 · I) / π.",
        options: [],
        correctAnswer: "1",
        explanation: "Using King's property: ∫₀ᵃ f(x)dx = ∫₀ᵃ f(a-x)dx:\nI = ∫₀^(π/2) [ cos³(x) / (cos³(x) + sin³(x)) ] dx.\nAdding both expressions:\n2I = ∫₀^(π/2) [ (sin³x + cos³x) / (sin³x + cos³x) ] dx = ∫₀^(π/2) 1 dx = π/2.\nSo I = π/4.\nTherefore, (4 · I) / π = (4 · (π/4)) / π = 1.",
        difficulty: "JEE Main",
        createdAt: new Date().toISOString()
    },
    {
        id: "q-geom-01",
        chapterId: "circles",
        chapterName: "Circles",
        type: "numerical",
        questionText: "Find the radius of the circle given by the equation: x² + y² - 6x + 8y - 11 = 0.",
        options: [],
        correctAnswer: "6",
        explanation: "Comparing with the standard equation x² + y² + 2gx + 2fy + c = 0:\n2g = -6 => g = -3\n2f = 8 => f = 4\nc = -11\nRadius r = √(g² + f² - c) = √((-3)² + 4² - (-11)) = √(9 + 16 + 11) = √36 = 6.",
        difficulty: "JEE Main",
        createdAt: new Date().toISOString()
    }
];

// Serverless MongoDB cached connection
let cachedClient = null;
let cachedDb = null;

class Database {
    constructor() {
        this.useMongo = Boolean(process.env.MONGODB_URI && MongoClient);
        this.localData = {
            users: [],
            announcements: [],
            lectures: [],
            questions: [],
            facts: [],
            tests: [],
            testAttempts: [],
            practiceSolves: [],
            leaderboardSnapshots: [],
            subscriptionRequests: []
        };

        if (!this.useMongo) {
            this.initLocal();
        }
    }

    // ========================================================
    // Local JSON File Engine (Development / Offline Fallback)
    // ========================================================
    initLocal() {
        if (!fs.existsSync(DATA_DIR)) {
            try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) {}
        }
        this.loadLocal();
        this.seedInitialAdminLocal();
    }

    loadLocal() {
        try {
            if (fs.existsSync(DB_FILE)) {
                const raw = fs.readFileSync(DB_FILE, 'utf-8');
                this.localData = JSON.parse(raw);
                if (!this.localData.users) this.localData.users = [];
                if (!this.localData.announcements) this.localData.announcements = [];
                if (!this.localData.lectures) this.localData.lectures = [];
                if (!this.localData.facts) this.localData.facts = [];
                if (!this.localData.tests) this.localData.tests = [];
                if (!this.localData.testAttempts) this.localData.testAttempts = [];
                if (!this.localData.practiceSolves) this.localData.practiceSolves = [];
                if (!this.localData.leaderboardSnapshots) this.localData.leaderboardSnapshots = [];
                if (!this.localData.questions || this.localData.questions.length === 0) {
                    this.localData.questions = [...STARTER_QUESTIONS];
                    this.saveLocal();
                }
            } else {
                this.localData.questions = [...STARTER_QUESTIONS];
                this.saveLocal();
            }
        } catch (err) {
            console.error('[DB] Error loading local database:', err);
            this.localData.questions = [...STARTER_QUESTIONS];
            this.saveLocal();
        }
    }

    saveLocal() {
        try {
            const tempFile = `${DB_FILE}.tmp`;
            fs.writeFileSync(tempFile, JSON.stringify(this.localData, null, 2), 'utf-8');
            fs.renameSync(tempFile, DB_FILE);
        } catch (err) {
            console.error('[DB] Error saving local database:', err);
        }
    }

    seedInitialAdminLocal() {
        const admin1Email = (process.env.ADMIN_EMAIL || 'admin@imagination.com').toLowerCase().trim();
        const admin1Pass = process.env.ADMIN_PASSWORD || 'Admin@123';
        if (!this.localData.users.some(u => u.email === admin1Email)) {
            this.localData.users.push({
                id: crypto.randomUUID(),
                name: 'Primary Admin',
                email: admin1Email,
                password: bcrypt.hashSync(admin1Pass, 10),
                role: 'admin',
                status: 'approved',
                createdAt: new Date().toISOString()
            });
            this.saveLocal();
            console.log(`[DB-Local] Seeded admin account: ${admin1Email}`);
        }

        const admin2Email = (process.env.ADMIN_EMAIL_2 || '').toLowerCase().trim();
        const admin2Pass = process.env.ADMIN_PASSWORD_2;
        if (admin2Email && admin2Pass && !this.localData.users.some(u => u.email === admin2Email)) {
            this.localData.users.push({
                id: crypto.randomUUID(),
                name: 'Secondary Admin',
                email: admin2Email,
                password: bcrypt.hashSync(admin2Pass, 10),
                role: 'admin',
                status: 'approved',
                createdAt: new Date().toISOString()
            });
            this.saveLocal();
            console.log(`[DB-Local] Seeded secondary admin account: ${admin2Email}`);
        }
    }

    // ========================================================
    // MongoDB Cloud Engine (Vercel Serverless Production)
    // Scalable for 200+ concurrent students
    // ========================================================
    async getMongo() {
        if (cachedDb) {
            return cachedDb;
        }

        const uri = process.env.MONGODB_URI;
        if (!uri) throw new Error('MONGODB_URI environment variable is missing.');

        if (!cachedClient) {
            const client = new MongoClient(uri, {
                maxPoolSize: 50, // Connection pooling for 200+ concurrent requests
                serverSelectionTimeoutMS: 5000,
                connectTimeoutMS: 10000
            });
            try {
                await client.connect();
                cachedClient = client;
                console.log('[DB-Mongo] Connected to MongoDB Atlas cluster successfully.');
            } catch (connErr) {
                cachedClient = null;
                cachedDb = null;
                throw connErr;
            }
        }

        cachedDb = cachedClient.db('imagination');

        // Ensure indexes
        try {
            await cachedDb.collection('users').createIndex({ email: 1 }, { unique: true });
            await cachedDb.collection('announcements').createIndex({ createdAt: -1 });
            await cachedDb.collection('lectures').createIndex({ userId: 1 });
            await cachedDb.collection('questions').createIndex({ chapterId: 1 });
            await cachedDb.collection('facts').createIndex({ createdAt: -1 });
            await cachedDb.collection('tests').createIndex({ startTime: -1 });
            await cachedDb.collection('testAttempts').createIndex({ testId: 1, userId: 1 }, { unique: true });
            await cachedDb.collection('practiceSolves').createIndex({ userId: 1, questionId: 1, monthKey: 1 }, { unique: true });
            await cachedDb.collection('practiceSolves').createIndex({ monthKey: 1, solvedAt: 1 });
            await cachedDb.collection('leaderboardSnapshots').createIndex({ snapshotDate: 1 }, { unique: true });
        } catch (_) {}

        // Seed initial admin and starter questions in MongoDB if not exists
        await this.seedInitialAdminMongo(cachedDb);
        await this.seedStarterQuestionsMongo(cachedDb);

        return cachedDb;
    }

    async seedStarterQuestionsMongo(db) {
        try {
            const count = await db.collection('questions').countDocuments();
            if (count === 0) {
                await db.collection('questions').insertMany(STARTER_QUESTIONS);
                console.log('[DB-Mongo] Seeded starter JEE questions.');
            }
        } catch (err) {
            console.error('[DB-Mongo] Error seeding questions:', err);
        }
    }

    async seedInitialAdminMongo(db) {
        try {
            const admin1Email = (process.env.ADMIN_EMAIL || 'admin@imagination.com').toLowerCase().trim();
            const admin1Pass = process.env.ADMIN_PASSWORD || 'Admin@123';
            const user1 = await db.collection('users').findOne({ email: admin1Email });
            if (!user1) {
                const hashed1 = await bcrypt.hash(admin1Pass, 10);
                await db.collection('users').insertOne({
                    id: crypto.randomUUID(),
                    name: 'Primary Admin',
                    email: admin1Email,
                    password: hashed1,
                    role: 'admin',
                    status: 'approved',
                    createdAt: new Date().toISOString()
                });
                console.log(`[DB-Mongo] Seeded primary admin account: ${admin1Email}`);
            }

            const admin2Email = (process.env.ADMIN_EMAIL_2 || '').toLowerCase().trim();
            const admin2Pass = process.env.ADMIN_PASSWORD_2;
            if (admin2Email && admin2Pass) {
                const user2 = await db.collection('users').findOne({ email: admin2Email });
                if (!user2) {
                    const hashed2 = await bcrypt.hash(admin2Pass, 10);
                    await db.collection('users').insertOne({
                        id: crypto.randomUUID(),
                        name: 'Secondary Admin',
                        email: admin2Email,
                        password: hashed2,
                        role: 'admin',
                        status: 'approved',
                        createdAt: new Date().toISOString()
                    });
                    console.log(`[DB-Mongo] Seeded secondary admin account: ${admin2Email}`);
                }
            }
        } catch (err) {
            console.error('[DB-Mongo] Error seeding admin in MongoDB:', err);
        }
    }

    // ========================================================
    // Unified API (transparently handles MongoDB or Local)
    // ========================================================

    async findUserByEmail(email) {
        if (!email) return null;
        const normalized = email.trim().toLowerCase();

        if (this.useMongo) {
            const db = await this.getMongo();
            return await db.collection('users').findOne({ email: normalized });
        }

        return this.localData.users.find(u => u.email === normalized) || null;
    }

    async findUserById(id) {
        if (!id) return null;

        if (this.useMongo) {
            const db = await this.getMongo();
            return await db.collection('users').findOne({ id });
        }

        return this.localData.users.find(u => u.id === id) || null;
    }

    async getAllUsers() {
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('users').find({}).sort({ createdAt: -1 }).toArray();
            return docs.map(({ _id, password, ...safeUser }) => safeUser);
        }

        return this.localData.users.map(({ password, ...safeUser }) => safeUser);
    }

    async createUser({ name, email, password, role = 'student', status = 'approved', subscription = null }) {
        const normalized = email.trim().toLowerCase();
        const existing = await this.findUserByEmail(normalized);
        if (existing) {
            throw new Error('An account with this email already exists.');
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = {
            id: crypto.randomUUID(),
            name: name.trim(),
            email: normalized,
            password: hashedPassword,
            role: role,
            status: status,
            subscription: subscription || {
                plan: role === 'admin' ? 'pro' : 'free',
                planName: role === 'admin' ? 'Teacher All-Access' : 'Starter Foundation',
                status: 'active',
                activatedAt: new Date().toISOString()
            },
            createdAt: new Date().toISOString()
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('users').insertOne({ ...newUser });
        } else {
            this.localData.users.push(newUser);
            this.saveLocal();
        }

        const { password: _, ...safeUser } = newUser;
        return safeUser;
    }

    async resetUserPassword(id, newPassword) {
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const updateFields = { password: hashedPassword, updatedAt: new Date().toISOString() };

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('users').findOneAndUpdate(
                { id },
                { $set: updateFields },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, password, ...safeUser } = res;
            return safeUser;
        }

        const user = this.localData.users.find(u => u.id === id);
        if (!user) return null;
        user.password = hashedPassword;
        user.updatedAt = new Date().toISOString();
        this.saveLocal();
        const { password: _, ...safeUser } = user;
        return safeUser;
    }

    async updateUserStatus(id, newStatus, approvedBy = null) {
        const updateFields = { status: newStatus };
        if (newStatus === 'approved') {
            updateFields.approvedAt = new Date().toISOString();
            if (approvedBy) updateFields.approvedBy = approvedBy;
        }

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('users').findOneAndUpdate(
                { id },
                { $set: updateFields },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, password, ...safeUser } = res;
            return safeUser;
        }

        const user = this.localData.users.find(u => u.id === id);
        if (!user) return null;
        Object.assign(user, updateFields);
        this.saveLocal();
        const { password: _, ...safeUser } = user;
        return safeUser;
    }

    async updateUserRole(id, newRole) {
        const updateFields = { role: newRole };
        if (newRole === 'admin') {
            updateFields.status = 'approved';
        }

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('users').findOneAndUpdate(
                { id },
                { $set: updateFields },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, password, ...safeUser } = res;
            return safeUser;
        }

        const user = this.localData.users.find(u => u.id === id);
        if (!user) return null;
        Object.assign(user, updateFields);
        this.saveLocal();
        const { password: _, ...safeUser } = user;
        return safeUser;
    }

    async deleteUser(id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('users').deleteOne({ id });
            return res.deletedCount > 0;
        }

        const idx = this.localData.users.findIndex(u => u.id === id);
        if (idx === -1) return false;
        this.localData.users.splice(idx, 1);
        this.saveLocal();
        return true;
    }

    // ========================================================
    // Announcements Operations (Class links & Notices)
    // ========================================================

    async getAllAnnouncements() {
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('announcements').find({}).sort({ createdAt: -1 }).toArray();
            return docs.map(({ _id, ...safe }) => safe);
        }

        return [...this.localData.announcements].sort(
            (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        );
    }

    async createAnnouncement({ title, body, link, linkLabel, postedBy }) {
        const newAnn = {
            id: crypto.randomUUID(),
            title: title.trim(),
            body: body.trim(),
            link: link ? link.trim() : null,
            linkLabel: linkLabel ? linkLabel.trim() : null,
            postedBy: postedBy || 'Teacher / Admin',
            createdAt: new Date().toISOString()
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('announcements').insertOne({ ...newAnn });
        } else {
            this.localData.announcements.push(newAnn);
            this.saveLocal();
        }

        return newAnn;
    }

    async deleteAnnouncement(id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('announcements').deleteOne({ id });
            return res.deletedCount > 0;
        }

        const idx = this.localData.announcements.findIndex(a => a.id === id);
        if (idx === -1) return false;
        this.localData.announcements.splice(idx, 1);
        this.saveLocal();
        return true;
    }

    // ========================================================
    // "Do You Know?" Facts Operations (24-hour Featured Wonder)
    // ========================================================

    async getAllFacts(activeOnly = false) {
        let list = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('facts').find({}).sort({ createdAt: -1 }).toArray();
            list = docs.map(({ _id, ...safe }) => safe);
        } else {
            if (!this.localData.facts) this.localData.facts = [];
            list = [...this.localData.facts].sort(
                (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
            );
        }

        const nowMs = Date.now();
        const DAY_MS = 24 * 60 * 60 * 1000;
        const enriched = list.map(f => {
            const createdMs = new Date(f.createdAt).getTime();
            const expiresIso = f.expiresAt || (!isNaN(createdMs) ? new Date(createdMs + DAY_MS).toISOString() : null);
            const expiresMs = expiresIso ? new Date(expiresIso).getTime() : 0;
            const isActive = expiresMs > nowMs;
            return { ...f, expiresAt: expiresIso, isActive };
        });

        if (activeOnly) {
            return enriched.filter(f => f.isActive);
        }
        return enriched;
    }

    async createFact({ title, body, imageUrl, postedBy }) {
        const nowMs = Date.now();
        const createdAt = new Date(nowMs).toISOString();
        const expiresAt = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();

        const newFact = {
            id: crypto.randomUUID(),
            title: title ? title.trim() : '',
            body: body.trim(),
            imageUrl: imageUrl ? imageUrl.trim() : null,
            postedBy: postedBy || 'Teacher / Admin',
            createdAt,
            expiresAt
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('facts').insertOne({ ...newFact });
        } else {
            if (!this.localData.facts) this.localData.facts = [];
            this.localData.facts.push(newFact);
            this.saveLocal();
        }

        return newFact;
    }

    async deleteFact(id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('facts').deleteOne({ id });
            return res.deletedCount > 0;
        }

        if (!this.localData.facts) this.localData.facts = [];
        const idx = this.localData.facts.findIndex(f => f.id === id);
        if (idx === -1) return false;
        this.localData.facts.splice(idx, 1);
        this.saveLocal();
        return true;
    }

    // ========================================================
    // Lecture Planner Operations
    // ========================================================

    async getUserLectures(userId) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('lectures').find({ userId }).sort({ date: 1, time: 1 }).toArray();
            return docs.map(({ _id, ...safe }) => safe);
        }

        return this.localData.lectures.filter(l => l.userId === userId);
    }

    async createLecture(userId, { name, date, time, notes }) {
        const newLecture = {
            id: crypto.randomUUID(),
            userId,
            name: name.trim(),
            date,
            time,
            notes: notes ? notes.trim() : '',
            completed: false,
            createdAt: new Date().toISOString()
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('lectures').insertOne({ ...newLecture });
        } else {
            this.localData.lectures.push(newLecture);
            this.saveLocal();
        }

        return newLecture;
    }

    async toggleLecture(userId, id, completed) {
        const isComp = Boolean(completed);

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('lectures').findOneAndUpdate(
                { id, userId },
                { $set: { completed: isComp } },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, ...safe } = res;
            return safe;
        }

        const lecture = this.localData.lectures.find(l => l.id === id && l.userId === userId);
        if (!lecture) return null;
        lecture.completed = isComp;
        this.saveLocal();
        return lecture;
    }

    async deleteLecture(userId, id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('lectures').deleteOne({ id, userId });
            return res.deletedCount > 0;
        }

        const idx = this.localData.lectures.findIndex(l => l.id === id && l.userId === userId);
        if (idx === -1) return false;
        this.localData.lectures.splice(idx, 1);
        this.saveLocal();
        return true;
    }
    // ========================================================
    // JEE Mathematics Question Bank & Practice Engine
    // ========================================================

    async getChaptersWithCounts() {
        let allQuestions = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            allQuestions = await db.collection('questions').find({}, { projection: { chapterId: 1 } }).toArray();
        } else {
            allQuestions = this.localData.questions || [];
        }

        const counts = {};
        for (const q of allQuestions) {
            counts[q.chapterId] = (counts[q.chapterId] || 0) + 1;
        }

        return JEE_CHAPTERS.map(ch => ({
            ...ch,
            questionCount: counts[ch.id] || 0
        }));
    }

    async getQuestionsByChapter(chapterId, includeAnswers = false) {
        let questions = [];

        if (this.useMongo) {
            const db = await this.getMongo();
            const filter = chapterId ? { chapterId } : {};
            questions = await db.collection('questions').find(filter).sort({ createdAt: -1 }).toArray();
        } else {
            const all = this.localData.questions || [];
            questions = chapterId ? all.filter(q => q.chapterId === chapterId) : [...all];
        }

        if (includeAnswers) {
            return questions.map(({ _id, ...q }) => q);
        }

        // For students: strip the answer and explanation so they cannot inspect it!
        return questions.map(q => ({
            id: q.id,
            chapterId: q.chapterId,
            chapterName: q.chapterName,
            type: q.type, // 'single', 'multiple', 'numerical'
            questionText: q.questionText,
            options: q.options || [],
            difficulty: q.difficulty || 'JEE Main'
        }));
    }

    async findQuestionById(id) {
        if (!id) return null;

        if (this.useMongo) {
            const db = await this.getMongo();
            return await db.collection('questions').findOne({ id });
        }

        const all = this.localData.questions || [];
        return all.find(q => q.id === id) || null;
    }

    async createQuestion({ chapterId, type, questionText, options = [], correctAnswer, explanation = '', difficulty = 'JEE Main', createdBy = 'Teacher' }) {
        const chapter = JEE_CHAPTERS.find(c => c.id === chapterId);
        const chapterName = chapter ? chapter.name : chapterId;

        const newQuestion = {
            id: crypto.randomUUID(),
            chapterId,
            chapterName,
            type, // 'single', 'multiple', 'numerical'
            questionText: questionText.trim(),
            options: options || [],
            correctAnswer,
            explanation: explanation ? explanation.trim() : '',
            difficulty,
            createdBy,
            createdAt: new Date().toISOString()
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('questions').insertOne({ ...newQuestion });
        } else {
            if (!this.localData.questions) this.localData.questions = [];
            this.localData.questions.push(newQuestion);
            this.saveLocal();
        }

        return newQuestion;
    }

    async deleteQuestion(id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('questions').deleteOne({ id });
            return res.deletedCount > 0;
        }

        if (!this.localData.questions) return false;
        const idx = this.localData.questions.findIndex(q => q.id === id);
        if (idx === -1) return false;
        this.localData.questions.splice(idx, 1);
        this.saveLocal();
        return true;
    }

    async verifyAnswer(questionId, studentAnswer) {
        const q = await this.findQuestionById(questionId);
        if (!q) throw new Error("Question not found.");

        let isCorrect = false;

        if (q.type === 'single') {
            const stu = String(studentAnswer || '').trim().toUpperCase();
            const cor = String(q.correctAnswer || '').trim().toUpperCase();
            isCorrect = stu === cor;
        } else if (q.type === 'multiple') {
            let stuArr = Array.isArray(studentAnswer) ? studentAnswer : [studentAnswer];
            stuArr = stuArr.map(s => String(s).trim().toUpperCase()).sort();

            let corArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer];
            corArr = corArr.map(c => String(c).trim().toUpperCase()).sort();

            isCorrect = stuArr.length === corArr.length && stuArr.every((val, index) => val === corArr[index]);
        } else if (q.type === 'numerical') {
            const stuNum = parseFloat(studentAnswer);
            const corNum = parseFloat(q.correctAnswer);
            if (!isNaN(stuNum) && !isNaN(corNum)) {
                isCorrect = Math.abs(stuNum - corNum) < 0.01;
            }
        }

        return {
            isCorrect,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation || "No explanation provided for this question."
        };
    }

    // ========================================================
    // JEE Main 3-Hour Mock Tests Operations (PCM: 25 Qs each)
    // ========================================================

    computeResultReleaseTime(endTime) {
        const endMs = new Date(endTime).getTime();
        if (isNaN(endMs)) return null;
        return new Date(endMs + 72 * 60 * 60 * 1000).toISOString();
    }

    normalizeTestSectionQuestions(rawQuestions = []) {
        // Keep max 25 questions per section, Q1-20 single choice MCQ, Q21-25 numerical
        const cleaned = [];
        for (let i = 0; i < Math.min(rawQuestions.length, 25); i++) {
            const q = rawQuestions[i] || {};
            const number = Number(q.number) >= 1 && Number(q.number) <= 25 ? Number(q.number) : i + 1;
            const enforcedType = number <= 20 ? 'single' : 'numerical';
            const options = enforcedType === 'single'
                ? ['A', 'B', 'C', 'D'].map(optId => {
                    const existing = Array.isArray(q.options) ? q.options.find(o => String(o.id).toUpperCase() === optId) : null;
                    return { id: optId, text: existing ? String(existing.text || '').trim() : '' };
                })
                : [];

            cleaned.push({
                id: q.id || crypto.randomUUID(),
                number,
                type: enforcedType,
                questionText: String(q.questionText || '').trim(),
                imageUrl: q.imageUrl ? String(q.imageUrl).trim() : null,
                options,
                correctAnswer: enforcedType === 'single'
                    ? String(q.correctAnswer || 'A').trim().toUpperCase()
                    : String(q.correctAnswer ?? '').trim(),
                explanation: String(q.explanation || '').trim()
            });
        }
        cleaned.sort((a, b) => a.number - b.number);
        return cleaned;
    }

    gradeAttempt(test, responses = {}) {
        const sections = ['physics', 'chemistry', 'maths'];
        const marksPerQ = Number(test.marksPerQuestion ?? 4);
        const negMcq = Number(test.negativeMcq ?? 1);
        const negNum = Number(test.negativeNumerical ?? 0);

        let totalMarks = 0;
        let maxMarks = 0;
        let totalCorrect = 0;
        let totalWrong = 0;
        let totalUnattempted = 0;
        const sectionSummary = {};
        const questionBreakdown = {};

        for (const sec of sections) {
            const qs = (test.sections && Array.isArray(test.sections[sec])) ? test.sections[sec] : [];
            let secMarks = 0;
            let secCorrect = 0;
            let secWrong = 0;
            let secUnattempted = 0;
            let mcqCorrect = 0;
            let mcqWrong = 0;
            let numCorrect = 0;
            let numWrong = 0;

            for (const q of qs) {
                maxMarks += marksPerQ;
                const resp = responses[q.id];
                const rawAns = resp && resp.answer !== undefined && resp.answer !== null ? String(resp.answer).trim() : '';

                if (rawAns === '') {
                    secUnattempted++;
                    totalUnattempted++;
                    questionBreakdown[q.id] = {
                        section: sec,
                        number: q.number,
                        type: q.type,
                        studentAnswer: null,
                        correctAnswer: q.correctAnswer,
                        status: 'unattempted',
                        marksAwarded: 0
                    };
                    continue;
                }

                let isCorrect = false;
                if (q.type === 'single') {
                    isCorrect = rawAns.toUpperCase() === String(q.correctAnswer || '').trim().toUpperCase();
                } else {
                    const stuNum = parseFloat(rawAns);
                    const corNum = parseFloat(q.correctAnswer);
                    if (!isNaN(stuNum) && !isNaN(corNum)) {
                        isCorrect = Math.abs(stuNum - corNum) < 0.01;
                    }
                }

                if (isCorrect) {
                    secMarks += marksPerQ;
                    secCorrect++;
                    totalCorrect++;
                    if (q.type === 'single') mcqCorrect++; else numCorrect++;
                    questionBreakdown[q.id] = {
                        section: sec,
                        number: q.number,
                        type: q.type,
                        studentAnswer: rawAns,
                        correctAnswer: q.correctAnswer,
                        status: 'correct',
                        marksAwarded: marksPerQ
                    };
                } else {
                    const penalty = q.type === 'single' ? negMcq : negNum;
                    secMarks -= penalty;
                    secWrong++;
                    totalWrong++;
                    if (q.type === 'single') mcqWrong++; else numWrong++;
                    questionBreakdown[q.id] = {
                        section: sec,
                        number: q.number,
                        type: q.type,
                        studentAnswer: rawAns,
                        correctAnswer: q.correctAnswer,
                        status: 'wrong',
                        marksAwarded: -penalty
                    };
                }
            }

            totalMarks += secMarks;
            sectionSummary[sec] = {
                marks: secMarks,
                maxMarks: qs.length * marksPerQ,
                totalQuestions: qs.length,
                correct: secCorrect,
                wrong: secWrong,
                unattempted: secUnattempted,
                mcqCorrect,
                mcqWrong,
                numCorrect,
                numWrong
            };
        }

        const percentage = maxMarks > 0 ? Number(((totalMarks / maxMarks) * 100).toFixed(2)) : 0;

        return {
            summary: {
                totalMarks,
                maxMarks,
                correct: totalCorrect,
                wrong: totalWrong,
                unattempted: totalUnattempted,
                percentage,
                sections: sectionSummary
            },
            questionBreakdown
        };
    }

    async getAllTests(includeDrafts = false) {
        let tests = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            const filter = includeDrafts ? {} : { status: 'published' };
            const docs = await db.collection('tests').find(filter).sort({ startTime: -1 }).toArray();
            tests = docs.map(({ _id, ...safe }) => safe);
        } else {
            if (!this.localData.tests) this.localData.tests = [];
            tests = this.localData.tests
                .filter(t => includeDrafts || t.status === 'published')
                .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
        }
        return tests;
    }

    async getTestById(id) {
        if (!id) return null;
        if (this.useMongo) {
            const db = await this.getMongo();
            const doc = await db.collection('tests').findOne({ id });
            if (!doc) return null;
            const { _id, ...safe } = doc;
            return safe;
        }
        if (!this.localData.tests) this.localData.tests = [];
        return this.localData.tests.find(t => t.id === id) || null;
    }

    async createTest({
        title,
        description = '',
        startTime,
        endTime,
        durationMinutes = 180,
        marksPerQuestion = 4,
        negativeMcq = 1,
        negativeNumerical = 0,
        status = 'draft',
        createdBy = 'Teacher'
    }) {
        const startIso = new Date(startTime).toISOString();
        const endIso = new Date(endTime).toISOString();
        const resultReleaseTime = this.computeResultReleaseTime(endIso);
        const now = new Date().toISOString();

        const newTest = {
            id: crypto.randomUUID(),
            title: String(title).trim(),
            description: String(description || '').trim(),
            startTime: startIso,
            endTime: endIso,
            durationMinutes: Math.max(10, Math.min(360, Number(durationMinutes) || 180)),
            resultReleaseTime,
            marksPerQuestion: Number(marksPerQuestion) || 4,
            negativeMcq: Number(negativeMcq ?? 1),
            negativeNumerical: Number(negativeNumerical ?? 0),
            status: status === 'published' ? 'published' : 'draft',
            sections: {
                physics: [],
                chemistry: [],
                maths: []
            },
            createdBy,
            createdAt: now,
            updatedAt: now
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('tests').insertOne({ ...newTest });
        } else {
            if (!this.localData.tests) this.localData.tests = [];
            this.localData.tests.push(newTest);
            this.saveLocal();
        }
        return newTest;
    }

    async updateTest(id, patch = {}) {
        const existing = await this.getTestById(id);
        if (!existing) return null;

        const updates = { updatedAt: new Date().toISOString() };
        if (patch.title !== undefined) updates.title = String(patch.title).trim();
        if (patch.description !== undefined) updates.description = String(patch.description).trim();
        if (patch.startTime !== undefined) updates.startTime = new Date(patch.startTime).toISOString();
        if (patch.endTime !== undefined) {
            updates.endTime = new Date(patch.endTime).toISOString();
            updates.resultReleaseTime = this.computeResultReleaseTime(updates.endTime);
        }
        if (patch.durationMinutes !== undefined) {
            updates.durationMinutes = Math.max(10, Math.min(360, Number(patch.durationMinutes) || 180));
        }
        if (patch.marksPerQuestion !== undefined) updates.marksPerQuestion = Number(patch.marksPerQuestion) || 4;
        if (patch.negativeMcq !== undefined) updates.negativeMcq = Number(patch.negativeMcq);
        if (patch.negativeNumerical !== undefined) updates.negativeNumerical = Number(patch.negativeNumerical);
        if (patch.status !== undefined) updates.status = patch.status === 'published' ? 'published' : 'draft';
        if (patch.sections !== undefined) updates.sections = patch.sections;

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('tests').findOneAndUpdate(
                { id },
                { $set: updates },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, ...safe } = res;
            return safe;
        }

        Object.assign(existing, updates);
        this.saveLocal();
        return existing;
    }

    async deleteTest(id) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('tests').deleteOne({ id });
            await db.collection('testAttempts').deleteMany({ testId: id });
            return res.deletedCount > 0;
        }
        if (!this.localData.tests) this.localData.tests = [];
        const idx = this.localData.tests.findIndex(t => t.id === id);
        if (idx === -1) return false;
        this.localData.tests.splice(idx, 1);
        if (this.localData.testAttempts) {
            this.localData.testAttempts = this.localData.testAttempts.filter(a => a.testId !== id);
        }
        this.saveLocal();
        return true;
    }

    async upsertTestQuestion(testId, section, qData) {
        const test = await this.getTestById(testId);
        if (!test) throw new Error('Test not found.');
        if (!['physics', 'chemistry', 'maths'].includes(section)) {
            throw new Error('Invalid section. Must be physics, chemistry, or maths.');
        }

        const list = (test.sections && Array.isArray(test.sections[section])) ? [...test.sections[section]] : [];
        const number = Number(qData.number);
        if (!number || number < 1 || number > 25) {
            throw new Error('Question number must be between 1 and 25.');
        }
        const enforcedType = number <= 20 ? 'single' : 'numerical';
        const options = enforcedType === 'single'
            ? ['A', 'B', 'C', 'D'].map(optId => {
                const match = Array.isArray(qData.options) ? qData.options.find(o => String(o.id).toUpperCase() === optId) : null;
                return { id: optId, text: match ? String(match.text || '').trim() : '' };
            })
            : [];

        const existingIdx = list.findIndex(item => item.number === number || (qData.id && item.id === qData.id));
        const questionObj = {
            id: existingIdx !== -1 ? list[existingIdx].id : (qData.id || crypto.randomUUID()),
            number,
            type: enforcedType,
            questionText: String(qData.questionText || '').trim(),
            imageUrl: qData.imageUrl ? String(qData.imageUrl).trim() : null,
            options,
            correctAnswer: enforcedType === 'single'
                ? String(qData.correctAnswer || 'A').trim().toUpperCase()
                : String(qData.correctAnswer ?? '').trim(),
            explanation: String(qData.explanation || '').trim()
        };

        if (existingIdx !== -1) {
            list[existingIdx] = questionObj;
        } else {
            list.push(questionObj);
        }
        list.sort((a, b) => a.number - b.number);

        const sections = { ...(test.sections || { physics: [], chemistry: [], maths: [] }), [section]: list };
        await this.updateTest(testId, { sections });
        return questionObj;
    }

    async deleteTestQuestion(testId, section, qId) {
        const test = await this.getTestById(testId);
        if (!test) return false;
        if (!['physics', 'chemistry', 'maths'].includes(section)) return false;
        const list = (test.sections && Array.isArray(test.sections[section])) ? [...test.sections[section]] : [];
        const nextList = list.filter(q => q.id !== qId);
        if (nextList.length === list.length) return false;
        const sections = { ...test.sections, [section]: nextList };
        await this.updateTest(testId, { sections });
        return true;
    }

    async getAttempt(testId, userId) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const doc = await db.collection('testAttempts').findOne({ testId, userId });
            if (!doc) return null;
            const { _id, ...safe } = doc;
            return safe;
        }
        if (!this.localData.testAttempts) this.localData.testAttempts = [];
        return this.localData.testAttempts.find(a => a.testId === testId && a.userId === userId) || null;
    }

    async getAttemptById(attemptId) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const doc = await db.collection('testAttempts').findOne({ id: attemptId });
            if (!doc) return null;
            const { _id, ...safe } = doc;
            return safe;
        }
        if (!this.localData.testAttempts) this.localData.testAttempts = [];
        return this.localData.testAttempts.find(a => a.id === attemptId) || null;
    }

    async getUserAttempts(userId) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('testAttempts').find({ userId }).toArray();
            return docs.map(({ _id, ...safe }) => safe);
        }
        if (!this.localData.testAttempts) this.localData.testAttempts = [];
        return this.localData.testAttempts.filter(a => a.userId === userId);
    }

    async getAttemptsForTest(testId) {
        if (this.useMongo) {
            const db = await this.getMongo();
            const docs = await db.collection('testAttempts').find({ testId }).toArray();
            return docs.map(({ _id, ...safe }) => safe);
        }
        if (!this.localData.testAttempts) this.localData.testAttempts = [];
        return this.localData.testAttempts.filter(a => a.testId === testId);
    }

    async getAllAttemptCountsByTest() {
        const counts = {};
        const submittedCounts = {};
        let attempts = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            attempts = await db.collection('testAttempts').find({}, { projection: { testId: 1, status: 1 } }).toArray();
        } else {
            attempts = this.localData.testAttempts || [];
        }
        for (const a of attempts) {
            counts[a.testId] = (counts[a.testId] || 0) + 1;
            if (a.status === 'submitted' || a.status === 'auto_submitted') {
                submittedCounts[a.testId] = (submittedCounts[a.testId] || 0) + 1;
            }
        }
        return { counts, submittedCounts };
    }

    async startOrResumeAttempt(test, user) {
        let attempt = await this.getAttempt(test.id, user.id);
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();

        if (attempt) {
            return attempt;
        }

        const endMs = new Date(test.endTime).getTime();
        const durationMs = (Number(test.durationMinutes) || 180) * 60 * 1000;
        const expiresAt = new Date(Math.min(nowMs + durationMs, endMs)).toISOString();

        attempt = {
            id: crypto.randomUUID(),
            testId: test.id,
            userId: user.id,
            userName: user.name || user.email,
            userEmail: user.email,
            startedAt: nowIso,
            expiresAt,
            submittedAt: null,
            status: 'in_progress',
            responses: {},
            scoreSummary: null,
            createdAt: nowIso,
            updatedAt: nowIso
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            try {
                await db.collection('testAttempts').insertOne({ ...attempt });
            } catch (e) {
                // Handle duplicate key race
                const existing = await this.getAttempt(test.id, user.id);
                if (existing) return existing;
                throw e;
            }
        } else {
            if (!this.localData.testAttempts) this.localData.testAttempts = [];
            this.localData.testAttempts.push(attempt);
            this.saveLocal();
        }
        return attempt;
    }

    async saveAttemptResponses(attemptId, responses = {}) {
        const now = new Date().toISOString();
        const sanitized = {};
        if (responses && typeof responses === 'object') {
            for (const [qId, val] of Object.entries(responses)) {
                if (!val || typeof val !== 'object') continue;
                sanitized[String(qId)] = {
                    answer: val.answer !== undefined && val.answer !== null && String(val.answer).trim() !== ''
                        ? String(val.answer).trim()
                        : null,
                    markedForReview: Boolean(val.markedForReview),
                    visited: Boolean(val.visited)
                };
            }
        }

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('testAttempts').findOneAndUpdate(
                { id: attemptId },
                { $set: { responses: sanitized, updatedAt: now } },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, ...safe } = res;
            return safe;
        }

        if (!this.localData.testAttempts) this.localData.testAttempts = [];
        const attempt = this.localData.testAttempts.find(a => a.id === attemptId);
        if (!attempt) return null;
        attempt.responses = sanitized;
        attempt.updatedAt = now;
        this.saveLocal();
        return attempt;
    }

    async finalizeAttempt(test, attempt, status = 'submitted') {
        const now = new Date().toISOString();
        const graded = this.gradeAttempt(test, attempt.responses || {});

        if (this.useMongo) {
            const db = await this.getMongo();
            const res = await db.collection('testAttempts').findOneAndUpdate(
                { id: attempt.id },
                {
                    $set: {
                        status,
                        submittedAt: now,
                        scoreSummary: graded.summary,
                        updatedAt: now
                    }
                },
                { returnDocument: 'after' }
            );
            if (!res) return null;
            const { _id, ...safe } = res;
            return safe;
        }

        attempt.status = status;
        attempt.submittedAt = now;
        attempt.scoreSummary = graded.summary;
        attempt.updatedAt = now;
        this.saveLocal();
        return attempt;
    }

    // ========================================================
    // Practice Solve Timing & Midnight Monthly Leaderboard
    // ========================================================

    getIstTimeParts(nowMs = Date.now()) {
        const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+5:30
        const istDate = new Date(nowMs + IST_OFFSET_MS);
        const y = istDate.getUTCFullYear();
        const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
        const d = String(istDate.getUTCDate()).padStart(2, '0');

        const monthKey = `${y}-${m}`;
        const dateKey = `${y}-${m}-${d}`;
        const todayMidnightMs = Date.UTC(y, istDate.getUTCMonth(), istDate.getUTCDate(), 0, 0, 0, 0) - IST_OFFSET_MS;
        const nextMidnightMs = todayMidnightMs + 24 * 60 * 60 * 1000;
        const monthStartMs = Date.UTC(y, istDate.getUTCMonth(), 1, 0, 0, 0, 0) - IST_OFFSET_MS;

        return {
            monthKey,
            dateKey,
            monthLabel: new Date(monthStartMs + IST_OFFSET_MS).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
            todayMidnightIso: new Date(todayMidnightMs).toISOString(),
            nextMidnightIso: new Date(nextMidnightMs).toISOString(),
            monthStartIso: new Date(monthStartMs).toISOString()
        };
    }

    async recordPracticeSolve({ userId, userName, userEmail, role, questionId, timeSpentSeconds }) {
        if (!userId || !questionId) return null;
        const nowMs = Date.now();
        const { monthKey } = this.getIstTimeParts(nowMs);
        const cleanTime = Math.max(1, Math.min(36000, Math.round(Number(timeSpentSeconds) || 1)));

        const record = {
            id: crypto.randomUUID(),
            userId,
            userName: userName || userEmail || 'Student',
            userEmail: userEmail || '',
            role: role || 'student',
            questionId,
            monthKey,
            timeSpentSeconds: cleanTime,
            solvedAt: new Date(nowMs).toISOString()
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            const existing = await db.collection('practiceSolves').findOne({ userId, questionId, monthKey });
            if (existing) {
                return { alreadySolvedThisMonth: true, record: existing };
            }
            try {
                await db.collection('practiceSolves').insertOne({ ...record });
                return { alreadySolvedThisMonth: false, record };
            } catch (_) {
                return { alreadySolvedThisMonth: true, record };
            }
        }

        if (!this.localData.practiceSolves) this.localData.practiceSolves = [];
        const existing = this.localData.practiceSolves.find(
            s => s.userId === userId && s.questionId === questionId && s.monthKey === monthKey
        );
        if (existing) {
            return { alreadySolvedThisMonth: true, record: existing };
        }
        this.localData.practiceSolves.push(record);
        this.saveLocal();
        return { alreadySolvedThisMonth: false, record };
    }

    async buildAndSaveMidnightLeaderboardSnapshot(nowMs = Date.now(), forceCurrent = false) {
        const parts = this.getIstTimeParts(nowMs);
        const cutoffIso = forceCurrent ? new Date(nowMs).toISOString() : parts.todayMidnightIso;

        let solves = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            solves = await db.collection('practiceSolves').find({
                monthKey: parts.monthKey,
                solvedAt: { $lt: cutoffIso }
            }).toArray();
        } else {
            if (!this.localData.practiceSolves) this.localData.practiceSolves = [];
            solves = this.localData.practiceSolves.filter(
                s => s.monthKey === parts.monthKey && s.solvedAt < cutoffIso
            );
        }

        // Aggregate per user (only student role competes on student leaderboard; unique questions in month)
        const byUser = new Map();
        for (const s of solves) {
            if (s.role === 'admin') continue;
            if (!byUser.has(s.userId)) {
                byUser.set(s.userId, {
                    userId: s.userId,
                    userName: s.userName || 'Student',
                    solvedQuestions: new Set(),
                    totalTimeSeconds: 0,
                    lastSolvedAt: s.solvedAt
                });
            }
            const entry = byUser.get(s.userId);
            if (!entry.solvedQuestions.has(s.questionId)) {
                entry.solvedQuestions.add(s.questionId);
                entry.totalTimeSeconds += Math.max(1, Number(s.timeSpentSeconds) || 0);
                if (s.solvedAt > entry.lastSolvedAt) entry.lastSolvedAt = s.solvedAt;
            }
        }

        const ranked = Array.from(byUser.values())
            .map(e => ({
                userId: e.userId,
                userName: e.userName,
                solvedCount: e.solvedQuestions.size,
                totalTimeSeconds: e.totalTimeSeconds,
                avgTimeSeconds: e.solvedQuestions.size > 0 ? Math.round(e.totalTimeSeconds / e.solvedQuestions.size) : 0,
                lastSolvedAt: e.lastSolvedAt
            }))
            .sort((a, b) =>
                (b.solvedCount - a.solvedCount) ||
                (a.totalTimeSeconds - b.totalTimeSeconds) ||
                (new Date(a.lastSolvedAt) - new Date(b.lastSolvedAt))
            )
            .map((e, idx) => ({ rank: idx + 1, ...e }));

        const snapshot = {
            snapshotDate: parts.dateKey,
            monthKey: parts.monthKey,
            monthLabel: parts.monthLabel,
            cutoffIso,
            updatedAt: new Date(nowMs).toISOString(),
            nextUpdateAt: parts.nextMidnightIso,
            entries: ranked
        };

        if (this.useMongo) {
            const db = await this.getMongo();
            await db.collection('leaderboardSnapshots').updateOne(
                { snapshotDate: parts.dateKey },
                { $set: snapshot },
                { upsert: true }
            );
        } else {
            if (!this.localData.leaderboardSnapshots) this.localData.leaderboardSnapshots = [];
            const idx = this.localData.leaderboardSnapshots.findIndex(x => x.snapshotDate === parts.dateKey);
            if (idx !== -1) this.localData.leaderboardSnapshots[idx] = snapshot;
            else this.localData.leaderboardSnapshots.push(snapshot);
            this.saveLocal();
        }

        return snapshot;
    }

    async getMonthlyLeaderboard(userId, nowMs = Date.now()) {
        const parts = this.getIstTimeParts(nowMs);
        let snapshot = null;

        if (this.useMongo) {
            const db = await this.getMongo();
            snapshot = await db.collection('leaderboardSnapshots').findOne({ snapshotDate: parts.dateKey });
            if (snapshot) {
                const { _id, ...safe } = snapshot;
                snapshot = safe;
            }
        } else {
            if (!this.localData.leaderboardSnapshots) this.localData.leaderboardSnapshots = [];
            snapshot = this.localData.leaderboardSnapshots.find(x => x.snapshotDate === parts.dateKey) || null;
        }

        // Automatically build today's 00:00 IST midnight snapshot on first access after midnight
        if (!snapshot) {
            snapshot = await this.buildAndSaveMidnightLeaderboardSnapshot(nowMs, false);
        }

        // Compute user's today pending solves (solved >= todayMidnightIso)
        let todaySolves = [];
        if (this.useMongo) {
            const db = await this.getMongo();
            todaySolves = await db.collection('practiceSolves').find({
                userId,
                monthKey: parts.monthKey,
                solvedAt: { $gte: parts.todayMidnightIso }
            }).toArray();
        } else {
            if (!this.localData.practiceSolves) this.localData.practiceSolves = [];
            todaySolves = this.localData.practiceSolves.filter(
                s => s.userId === userId && s.monthKey === parts.monthKey && s.solvedAt >= parts.todayMidnightIso
            );
        }

        const todayUnique = new Set(todaySolves.map(s => s.questionId));
        const todayTimeSeconds = todaySolves.reduce((sum, s) => sum + (Number(s.timeSpentSeconds) || 0), 0);
        const myEntry = (snapshot.entries || []).find(e => e.userId === userId) || null;

        return {
            monthKey: parts.monthKey,
            monthLabel: parts.monthLabel,
            snapshotDate: snapshot.snapshotDate,
            lastUpdatedAt: snapshot.cutoffIso || snapshot.updatedAt,
            nextUpdateAt: parts.nextMidnightIso,
            serverNow: new Date(nowMs).toISOString(),
            entries: snapshot.entries || [],
            myStanding: myEntry,
            pendingToday: {
                solvedCount: todayUnique.size,
                totalTimeSeconds: todayTimeSeconds
            }
        };
    }
}

module.exports = new Database();
