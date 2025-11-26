import mongoose from 'mongoose';

const requestSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  stationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Station',
    required: true
  },
  vehicleId: {
    type: mongoose.Schema.Types.String,
    required: true
  },
  fuelType: {
    type: String,
    required: true,
    enum: ['Petrol', 'Diesel', 'CNG']
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  urgency: {
    type: String,
    required: true,
    enum: ['Low', 'Medium', 'High', 'Critical'],
    default: 'Medium'
  },
  expectedArrival: {
    type: Date,
    required: true
  },
  paymentMethod: {
    type: String,
    required: true,
    enum: ['UPI', 'Card', 'Cash', 'Wallet']
  },
  status: {
    type: String,
    required: true,
    enum: ['Pending', 'Approved', 'Preparing', 'Ready', 'Fulfilled', 'Rejected', 'Cancelled'],
    default: 'Pending'
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  notes: {
    type: String,
    maxlength: 500
  },
  rejectionReason: {
    type: String,
    maxlength: 500
  },
  tracking: {
    orderedAt: {
      type: Date,
      default: Date.now
    },
    approvedAt: {
      type: Date
    },
    preparingAt: {
      type: Date
    },
    readyAt: {
      type: Date
    },
    fulfilledAt: {
      type: Date
    },
    rejectedAt: {
      type: Date
    },
    cancelledAt: {
      type: Date
    }
  },
  rating: {
    value: {
      type: Number,
      min: 1,
      max: 5
    },
    comment: {
      type: String,
      maxlength: 500
    },
    ratedAt: {
      type: Date
    }
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
requestSchema.index({ userId: 1, createdAt: -1 });
requestSchema.index({ stationId: 1, status: 1 });
requestSchema.index({ status: 1 });
requestSchema.index({ expectedArrival: 1 });

// Update tracking timestamp based on status
requestSchema.pre('save', function(next) {
  const now = new Date();
  
  if (this.isModified('status')) {
    switch (this.status) {
      case 'Approved':
        this.tracking.approvedAt = now;
        break;
      case 'Preparing':
        this.tracking.preparingAt = now;
        break;
      case 'Ready':
        this.tracking.readyAt = now;
        break;
      case 'Fulfilled':
        this.tracking.fulfilledAt = now;
        break;
      case 'Rejected':
        this.tracking.rejectedAt = now;
        break;
      case 'Cancelled':
        this.tracking.cancelledAt = now;
        break;
    }
  }
  
  next();
});

const Request = mongoose.model('Request', requestSchema);

export default Request;
