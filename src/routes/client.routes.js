const { Router } = require('express');
const clientController = require('../controllers/client.controller');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/common.validator');
const { updateClientSchema, listClientsQuerySchema } = require('../validators/client.validator');

// Clients are created through reservations and deleted automatically when their
// last reservation is deleted, so only read and update are exposed here.
const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listClientsQuerySchema }), clientController.list);
router.get('/:id', validate({ params: idParamSchema }), clientController.getById);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateClientSchema }),
  clientController.update,
);

module.exports = router;
