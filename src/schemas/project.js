const { z } = require('zod');
const { paginationShape } = require('../utils/pagination');

const name = z.string().trim().min(1, 'El nombre es requerido').max(120);

const create = z.object({ name });
const update = z.object({ name });
const list = z.object({ ...paginationShape, q: z.string().trim().min(1).max(120).optional() });

module.exports = { create, update, list };
