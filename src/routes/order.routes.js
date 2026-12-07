const { Router } = require('express');
const orderController = require('../controllers/order.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createOrderSchema,
  updateOrderSchema,
  listOrdersQuerySchema,
} = require('../validators/restaurant.validator');

const router = Router();

// Any staff role records and manages restaurant orders.
router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listOrdersQuerySchema }), orderController.list);
router.get('/:id', validate({ params: idParamSchema }), orderController.getById);
router.post('/', validate({ body: createOrderSchema }), orderController.create);
router.patch('/:id', validate({ params: idParamSchema, body: updateOrderSchema }), orderController.update);
router.delete('/:id', validate({ params: idParamSchema }), orderController.remove);

module.exports = router;
