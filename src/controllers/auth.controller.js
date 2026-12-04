const authService = require('../services/auth.service');

const login = async (req, res) => {
  const result = await authService.login(req.body);
  res.json({ success: true, data: result });
};

const refresh = async (req, res) => {
  const result = await authService.refresh(req.body);
  res.json({ success: true, data: result });
};

const logout = async (req, res) => {
  await authService.logout(req.body);
  res.json({ success: true, message: 'Logged out successfully' });
};

const me = async (req, res) => {
  res.json({ success: true, data: req.user });
};

module.exports = { login, refresh, logout, me };
