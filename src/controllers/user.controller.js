const userService = require('../services/user.service');

const register = async (req, res) => {
  const user = await userService.register(req.body, req.user);
  res.status(201).json({ success: true, data: user });
};

const getById = async (req, res) => {
  const user = await userService.getById(req.params.id);
  res.json({ success: true, data: user });
};

const activate = async (req, res) => {
  const user = await userService.activate(req.params.id, req.user);
  res.json({ success: true, data: user });
};

const deactivate = async (req, res) => {
  const user = await userService.deactivate(req.params.id, req.user);
  res.json({ success: true, data: user });
};

module.exports = { register, getById, activate, deactivate };
