const clientAccessService = require('../services/clientAccess.service');

const invite = async (req, res) => {
  const result = await clientAccessService.invite(req.body, req.user);
  res.status(201).json({ success: true, data: result, message: 'Invitation sent to the client' });
};

const activate = async (req, res) => {
  const result = await clientAccessService.activate(req.body);
  res.status(201).json({ success: true, data: result });
};

module.exports = { invite, activate };
