const rateLimit = require('express-rate-limit');
const env = require('../config/env');

/** Limita intentos de login/registro por IP (se desactiva en tests). */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.RATE_LIMIT_AUTH_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: (_req, res) =>
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Demasiados intentos, prueba más tarde' } }),
});

module.exports = { authLimiter };
