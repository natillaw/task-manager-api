const express = require('express');
const validate = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const { idParams } = require('../schemas/common');
const task = require('../schemas/task');
const tasks = require('../controllers/taskController');

const router = express.Router();
router.use(verifyToken);

// `/mine` va antes de `/:id` para que no se interprete "mine" como un id.
router.get('/mine', validate({ query: task.list }), tasks.listMine);
router.get('/:id', validate({ params: idParams }), tasks.getTask);
router.patch('/:id', validate({ params: idParams, body: task.update }), tasks.updateTask);
router.delete('/:id', validate({ params: idParams }), tasks.deleteTask);

module.exports = router;
