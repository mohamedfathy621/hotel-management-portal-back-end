const { Router } = require('express');
const branchController = require('../controllers/branch.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { idParamSchema } = require('../validators/common.validator');
const {
  createBranchSchema,
  updateBranchSchema,
  listBranchesQuerySchema,
} = require('../validators/branch.validator');

const router = Router();

// Staff only: CLIENT (guest) accounts can't use the management portal.
router.use(authenticate, authorize(...STAFF_ROLES));

router.get('/', validate({ query: listBranchesQuerySchema }), branchController.list);
router.get('/:id', validate({ params: idParamSchema }), branchController.getById);
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createBranchSchema }),
  branchController.create,
);
router.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema, body: updateBranchSchema }),
  branchController.update,
);
router.delete(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: idParamSchema }),
  branchController.remove,
);

module.exports = router;
