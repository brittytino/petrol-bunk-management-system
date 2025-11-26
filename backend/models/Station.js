import mongoose from 'mongoose';

const fuelTypeSchema = new mongoose.Schema({
  available: {
    type: Number,
    required: true,
    min: 0
  },
  capacity: {
    type: Number,
    required: true,
    min: 0
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const locationSchema = new mongoose.Schema({
  address: {
    type: String,
    required: true
  },
  city: {
    type: String,
    required: true
  },
  state: {
    type: String,
    required: true
  },
  pincode: {
    type: String,
    required: true
  },
  latitude: {
    type: Number,
    required: true,
    min: -90,
    max: 90
  },
  longitude: {
    type: Number,
    required: true,
    min: -180,
    max: 180
  }
}, { _id: false });

const operatingHoursSchema = new mongoose.Schema({
  monday: { type: String, default: '00:00-23:59' },
  tuesday: { type: String, default: '00:00-23:59' },
  wednesday: { type: String, default: '00:00-23:59' },
  thursday: { type: String, default: '00:00-23:59' },
  friday: { type: String, default: '00:00-23:59' },
  saturday: { type: String, default: '00:00-23:59' },
  sunday: { type: String, default: '00:00-23:59' }
}, { _id: false });

const reviewSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  comment: {
    type: String,
    maxlength: 500
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

const stationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Station name is required'],
    trim: true
  },
  location: {
    type: locationSchema,
    required: true
  },
  inventory: {
    Petrol: fuelTypeSchema,
    Diesel: fuelTypeSchema,
    CNG: fuelTypeSchema
  },
  operatingHours: {
    type: operatingHoursSchema,
    default: () => ({})
  },
  services: [{
    type: String,
    enum: ['Air Pressure', 'Car Wash', 'Oil Change', 'Tire Service', 'Restroom', 'ATM', 'Shop']
  }],
  contactInfo: {
    phone: {
      type: String,
      required: true
    },
    email: {
      type: String,
      lowercase: true
    },
    manager: {
      type: String,
      required: true
    }
  },
  rating: {
    average: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    count: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  reviews: [reviewSchema],
  images: [{
    type: String
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  managerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Index for geospatial queries
stationSchema.index({ 'location.latitude': 1, 'location.longitude': 1 });

// Update average rating when review is added
stationSchema.methods.updateRating = function() {
  if (this.reviews.length > 0) {
    const sum = this.reviews.reduce((acc, review) => acc + review.rating, 0);
    this.rating.average = sum / this.reviews.length;
    this.rating.count = this.reviews.length;
  } else {
    this.rating.average = 0;
    this.rating.count = 0;
  }
};

const Station = mongoose.model('Station', stationSchema);

export default Station;
