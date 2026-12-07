const { Router } = require('express');
const activityController = require('../controllers/activity.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createActivitySchema,
  updateActivitySchema,
  listActivitiesQuerySchema,
} = require('../validators/activity.validator');

const router = Router();

router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listActivitiesQuerySchema }), activityController.list);
router.get('/:id', validate({ params: idParamSchema }), activityController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createActivitySchema }),
  activityController.create,
);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateActivitySchema }),
  activityController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  activityController.remove,
);

module.exports = router;
