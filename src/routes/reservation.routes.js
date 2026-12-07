const { Router } = require('express');
const reservationController = require('../controllers/reservation.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createReservationSchema,
  updateReservationSchema,
  listReservationsQuerySchema,
} = require('../validators/reservation.validator');

const router = Router();

// Staff only: CLIENT (guest) accounts can't use the management portal.
router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listReservationsQuerySchema }), reservationController.list);
router.get('/:id', validate({ params: idParamSchema }), reservationController.getById);
router.post('/', validate({ body: createReservationSchema }), reservationController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateReservationSchema }),
  reservationController.update,
);
router.delete('/:id', validate({ params: idParamSchema }), reservationController.remove);

module.exports = router;
