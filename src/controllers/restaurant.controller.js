const restaurantService = require('../services/restaurant.service');

const list = async (req, res) => {
  const { items, meta } = await restaurantService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const item = await restaurantService.getById(req.params.id);
  res.json({ success: true, data: item });
};

const create = async (req, res) => {
  const item = await restaurantService.create(req.body);
  res.status(201).json({ success: true, data: item });
};

const update = async (req, res) => {
  const item = await restaurantService.update(req.params.id, req.body);
  res.json({ success: true, data: item });
};

const remove = async (req, res) => {
  await restaurantService.remove(req.params.id);
  res.json({ success: true, message: 'Restaurant deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
