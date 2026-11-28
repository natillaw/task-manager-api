const express = require('express');
const validate = require('../middleware/validate');
const { verifyToken, requireRole } = require('../middleware/auth');
const { idParams } = require('../schemas/common');
const project = require('../schemas/project');
const task = require('../schemas/task');
const projects = require('../controllers/projectController');
const tasks = require('../controllers/taskController');

const router = express.Router();
router.use(verifyToken);

router.get('/', validate({ query: project.list }), projects.listProjects);
router.post('/', validate({ body: project.create }), projects.createProject);
router.get('/:id', validate({ params: idParams }), projects.getProject);
router.patch('/:id', validate({ params: idParams, body: project.update }), projects.updateProject);
router.delete('/:id', requireRole('ADMIN'), validate({ params: idParams }), projects.deleteProject);

// Tareas de un proyecto
router.get('/:projectId/tasks', validate({ params: task.projectParams, query: task.list }), tasks.listByProject);
router.post('/:projectId/tasks', validate({ params: task.projectParams, body: task.create }), tasks.createTask);

module.exports = router;
