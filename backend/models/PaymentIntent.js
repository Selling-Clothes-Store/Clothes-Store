const mongoose = require('mongoose');

const paymentItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    size: { type: String, enum: ['S', 'M', 'L', 'XL', 'XXL'], required: true },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const paymentIntentSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    items: { type: [paymentItemSchema], required: true, validate: (items) => items.length > 0 },
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['USD'], required: true },
    qr: { type: String, required: true },
    md5: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'paid', 'expired', 'failed'], default: 'pending' },
    expiresAt: { type: Date, required: true },
    sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null }
  },
  { timestamps: true }
);

paymentIntentSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model('PaymentIntent', paymentIntentSchema);
