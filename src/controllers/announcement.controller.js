const announcementService = require('../services/announcement.service');

const buffetOpen = async (req, res) => {
  const result = await announcementService.announceBuffetOpen(req.user, req.body);
  res.json({ success: true, data: result, message: 'Buffet announcement sent' });
};

module.exports = { buffetOpen };
