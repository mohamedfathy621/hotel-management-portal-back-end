const activityService = require('../services/activity.service');

const list = async (req, res) => {
  const { items, meta } = await activityService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const item = await activityService.getById(req.params.id);
  res.json({ success: true, data: item });
};

const create = async (req, res) => {
  const item = await activityService.create(req.body);
  res.status(201).json({ success: true, data: item });
};

const update = async (req, res) => {
  const item = await activityService.update(req.params.id, req.body);
  res.json({ success: true, data: item });
};

const remove = async (req, res) => {
  await activityService.remove(req.params.id);
  res.json({ success: true, message: 'Activity deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
