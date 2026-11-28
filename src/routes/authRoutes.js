const express = require('express');
const validate = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const schemas = require('../schemas/auth');
const { register, login, me } = require('../controllers/authController');

const router = express.Router();

router.post('/register', authLimiter, validate({ body: schemas.register }), register);
router.post('/login', authLimiter, validate({ body: schemas.login }), login);
router.get('/me', verifyToken, me);

module.exports = router;
