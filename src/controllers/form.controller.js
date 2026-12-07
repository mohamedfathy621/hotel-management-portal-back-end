const formService = require('../services/form.service');

const list = async (req, res) => {
  const { items, meta } = await formService.list(req.query);
  res.json({ success: true, data: items, meta });
};

const getById = async (req, res) => {
  res.json({ success: true, data: await formService.getById(req.params.id) });
};

const create = async (req, res) => {
  res.status(201).json({ success: true, data: await formService.create(req.body) });
};

const update = async (req, res) => {
  res.json({ success: true, data: await formService.update(req.params.id, req.body) });
};

const remove = async (req, res) => {
  await formService.remove(req.params.id);
  res.json({ success: true, message: 'Form deleted successfully' });
};

const submit = async (req, res) => {
  res.status(201).json({ success: true, data: await formService.submit(req.params.id, req.body, req.user) });
};

const listSubmissions = async (req, res) => {
  const { items, meta } = await formService.listSubmissions(req.query);
  res.json({ success: true, data: items, meta });
};

const getSubmission = async (req, res) => {
  res.json({ success: true, data: await formService.getSubmission(req.params.id) });
};

const removeSubmission = async (req, res) => {
  await formService.removeSubmission(req.params.id);
  res.json({ success: true, message: 'Submission deleted successfully' });
};

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
  submit,
  listSubmissions,
  getSubmission,
  removeSubmission,
};
