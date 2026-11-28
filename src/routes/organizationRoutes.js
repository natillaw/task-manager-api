const express = require('express');
const validate = require('../middleware/validate');
const { verifyToken, requireRole } = require('../middleware/auth');
const schemas = require('../schemas/organization');
const c = require('../controllers/organizationController');

const router = express.Router();
router.use(verifyToken);

router.get('/', c.current);
router.get('/members', c.listMembers);
router.post('/members', requireRole('ADMIN'), validate({ body: schemas.addMember }), c.addMember);
router.patch(
  '/members/:userId',
  requireRole('ADMIN'),
  validate({ params: schemas.memberParams, body: schemas.updateMember }),
  c.updateMember,
);
router.delete('/members/:userId', requireRole('ADMIN'), validate({ params: schemas.memberParams }), c.removeMember);

module.exports = router;
