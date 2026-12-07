const activityReservationService = require('../services/activityReservation.service');

const list = async (req, res) => {
  const { items, meta } = await activityReservationService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const item = await activityReservationService.getById(req.params.id);
  res.json({ success: true, data: item });
};

const create = async (req, res) => {
  const item = await activityReservationService.create(req.body);
  res.status(201).json({ success: true, data: item });
};

const update = async (req, res) => {
  const item = await activityReservationService.update(req.params.id, req.body);
  res.json({ success: true, data: item });
};

const remove = async (req, res) => {
  await activityReservationService.remove(req.params.id);
  res.json({ success: true, message: 'Activity reservation deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
