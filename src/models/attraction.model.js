const prisma = require('../config/prisma');

const attractionInclude = { branch: { select: { id: true, name: true, location: true } } };

const AttractionModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.attraction.findMany({ where, skip, take, orderBy: { name: 'asc' }, include: attractionInclude }),

  count: (where, db = prisma) => db.attraction.count({ where }),

  findById: (id, db = prisma) => db.attraction.findUnique({ where: { id }, include: attractionInclude }),

  create: (data, db = prisma) => db.attraction.create({ data, include: attractionInclude }),

  update: (id, data, db = prisma) =>
    db.attraction.update({ where: { id }, data, include: attractionInclude }),

  delete: (id, db = prisma) => db.attraction.delete({ where: { id } }),
};

module.exports = AttractionModel;
