const { Router } = require('express');
const userController = require('../controllers/user.controller');
const { authenticate, optionalAuth, authorize } = require('../middlewares/auth');

const router = Router();

router.post('/register', optionalAuth, userController.register);

router.get('/:id', authenticate, authorize('ADMIN'), userController.getById);
router.patch('/:id/activate', authenticate, authorize('ADMIN'), userController.activate);
router.patch('/:id/deactivate', authenticate, authorize('ADMIN'), userController.deactivate);

module.exports = router;
