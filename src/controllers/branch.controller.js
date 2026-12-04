const branchService = require('../services/branch.service');

const list = async (req, res) => {
  const { items, meta } = await branchService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  const branch = await branchService.getById(req.params.id);
  res.json({ success: true, data: branch });
};

const create = async (req, res) => {
  const branch = await branchService.create(req.body);
  res.status(201).json({ success: true, data: branch });
};

const update = async (req, res) => {
  const branch = await branchService.update(req.params.id, req.body);
  res.json({ success: true, data: branch });
};

const remove = async (req, res) => {
  await branchService.remove(req.params.id);
  res.json({ success: true, message: 'Branch deleted successfully' });
};

module.exports = { list, getById, create, update, remove };
