const { z } = require('zod');
const { uuid, email } = require('./common');

// bcrypt solo usa los primeros 72 bytes, por eso el tope.
const password = z.string().min(8, 'Mínimo 8 caracteres').max(72, 'Máximo 72 caracteres');

const register = z.object({
  email,
  password,
  name: z.string().trim().min(1).max(100),
  organizationName: z.string().trim().min(1).max(100),
});

const login = z.object({
  email,
  password: z.string().min(1).max(72),
  organizationId: uuid.optional(),
});

module.exports = { register, login };
