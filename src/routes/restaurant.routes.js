const { Router } = require('express');
const restaurantController = require('../controllers/restaurant.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const {
  createRestaurantSchema,
  updateRestaurantSchema,
  listRestaurantsQuerySchema,
} = require('../validators/restaurant.validator');

const router = Router();

// Any authenticated user (guests included) can browse restaurants; managers maintain them.
router.use(authenticate);

router.get('/', validate({ query: listRestaurantsQuerySchema }), restaurantController.list);
router.get('/:id', validate({ params: idParamSchema }), restaurantController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createRestaurantSchema }),
  restaurantController.create,
);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateRestaurantSchema }),
  restaurantController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  restaurantController.remove,
);

module.exports = router;
