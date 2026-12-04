const clientService = require('../services/client.service');

const list = async (req, res) => {
  const { items, meta } = await clientService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const client = await clientService.getById(req.params.id);
  res.json({ success: true, data: client });
};

const update = async (req, res) => {
  const client = await clientService.update(req.params.id, req.body);
  res.json({ success: true, data: client });
};

module.exports = { list, getById, update };
