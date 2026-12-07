const Product = require('../models/Product');
const Sale = require('../models/Sale');

function getRange(period) {
  const now = new Date();
  const to = new Date(now);
  let from = new Date(now);

  if (period === 'daily') {
    from.setUTCHours(0, 0, 0, 0);
  } else if (period === 'weekly') {
    from.setUTCHours(0, 0, 0, 0);
    const daysSinceMonday = (from.getUTCDay() + 6) % 7;
    from.setUTCDate(from.getUTCDate() - daysSinceMonday);
  } else {
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }

  return { from, to };
}

async function getSalesReport(request, response, period) {
  const { from, to } = getRange(period);
  const [summary, salesByDay, bestSellingProducts] = await Promise.all([
    Sale.aggregate([
      { $match: { saleDate: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$total' },
          totalSales: { $sum: 1 },
          totalDiscount: { $sum: '$discount' }
        }
      }
    ]),
    Sale.aggregate([
      { $match: { saleDate: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$saleDate', timezone: 'UTC' } },
          revenue: { $sum: '$total' },
          sales: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    Sale.aggregate([
      { $match: { saleDate: { $gte: from, $lte: to } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.productName' },
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' }
        }
      },
      { $sort: { unitsSold: -1 } },
      { $limit: 10 }
    ])
  ]);

  response.json({
    data: {
      period,
      from,
      to,
      totalRevenue: summary[0] ? summary[0].totalRevenue : 0,
      totalSales: summary[0] ? summary[0].totalSales : 0,
      totalDiscount: summary[0] ? summary[0].totalDiscount : 0,
      salesByDay,
      bestSellingProducts
    }
  });
}

async function getInventoryReport(request, response) {
  const [products, totalStock] = await Promise.all([
    Product.find().populate('category', 'name').sort({ stock: 1, name: 1 }),
    Product.aggregate([{ $group: { _id: null, units: { $sum: '$stock' } } }])
  ]);

  response.json({
    data: {
      totalProducts: products.length,
      totalUnits: totalStock[0] ? totalStock[0].units : 0,
      lowStockProducts: products.filter((product) => product.stock <= product.lowStockThreshold),
      products
    }
  });
}

module.exports = { getSalesReport, getInventoryReport };
