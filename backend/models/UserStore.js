const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const USERS_FILE = process.env.VERCEL
  ? path.join('/tmp', 'aura-uploads', 'users.json')
  : path.join(__dirname, '..', 'uploads', 'users.json');

class UserStore {
  constructor() {
    // JSON-backed persistent user database (real registered & Google-authenticated users only)
    this.users = new Map();
    this._loadFromDisk();
  }

  _seedDefaultUsers() {
    const defaultUsers = [
      {
        userId: 'usr_saanvi',
        email: 'saanvi@aura.dev',
        username: 'saanvi_gupta',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Saanvi Gupta',
        role: 'Lead Architect',
        isAdmin: true,
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=SaanviGupta&backgroundColor=b6e3f4,c0aede,d1d4f9',
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        userId: 'usr_ishita',
        email: 'ishita@aura.dev',
        username: 'ishita_garg',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Ishita Garg',
        role: 'Full Stack Dev',
        isAdmin: false,
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=IshitaGarg&backgroundColor=ffd5dc,ffdfbf',
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        userId: 'usr_alex',
        email: 'alex@aura.dev',
        username: 'alex_jagdhari',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Alex Jagdhari',
        role: 'Algorithm Specialist',
        isAdmin: false,
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=AlexJagdhari&backgroundColor=d1d4f9,c0aede',
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        userId: 'usr_dev',
        email: 'dev@aura.dev',
        username: 'dev_sharma',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Dev Sharma',
        role: 'Member',
        isAdmin: false,
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=DevSharma&backgroundColor=c0aede,b6e3f4',
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        userId: 'usr_elena',
        email: 'elena@aura.dev',
        username: 'elena_rostov',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Elena Rostov',
        role: 'Member',
        isAdmin: false,
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=ElenaRostov&backgroundColor=ffd5dc,d1d4f9',
        createdAt: '2026-01-01T00:00:00.000Z'
      }
    ];

    for (const user of defaultUsers) {
      this.users.set(user.userId, user);
    }
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(USERS_FILE)) return;
      const raw = fs.readFileSync(USERS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const u of parsed) {
          if (u && u.userId && u.email) {
            this.users.set(u.userId, u);
          }
        }
      }
    } catch (err) {
      console.warn('[UserStore] Failed loading users.json:', err.message);
    }
  }

  _saveToDisk() {
    try {
      const dir = path.dirname(USERS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(USERS_FILE, JSON.stringify(Array.from(this.users.values()), null, 2), 'utf8');
    } catch (err) {
      console.warn('[UserStore] Failed persisting users.json:', err.message);
    }
  }

  _hashPassword(password) {
    return crypto.createHash('sha256').update(password + '_aura_salt').digest('hex');
  }

  createUser({ email, password, fullName, avatar, role = 'Member' }) {
    if (!email || !password || !fullName) {
      throw new Error('Email, password, and full name are required.');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = this.findByEmail(normalizedEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }

    const userId = `usr_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const cleanName = fullName.trim();
    const username = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || normalizedEmail.split('@')[0];
    const newUser = {
      userId,
      email: normalizedEmail,
      username,
      passwordHash: this._hashPassword(password),
      fullName: cleanName,
      role,
      isAdmin: false,
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`,
      createdAt: new Date().toISOString()
    };

    this.users.set(userId, newUser);
    this._saveToDisk();
    return this.sanitizeUser(newUser);
  }

  upsertGoogleUser({ email, fullName, avatar }) {
    if (!email) throw new Error('Google account email is required.');
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = (fullName || normalizedEmail.split('@')[0]).trim();
    const existing = this.findByEmail(normalizedEmail);

    if (existing) {
      if (cleanName && cleanName !== 'Google User') existing.fullName = cleanName;
      if (avatar) existing.avatar = avatar;
      existing.authProvider = 'google';
      this.users.set(existing.userId, existing);
      this._saveToDisk();
      return this.sanitizeUser(existing);
    }

    const created = this.createUser({
      email: normalizedEmail,
      password: `google_oauth_${crypto.randomBytes(8).toString('hex')}`,
      fullName: cleanName,
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`
    });
    const record = this.users.get(created.userId);
    if (record) {
      record.authProvider = 'google';
      this._saveToDisk();
      return this.sanitizeUser(record);
    }
    return created;
  }

  verifyCredentials(email, password) {
    if (!email || !password) return null;
    const normalizedEmail = email.trim().toLowerCase();
    const user = this.findByEmail(normalizedEmail);
    if (!user) return null;

    const inputHash = this._hashPassword(password);
    if (user.passwordHash === inputHash) {
      return this.sanitizeUser(user);
    }
    return null;
  }

  findById(userId) {
    const user = this.users.get(userId);
    return user ? this.sanitizeUser(user) : null;
  }

  findByEmail(email) {
    const normalizedEmail = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalizedEmail) {
        return user;
      }
    }
    return null;
  }

  getAllUsers() {
    return Array.from(this.users.values()).map(user => this.sanitizeUser(user));
  }

  sanitizeUser(user) {
    if (!user) return null;
    const { passwordHash, ...sanitized } = user;
    return sanitized;
  }
}

module.exports = new UserStore();
