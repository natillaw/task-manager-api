const express = require('express');
const prisma = require('../config/prisma');

const router = express.Router();

router.get('/', (_req, res) => {
  res.json({ name: 'task-manager-api', status: 'ok', docs: '/docs' });
});

router.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'up', uptime: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

router.use('/auth', require('./authRoutes'));
router.use('/organization', require('./organizationRoutes'));
router.use('/projects', require('./projectRoutes'));
router.use('/tasks', require('./taskRoutes'));

module.exports = router;
