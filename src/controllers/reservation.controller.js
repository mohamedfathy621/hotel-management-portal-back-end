const reservationService = require('../services/reservation.service');

const list = async (req, res) => {
  const { items, meta } = await reservationService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const reservation = await reservationService.getById(req.params.id);
  res.json({ success: true, data: reservation });
};

const create = async (req, res) => {
  const reservation = await reservationService.create(req.body);
  res.status(201).json({ success: true, data: reservation });
};

const update = async (req, res) => {
  const reservation = await reservationService.update(req.params.id, req.body);
  res.json({ success: true, data: reservation });
};

const remove = async (req, res) => {
  const result = await reservationService.remove(req.params.id);
  res.json({
    success: true,
    message: result.clientDeleted
      ? 'Reservation deleted; client had no remaining reservations and was deleted'
      : 'Reservation deleted successfully',
    data: result,
  });
};

module.exports = { list, getById, create, update, remove };
