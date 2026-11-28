const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { toSkipTake, paginated } = require('../utils/pagination');

async function listProjects(req, res) {
  const { page, limit, q } = req.valid.query;
  const where = {
    organizationId: req.user.organizationId,
    ...(q && { name: { contains: q, mode: 'insensitive' } }),
  };
  const [rows, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...toSkipTake({ page, limit }),
      include: { _count: { select: { tasks: true } } },
    }),
    prisma.project.count({ where }),
  ]);
  const data = rows.map(({ _count, ...p }) => ({ ...p, taskCount: _count.tasks }));
  res.json(paginated(data, total, { page, limit }));
}

async function createProject(req, res) {
  const project = await prisma.project.create({
    data: { name: req.valid.body.name, organizationId: req.user.organizationId },
  });
  res.status(201).json(project);
}

async function getProject(req, res) {
  const project = await prisma.project.findFirst({
    where: { id: req.valid.params.id, organizationId: req.user.organizationId },
  });
  if (!project) throw AppError.notFound('Proyecto no encontrado');

  const grouped = await prisma.task.groupBy({ by: ['status'], where: { projectId: project.id }, _count: true });
  const taskCounts = { PENDING: 0, IN_PROGRESS: 0, DONE: 0 };
  for (const g of grouped) taskCounts[g.status] = g._count;
  res.json({ ...project, taskCounts });
}

async function updateProject(req, res) {
  const { id } = req.valid.params;
  const { count } = await prisma.project.updateMany({
    where: { id, organizationId: req.user.organizationId },
    data: { name: req.valid.body.name },
  });
  if (count === 0) throw AppError.notFound('Proyecto no encontrado');
  res.json(await prisma.project.findUnique({ where: { id } }));
}

async function deleteProject(req, res) {
  const { count } = await prisma.project.deleteMany({
    where: { id: req.valid.params.id, organizationId: req.user.organizationId },
  });
  if (count === 0) throw AppError.notFound('Proyecto no encontrado');
  res.status(204).send();
}

module.exports = { listProjects, createProject, getProject, updateProject, deleteProject };
