const { z } = require('zod');

const uuid = z.uuid();
const email = z.string().trim().toLowerCase().pipe(z.email('Email inválido'));
const idParams = z.object({ id: uuid });

module.exports = { uuid, email, idParams };
