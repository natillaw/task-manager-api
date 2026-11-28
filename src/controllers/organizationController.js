const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

async function current(req, res) {
  const org = await prisma.organization.findUnique({
    where: { id: req.user.organizationId },
    include: { _count: { select: { memberships: true, projects: true } } },
  });
  res.json({
    id: org.id,
    name: org.name,
    createdAt: org.createdAt,
    members: org._count.memberships,
    projects: org._count.projects,
  });
}

async function listMembers(req, res) {
  const rows = await prisma.membership.findMany({
    where: { organizationId: req.user.organizationId },
    include: { user: { select: { id: true, email: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ data: rows.map((m) => ({ ...m.user, role: m.role, joinedAt: m.createdAt })) });
}

async function addMember(req, res) {
  const { email, role } = req.valid.body;
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, name: true } });
  if (!user) throw AppError.notFound('No existe un usuario con ese email (debe registrarse primero)');

  const existing = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId: user.id, organizationId: req.user.organizationId } },
  });
  if (existing) throw AppError.conflict('Ese usuario ya es miembro de la organización');

  const membership = await prisma.membership.create({
    data: { userId: user.id, organizationId: req.user.organizationId, role },
  });
  res.status(201).json({ ...user, role: membership.role, joinedAt: membership.createdAt });
}

/** Impide dejar la organización sin administradores. */
async function assertNotLastAdmin(organizationId, target) {
  if (target.role !== 'ADMIN') return;
  const admins = await prisma.membership.count({ where: { organizationId, role: 'ADMIN' } });
  if (admins <= 1) throw AppError.conflict('La organización debe conservar al menos un administrador');
}

async function updateMember(req, res) {
  const { userId } = req.valid.params;
  const { role } = req.valid.body;
  const where = { userId_organizationId: { userId, organizationId: req.user.organizationId } };

  const target = await prisma.membership.findUnique({ where });
  if (!target) throw AppError.notFound('Miembro no encontrado');
  if (role !== 'ADMIN') await assertNotLastAdmin(req.user.organizationId, target);

  const updated = await prisma.membership.update({ where, data: { role } });
  res.json({ userId, role: updated.role });
}

async function removeMember(req, res) {
  const { userId } = req.valid.params;
  const organizationId = req.user.organizationId;
  const where = { userId_organizationId: { userId, organizationId } };

  const target = await prisma.membership.findUnique({ where });
  if (!target) throw AppError.notFound('Miembro no encontrado');
  await assertNotLastAdmin(organizationId, target);

  await prisma.$transaction([
    // Sus tareas de esta organización quedan sin asignar.
    prisma.task.updateMany({
      where: { assignedTo: userId, project: { organizationId } },
      data: { assignedTo: null },
    }),
    prisma.membership.delete({ where }),
  ]);
  res.status(204).send();
}

module.exports = { current, listMembers, addMember, updateMember, removeMember };
