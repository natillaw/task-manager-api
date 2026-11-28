const { z } = require('zod');

/** Campos de paginación reutilizables en los esquemas de query. */
const paginationShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

function toSkipTake({ page, limit }) {
  return { skip: (page - 1) * limit, take: limit };
}

function paginated(data, total, { page, limit }) {
  return { data, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

module.exports = { paginationShape, toSkipTake, paginated };
