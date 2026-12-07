const { Router } = require('express');
const formController = require('../controllers/form.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createFormSchema,
  updateFormSchema,
  listFormsQuerySchema,
  submitFormSchema,
} = require('../validators/form.validator');

const router = Router();

router.use(authenticate);

// Staff manage forms and read them.
router.get('/', authorize(...STAFF_ROLES), validate({ query: listFormsQuerySchema }), formController.list);
router.get('/:id', authorize(...STAFF_ROLES), validate({ params: idParamSchema }), formController.getById);
router.post('/', authorize('ADMIN', 'MANAGER'), validate({ body: createFormSchema }), formController.create);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateFormSchema }),
  formController.update,
);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), validate({ params: idParamSchema }), formController.remove);

// Answer a form for a target (creates a folder of answers).
router.post(
  '/:id/submissions',
  authorize(...STAFF_ROLES),
  validate({ params: idParamSchema, body: submitFormSchema }),
  formController.submit,
);

module.exports = router;
