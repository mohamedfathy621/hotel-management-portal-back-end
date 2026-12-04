const { Router } = require('express');
const roomController = require('../controllers/room.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const {
  createRoomSchema,
  updateRoomSchema,
  listRoomsQuerySchema,
} = require('../validators/room.validator');

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listRoomsQuerySchema }), roomController.list);
router.get('/:id', validate({ params: idParamSchema }), roomController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createRoomSchema }),
  roomController.create,
);
// Any authenticated user may update a room (e.g. staff assigning / freeing a reservation).
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateRoomSchema }),
  roomController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  roomController.remove,
);

module.exports = router;
