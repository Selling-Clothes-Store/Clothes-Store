require('dotenv').config();

const mongoose = require('mongoose');
const connectToDatabase = require('./config/db');
const Category = require('./models/Category');
const Customer = require('./models/Customer');
const Product = require('./models/Product');
const Sale = require('./models/Sale');
const User = require('./models/User');

const categoryData = [
  { name: 'T-Shirts', description: 'Everyday tees and tops.' },
  { name: 'Shirts', description: 'Casual and formal shirts.' },
  { name: 'Pants & Jeans', description: 'Trousers, pants, and denim.' },
  { name: 'Dresses', description: 'Dresses for work and occasions.' },
  { name: 'Jackets & Hoodies', description: 'Outerwear for every season.' },
  { name: 'Accessories', description: 'Finishing touches and accessories.' }
];

const productData = [
  ['Classic Cotton T-Shirt', 'T-Shirts', 15, 32, ['S', 'M', 'L', 'XL'], ['White', 'Black']],
  ['Graphic Print T-Shirt', 'T-Shirts', 19, 24, ['S', 'M', 'L', 'XL'], ['Blue']],
  ['Oxford Button-Down Shirt', 'Shirts', 35, 18, ['M', 'L', 'XL', 'XXL'], ['White']],
  ['Relaxed Linen Shirt', 'Shirts', 39, 14, ['S', 'M', 'L', 'XL'], ['Beige']],
  ['Straight Fit Jeans', 'Pants & Jeans', 55, 20, ['S', 'M', 'L', 'XL', 'XXL'], ['Blue']],
  ['Everyday Chino Pants', 'Pants & Jeans', 45, 16, ['S', 'M', 'L', 'XL'], ['Black']],
  ['Floral Summer Dress', 'Dresses', 49, 12, ['S', 'M', 'L'], ['Pink']],
  ['Classic Midi Dress', 'Dresses', 62, 9, ['S', 'M', 'L', 'XL'], ['Black']],
  ['Denim Jacket', 'Jackets & Hoodies', 75, 8, ['M', 'L', 'XL'], ['Blue']],
  ['Fleece Pullover Hoodie', 'Jackets & Hoodies', 58, 15, ['S', 'M', 'L', 'XL', 'XXL'], ['Gray']]
];

const customerData = [
  ['Sokha Chan', '012345678', 'sokha@example.com', 'Phnom Penh'],
  ['Dara Kim', '012345679', 'dara@example.com', 'Siem Reap'],
  ['Vanna Heng', '012345680', 'vanna@example.com', 'Phnom Penh'],
  ['Dalin Chhoeurn', '012345681', 'dalin@example.com', 'Battambang'],
  ['Srey Nich', '012345682', 'srey@example.com', 'Kampot']
];

async function seedAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL, and an ADMIN_PASSWORD of at least 8 characters in backend/.env.');
  }

  const email = ADMIN_EMAIL.toLowerCase().trim();
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({
      name: ADMIN_NAME,
      email,
      password: ADMIN_PASSWORD,
      role: 'admin'
    });
    console.log(`Created admin account: ${admin.email}`);
  } else {
    console.log(`Admin account already exists: ${admin.email}`);
  }
}

async function seedStoreData() {
  const categoriesByName = new Map();
  for (const data of categoryData) {
    const category = await Category.findOneAndUpdate(
      { name: data.name },
      { $setOnInsert: data },
      { upsert: true, new: true, runValidators: true }
    );
    categoriesByName.set(category.name, category);
  }

  const productsByName = new Map();
  for (const [name, categoryName, price, stock, sizes, colors] of productData) {
    const product = await Product.findOneAndUpdate(
      { name },
      {
        $setOnInsert: {
          name,
          category: categoriesByName.get(categoryName)._id,
          description: `${name}, made for comfortable everyday wear.`,
          price,
          sizes,
          colors,
          stock,
          lowStockThreshold: 5
        }
      },
      { upsert: true, new: true, runValidators: true }
    );
    productsByName.set(name, product);
  }

  const customers = [];
  for (const [name, phone, email, address] of customerData) {
    const customer = await Customer.findOneAndUpdate(
      { email },
      { $setOnInsert: { name, phone, email, address } },
      { upsert: true, new: true, runValidators: true }
    );
    customers.push(customer);
  }

  if (await Sale.countDocuments() === 0) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const demoPurchases = [
          { customer: customers[0], product: productsByName.get('Classic Cotton T-Shirt'), size: 'M', quantity: 2 },
          { customer: customers[1], product: productsByName.get('Straight Fit Jeans'), size: 'L', quantity: 1 }
        ];

        for (const purchase of demoPurchases) {
          const updated = await Product.findOneAndUpdate(
            { _id: purchase.product._id, stock: { $gte: purchase.quantity } },
            { $inc: { stock: -purchase.quantity } },
            { new: true, session, runValidators: true }
          );
          if (!updated) {
            throw new Error(`Not enough stock to create a sample sale for ${purchase.product.name}.`);
          }

          const subtotal = purchase.product.price * purchase.quantity;
          await Sale.create(
            [{
              customer: purchase.customer._id,
              items: [{
                product: purchase.product._id,
                productName: purchase.product.name,
                size: purchase.size,
                quantity: purchase.quantity,
                unitPrice: purchase.product.price,
                lineTotal: subtotal
              }],
              subtotal,
              discount: 0,
              total: subtotal
            }],
            { session }
          );
        }
      });
      console.log('Created two sample sales.');
    } finally {
      await session.endSession();
    }
  } else {
    console.log('Existing sales found; left sales data unchanged.');
  }
}

async function runSeed() {
  try {
    await connectToDatabase();
    await seedAdmin();
    await seedStoreData();
    console.log('Seed completed.');
  } catch (error) {
    console.error(`Seed failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

runSeed();
