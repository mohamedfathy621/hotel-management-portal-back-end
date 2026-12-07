const clientFormService = require('../services/clientForm.service');

const list = async (req, res) => {
  res.json({ success: true, data: await clientFormService.listForUser(req.user) });
};

const submit = async (req, res) => {
  const folder = await clientFormService.submit(req.user, req.params.key, req.body);
  res.status(201).json({ success: true, data: folder });
};

module.exports = { list, submit };
