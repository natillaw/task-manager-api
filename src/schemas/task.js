const { z } = require('zod');
const { uuid } = require('./common');
const { paginationShape } = require('../utils/pagination');

const status = z.enum(['PENDING', 'IN_PROGRESS', 'DONE']);
const priority = z.enum(['LOW', 'MEDIUM', 'HIGH']);
// Acepta fecha-hora ISO (con zona) o solo fecha (YYYY-MM-DD).
const dueDate = z.union([z.iso.datetime({ offset: true }), z.iso.date()]).transform((s) => new Date(s));

const create = z.object({
  title: z.string().trim().min(1, 'El título es requerido').max(200),
  description: z.string().trim().max(2000).nullish(),
  status: status.optional(),
  priority: priority.optional(),
  dueDate: dueDate.nullish(),
  assignedTo: uuid.nullish(),
});

const update = create
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Envía al menos un campo para actualizar' });

const boolString = z.enum(['true', 'false']).transform((v) => v === 'true');

const list = z.object({
  ...paginationShape,
  status: status.optional(),
  priority: priority.optional(),
  assignedTo: uuid.optional(),
  overdue: boolString.optional(),
  q: z.string().trim().min(1).max(200).optional(),
  sort: z.enum(['createdAt', 'dueDate', 'priority', 'title']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

const projectParams = z.object({ projectId: uuid });

module.exports = { create, update, list, projectParams };
