const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      default: undefined,
      match: [/^\S+@\S+\.\S+$/, 'Enter a valid email address.'],
      set: (value) => value === '' ? undefined : value
    },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
    wishlist: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
      default: []
    }
  },
  { timestamps: true }
);

customerSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);

module.exports = mongoose.model('Customer', customerSchema);
