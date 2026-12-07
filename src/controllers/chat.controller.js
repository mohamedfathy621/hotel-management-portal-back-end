const chatService = require('../services/chat.service');

const start = async (req, res) => {
  const conversations = await chatService.start(req.user, req.body);
  res.status(201).json({ success: true, data: conversations });
};

const list = async (req, res) => {
  const { items, meta } = await chatService.listConversations(req.user, req.query);
  res.json({ success: true, data: items, meta });
};

const listMessages = async (req, res) => {
  const { items, meta } = await chatService.listMessages(req.user, req.params.id, req.query);
  res.json({ success: true, data: items, meta });
};

const send = async (req, res) => {
  const message = await chatService.send(req.user, req.params.id, req.body);
  res.status(201).json({ success: true, data: message });
};

module.exports = { start, list, listMessages, send };
