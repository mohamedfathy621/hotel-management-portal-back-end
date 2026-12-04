// Converts { page, limit } into Prisma skip/take and builds the response meta.
const toPrismaPagination = ({ page = 1, limit = 20 } = {}) => ({
  skip: (page - 1) * limit,
  take: limit,
});

const buildMeta = ({ page = 1, limit = 20 } = {}, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

module.exports = { toPrismaPagination, buildMeta };
