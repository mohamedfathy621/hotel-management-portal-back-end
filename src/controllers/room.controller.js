const roomService = require('../services/room.service');

const list = async (req, res) => {
  const { items, meta } = await roomService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const room = await roomService.getById(req.params.id);
  res.json({ success: true, data: room });
};

const create = async (req, res) => {
  const room = await roomService.create(req.body);
  res.status(201).json({ success: true, data: room });
};

const update = async (req, res) => {
  const room = await roomService.update(req.params.id, req.body);
  res.json({ success: true, data: room });
};

const remove = async (req, res) => {
  await roomService.remove(req.params.id);
  res.json({ success: true, message: 'Room deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
