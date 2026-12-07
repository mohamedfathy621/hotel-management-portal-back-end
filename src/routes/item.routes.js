const { Router } = require('express');
const itemController = require('../controllers/item.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const {
  createItemSchema,
  updateItemSchema,
  listItemsQuerySchema,
} = require('../validators/restaurant.validator');

const router = Router();

// Any authenticated user (guests included) can browse menu items; managers maintain them.
router.use(authenticate);

router.get('/', validate({ query: listItemsQuerySchema }), itemController.list);
router.get('/:id', validate({ params: idParamSchema }), itemController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createItemSchema }),
  itemController.create,
);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateItemSchema }),
  itemController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  itemController.remove,
);

module.exports = router;
