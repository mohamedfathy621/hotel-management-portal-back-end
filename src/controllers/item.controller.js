const itemService = require('../services/item.service');

const list = async (req, res) => {
  const { items, meta } = await itemService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const item = await itemService.getById(req.params.id);
  res.json({ success: true, data: item });
};

const create = async (req, res) => {
  const item = await itemService.create(req.body);
  res.status(201).json({ success: true, data: item });
};

const update = async (req, res) => {
  const item = await itemService.update(req.params.id, req.body);
  res.json({ success: true, data: item });
};

const remove = async (req, res) => {
  await itemService.remove(req.params.id);
  res.json({ success: true, message: 'Item deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
