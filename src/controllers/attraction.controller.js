const attractionService = require('../services/attraction.service');

const list = async (req, res) => {
  const { items, meta } = await attractionService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const item = await attractionService.getById(req.params.id);
  res.json({ success: true, data: item });
};

const create = async (req, res) => {
  const item = await attractionService.create(req.body);
  res.status(201).json({ success: true, data: item });
};

const update = async (req, res) => {
  const item = await attractionService.update(req.params.id, req.body);
  res.json({ success: true, data: item });
};

const remove = async (req, res) => {
  await attractionService.remove(req.params.id);
  res.json({ success: true, message: 'Attraction deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
