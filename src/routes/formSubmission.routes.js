const { Router } = require('express');
const formController = require('../controllers/form.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const { listSubmissionsQuerySchema } = require('../validators/form.validator');

// Submitted forms (folders of answers), e.g. ?targetId=<reservationId>.
const router = Router();

router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listSubmissionsQuerySchema }), formController.listSubmissions);
router.get('/:id', validate({ params: idParamSchema }), formController.getSubmission);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  formController.removeSubmission,
);

module.exports = router;
