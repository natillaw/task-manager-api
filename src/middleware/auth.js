const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

/**
 * Exige un Bearer token válido y que el usuario siga siendo miembro de la organización del token.
 * El rol se lee de la base de datos (no del token), así que quitar a alguien de la organización
 * o cambiarle el rol surte efecto de inmediato.
 */
async function verifyToken(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Token no proporcionado'));
  }

  let payload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return next(AppError.unauthorized('Token inválido o expirado'));
  }

  const membership = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId: payload.userId, organizationId: payload.organizationId } },
  });
  if (!membership) return next(AppError.unauthorized('Ya no perteneces a esta organización'));

  req.user = { userId: membership.userId, organizationId: membership.organizationId, role: membership.role };
  next();
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}

function signToken({ userId, organizationId }) {
  return jwt.sign({ userId, organizationId }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: env.JWT_EXPIRES_IN });
}

module.exports = { verifyToken, requireRole, signToken };
