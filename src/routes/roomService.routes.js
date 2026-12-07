const { Router } = require('express');
const roomServiceController = require('../controllers/roomService.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createRoomServiceSchema,
  resolveRoomServiceSchema,
  listRoomServiceQuerySchema,
} = require('../validators/roomService.validator');

// REST equivalents of the room_service:* socket events (same service, same notifications).
const router = Router();

router.use(authenticate);

router.post('/', authorize('CLIENT'), validate({ body: createRoomServiceSchema }), roomServiceController.create);
// Staff: all requests; guests: their own.
router.get('/', validate({ query: listRoomServiceQuerySchema }), roomServiceController.list);
router.patch(
  '/:id/resolve',
  authorize(...STAFF_ROLES),
  validate({ params: idParamSchema, body: resolveRoomServiceSchema }),
  roomServiceController.resolve,
);

module.exports = router;
