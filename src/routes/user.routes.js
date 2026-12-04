const { Router } = require('express');
const userController = require('../controllers/user.controller');
const { authenticate, optionalAuth, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const { registerSchema } = require('../validators/user.validator');

const router = Router();

router.post('/register', optionalAuth, validate({ body: registerSchema }), userController.register);

router.get(
  '/:id',
  authenticate,
  authorize('ADMIN'),
  validate({ params: idParamSchema }),
  userController.getById,
);
router.patch(
  '/:id/activate',
  authenticate,
  authorize('ADMIN'),
  validate({ params: idParamSchema }),
  userController.activate,
);
router.patch(
  '/:id/deactivate',
  authenticate,
  authorize('ADMIN'),
  validate({ params: idParamSchema }),
  userController.deactivate,
);

module.exports = router;
