const { Router } = require('express');
const clientFormController = require('../controllers/clientForm.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { clientFormKeyParamSchema, submitClientFormSchema } = require('../validators/clientForm.validator');

// Guest forms: PR form, staff review form, branch review form.
const router = Router();

router.use(authenticate);

// Staff and guests can read them; guests also get their reservations and submissions.
router.get('/', clientFormController.list);
router.post(
  '/:key/submissions',
  authorize('CLIENT'),
  validate({ params: clientFormKeyParamSchema, body: submitClientFormSchema }),
  clientFormController.submit,
);

module.exports = router;
