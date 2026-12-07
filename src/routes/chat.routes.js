const { Router } = require('express');
const chatController = require('../controllers/chat.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const { startChatSchema, sendMessageSchema, listChatsQuerySchema } = require('../validators/chat.validator');

// Staff and guests (CLIENT); only the two participants can see a conversation.
const router = Router();

router.use(authenticate);

router.post('/', authorize(...STAFF_ROLES), validate({ body: startChatSchema }), chatController.start);
router.get('/', validate({ query: listChatsQuerySchema }), chatController.list);
router.get(
  '/:id/messages',
  validate({ params: idParamSchema, query: listChatsQuerySchema }),
  chatController.listMessages,
);
router.post('/:id/messages', validate({ params: idParamSchema, body: sendMessageSchema }), chatController.send);

module.exports = router;
