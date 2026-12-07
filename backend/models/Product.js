const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    price: { type: Number, required: true, min: 0 },
    sizes: {
      type: [{ type: String, enum: ['S', 'M', 'L', 'XL', 'XXL'] }],
      validate: {
        validator: (sizes) => sizes.length > 0 && new Set(sizes).size === sizes.length,
        message: 'Choose at least one size and do not repeat sizes.'
      }
    },
    colors: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: []
    },
    stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
    lowStockThreshold: { type: Number, min: 0, default: 5, validate: Number.isInteger },
    image: { type: String, trim: true, maxlength: 2000, default: '' }
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Product', productSchema);
