const roomServiceService = require('../services/roomService.service');

const create = async (req, res) => {
  const request = await roomServiceService.request(req.user, req.body);
  res.status(201).json({ success: true, data: request });
};

const list = async (req, res) => {
  const { items, meta } = await roomServiceService.list(req.query, req.user);
  res.json({ success: true, data: items, meta });
};

const resolve = async (req, res) => {
  const request = await roomServiceService.resolve(req.params.id, req.user, req.body);
  res.json({ success: true, data: request });
};

module.exports = { create, list, resolve };
