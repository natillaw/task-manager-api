const { z } = require('zod');
const { uuid, email } = require('./common');

const role = z.enum(['ADMIN', 'MEMBER']);

const addMember = z.object({ email, role: role.default('MEMBER') });
const updateMember = z.object({ role });
const memberParams = z.object({ userId: uuid });

module.exports = { addMember, updateMember, memberParams };
