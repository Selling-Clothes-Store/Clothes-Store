const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Sale = require('../models/Sale');

async function getStats(request, response) {
  const [revenueResult, totalProducts, totalCustomers, totalOrders, lowStockCount, dailySales] =
    await Promise.all([
      Sale.aggregate([{ $group: { _id: null, total: { $sum: '$total' } } }]),
      Product.countDocuments(),
      Customer.countDocuments(),
      Sale.countDocuments(),
      Product.countDocuments({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } }),
      Sale.aggregate([
        { $match: { saleDate: { $gte: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000) } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$saleDate', timezone: 'UTC' } },
            revenue: { $sum: '$total' },
            sales: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ])
    ]);

  const dailyByDate = new Map(dailySales.map((day) => [day._id, day]));
  const salesOverview = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - 6 + index);
    const key = date.toISOString().slice(0, 10);
    const day = dailyByDate.get(key);
    return { date: key, revenue: day ? day.revenue : 0, sales: day ? day.sales : 0 };
  });

  response.json({
    data: {
      totalRevenue: revenueResult[0] ? revenueResult[0].total : 0,
      totalProducts,
      totalCustomers,
      totalOrders,
      lowStockCount,
      salesOverview
    }
  });
}

async function getRecentSales(request, response) {
  const sales = await Sale.find()
    .populate('customer', 'name')
    .sort({ saleDate: -1 })
    .limit(10);
  response.json({ data: sales });
}

async function getTopProducts(request, response) {
  const products = await Sale.aggregate([
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.product',
        name: { $first: '$items.productName' },
        unitsSold: { $sum: '$items.quantity' },
        revenue: { $sum: '$items.lineTotal' }
      }
    },
    { $sort: { unitsSold: -1, revenue: -1 } },
    { $limit: 5 }
  ]);
  response.json({ data: products });
}

module.exports = { getStats, getRecentSales, getTopProducts };
