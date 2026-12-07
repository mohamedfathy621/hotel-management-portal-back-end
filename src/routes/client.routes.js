const { Router } = require('express');
const clientController = require('../controllers/client.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const { updateClientSchema, listClientsQuerySchema } = require('../validators/client.validator');

// Clients are created through reservations and deleted automatically when their
// last reservation is deleted, so only read and update are exposed here.
const router = Router();

// Staff only: CLIENT (guest) accounts can't use the management portal.
router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listClientsQuerySchema }), clientController.list);
router.get('/:id', validate({ params: idParamSchema }), clientController.getById);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateClientSchema }),
  clientController.update,
);

module.exports = router;
