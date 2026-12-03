const crypto = require('crypto');

class UserStore {
  constructor() {
    // In-memory persistent database store initialized with sample seed users
    this.users = new Map();
    this._seedDefaultUsers();
  }

  _seedDefaultUsers() {
    const defaultUsers = [
      {
        userId: 'usr_saanvi',
        email: 'saanvi@aura.dev',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Saanvi Gupta',
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=SaanviGupta&backgroundColor=b6e3f4,c0aede,d1d4f9',
        createdAt: new Date().toISOString()
      },
      {
        userId: 'usr_ishita',
        email: 'ishita@aura.dev',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Ishita Garg',
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=IshitaGarg&backgroundColor=ffd5dc,ffdfbf',
        createdAt: new Date().toISOString()
      },
      {
        userId: 'usr_alex',
        email: 'alex@aura.dev',
        passwordHash: this._hashPassword('password123'),
        fullName: 'Alex Jagdhari',
        avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=AlexJagdhari&backgroundColor=d1d4f9,c0aede',
        createdAt: new Date().toISOString()
      }
    ];

    for (const user of defaultUsers) {
      this.users.set(user.userId, user);
    }
  }

  _hashPassword(password) {
    return crypto.createHash('sha256').update(password + '_aura_salt').digest('hex');
  }

  createUser({ email, password, fullName, avatar }) {
    if (!email || !password || !fullName) {
      throw new Error('Email, password, and full name are required.');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = this.findByEmail(normalizedEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }

    const userId = `usr_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newUser = {
      userId,
      email: normalizedEmail,
      passwordHash: this._hashPassword(password),
      fullName: fullName.trim(),
      avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fullName)}`,
      createdAt: new Date().toISOString()
    };

    this.users.set(userId, newUser);
    return this.sanitizeUser(newUser);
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
