const { Router } = require('express');
const activityReservationController = require('../controllers/activityReservation.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createActivityReservationSchema,
  updateActivityReservationSchema,
  listActivityReservationsQuerySchema,
} = require('../validators/activityReservation.validator');

const router = Router();

// Any staff role can book activities for clients.
router.use(authenticate, authorize(...STAFF_ROLES));

router.get(
  '/',
  validate({ query: listActivityReservationsQuerySchema }),
  activityReservationController.list,
);
router.get('/:id', validate({ params: idParamSchema }), activityReservationController.getById);
router.post(
  '/',
  validate({ body: createActivityReservationSchema }),
  activityReservationController.create,
);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateActivityReservationSchema }),
  activityReservationController.update,
);
router.delete('/:id', validate({ params: idParamSchema }), activityReservationController.remove);

module.exports = router;
