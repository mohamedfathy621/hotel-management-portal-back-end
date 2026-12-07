const { Router } = require('express');
const clientAccessController = require('../controllers/clientAccess.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { createInviteSchema, activateSchema } = require('../validators/clientAccess.validator');

const router = Router();

// Staff send a guest an emailed one-time code for a reservation.
router.post(
  '/invitations',
  authenticate,
  authorize(...STAFF_ROLES),
  validate({ body: createInviteSchema }),
  clientAccessController.invite,
);

// The guest sets a password with the code (public: the code is the credential).
router.post('/activate', validate({ body: activateSchema }), clientAccessController.activate);

module.exports = router;
