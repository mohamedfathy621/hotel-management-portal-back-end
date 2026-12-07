const { Router } = require('express');
const attractionController = require('../controllers/attraction.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const {
  createAttractionSchema,
  updateAttractionSchema,
  listAttractionsQuerySchema,
} = require('../validators/attraction.validator');

const router = Router();

// Any authenticated user can read attractions (guests included); managers maintain them.
router.use(authenticate);

router.get('/', validate({ query: listAttractionsQuerySchema }), attractionController.list);
router.get('/:id', validate({ params: idParamSchema }), attractionController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createAttractionSchema }),
  attractionController.create,
);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateAttractionSchema }),
  attractionController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  attractionController.remove,
);

module.exports = router;
