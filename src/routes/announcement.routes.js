const { Router } = require('express');
const announcementController = require('../controllers/announcement.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { STAFF_ROLES } = require('../utils/roles');
const { buffetOpenSchema } = require('../validators/announcement.validator');

// Live announcements from staff to guests (REST equivalents of the socket events).
const router = Router();

router.use(authenticate, authorize(...STAFF_ROLES));

router.post('/buffet-open', validate({ body: buffetOpenSchema }), announcementController.buffetOpen);

module.exports = router;
