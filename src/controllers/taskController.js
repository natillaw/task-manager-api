const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { toSkipTake, paginated } = require('../utils/pagination');

const taskInclude = { assignee: { select: { id: true, name: true, email: true } } };

async function requireProject(organizationId, projectId) {
  const project = await prisma.project.findFirst({ where: { id: projectId, organizationId }, select: { id: true } });
  if (!project) throw AppError.notFound('Proyecto no encontrado');
  return project;
}

async function requireTask(organizationId, id) {
  const task = await prisma.task.findFirst({
    where: { id, project: { organizationId } },
    include: taskInclude,
  });
  if (!task) throw AppError.notFound('Tarea no encontrada');
  return task;
}

/** Solo se puede asignar una tarea a alguien que pertenezca a la organización. */
async function assertAssignable(organizationId, userId) {
  if (!userId) return;
  const member = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
    select: { userId: true },
  });
  if (!member) throw AppError.badRequest('assignedTo debe ser miembro de la organización');
}

function buildFilters(query) {
  const { status, priority, assignedTo, overdue, q } = query;
  return {
    ...(status && { status }),
    ...(priority && { priority }),
    ...(assignedTo && { assignedTo }),
    ...(q && { title: { contains: q, mode: 'insensitive' } }),
    // "Vencidas" = con fecha pasada y sin terminar.
    ...(overdue === true && { dueDate: { lt: new Date() }, status: { not: 'DONE' } }),
  };
}

async function listTasks(where, query, res) {
  const { page, limit, sort, order } = query;
  // `id` como desempate para que la paginación sea estable.
  const orderBy = [{ [sort]: order }, { id: 'asc' }];
  const [rows, total] = await Promise.all([
    prisma.task.findMany({ where, orderBy, ...toSkipTake({ page, limit }), include: taskInclude }),
    prisma.task.count({ where }),
  ]);
  res.json(paginated(rows, total, { page, limit }));
}

async function listByProject(req, res) {
  const { organizationId } = req.user;
  const { projectId } = req.valid.params;
  await requireProject(organizationId, projectId);
  await listTasks({ projectId, ...buildFilters(req.valid.query) }, req.valid.query, res);
}

async function listMine(req, res) {
  const { organizationId, userId } = req.user;
  const where = { assignedTo: userId, project: { organizationId }, ...buildFilters(req.valid.query) };
  await listTasks(where, req.valid.query, res);
}

async function createTask(req, res) {
  const { organizationId } = req.user;
  const { projectId } = req.valid.params;
  await requireProject(organizationId, projectId);
  await assertAssignable(organizationId, req.valid.body.assignedTo);

  const task = await prisma.task.create({ data: { ...req.valid.body, projectId }, include: taskInclude });
  res.status(201).json(task);
}

async function getTask(req, res) {
  res.json(await requireTask(req.user.organizationId, req.valid.params.id));
}

async function updateTask(req, res) {
  const { organizationId } = req.user;
  const { id } = req.valid.params;
  await requireTask(organizationId, id);
  await assertAssignable(organizationId, req.valid.body.assignedTo);

  res.json(await prisma.task.update({ where: { id }, data: req.valid.body, include: taskInclude }));
}

async function deleteTask(req, res) {
  const { id } = req.valid.params;
  await requireTask(req.user.organizationId, id);
  await prisma.task.delete({ where: { id } });
  res.status(204).send();
}

module.exports = { listByProject, listMine, createTask, getTask, updateTask, deleteTask };
