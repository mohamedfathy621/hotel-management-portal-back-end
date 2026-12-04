const { Router } = require('express');
const reservationController = require('../controllers/reservation.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const {
  createReservationSchema,
  updateReservationSchema,
  listReservationsQuerySchema,
} = require('../validators/reservation.validator');

const router = Router();

router.use(authenticate);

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
