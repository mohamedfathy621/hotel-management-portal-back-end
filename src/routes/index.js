const { Router } = require('express');

const router = Router();

router.get('/health', (req, res) => {
  res.json({ success: true, status: 'ok' });
});

module.exports = router;
