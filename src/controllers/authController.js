const bcrypt = require('bcrypt');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { signToken } = require('../middleware/auth');

// Hash de relleno para que login tarde parecido exista o no el usuario (evita enumerar emails por tiempo).
const DUMMY_HASH = bcrypt.hashSync('no-existe', 4);

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });

async function register(req, res) {
  const { email, password, name, organizationName } = req.valid.body;
  const hashed = await bcrypt.hash(password, env.BCRYPT_ROUNDS);

  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) throw AppError.conflict('Ese email ya está registrado');

  const user = await prisma.user.create({
    data: {
      email,
      password: hashed,
      name,
      memberships: { create: { role: 'ADMIN', organization: { create: { name: organizationName } } } },
    },
    include: { memberships: { include: { organization: true } } },
  });

  const membership = user.memberships[0];
  res.status(201).json({
    user: publicUser(user),
    organization: { id: membership.organization.id, name: membership.organization.name, role: membership.role },
    token: signToken({ userId: user.id, organizationId: membership.organizationId }),
  });
}

async function login(req, res) {
  const { email, password, organizationId } = req.valid.body;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { memberships: { include: { organization: true }, orderBy: { createdAt: 'asc' } } },
  });
  const matches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !matches) throw AppError.unauthorized('Credenciales inválidas');

  if (user.memberships.length === 0) throw AppError.forbidden('Tu usuario no pertenece a ninguna organización');
  const membership = organizationId
    ? user.memberships.find((m) => m.organizationId === organizationId)
    : user.memberships[0];
  if (!membership) throw AppError.forbidden('No perteneces a esa organización');

  res.json({
    token: signToken({ userId: user.id, organizationId: membership.organizationId }),
    user: publicUser(user),
    organization: { id: membership.organization.id, name: membership.organization.name, role: membership.role },
  });
}

async function me(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    include: { memberships: { include: { organization: true }, orderBy: { createdAt: 'asc' } } },
  });
  res.json({
    user: publicUser(user),
    current: { organizationId: req.user.organizationId, role: req.user.role },
    organizations: user.memberships.map((m) => ({ id: m.organizationId, name: m.organization.name, role: m.role })),
  });
}

module.exports = { register, login, me };
