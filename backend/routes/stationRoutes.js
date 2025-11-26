import express from 'express';
import Station from '../models/Station.js';
import { protect, authorize, optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// @route   GET /api/stations
// @desc    Get all stations
// @access  Public
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      fuelType,
      isActive,
      minRating,
      city,
      latitude,
      longitude,
      maxDistance = 50
    } = req.query;

    const query = {};
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { 'location.address': { $regex: search, $options: 'i' } },
        { 'location.city': { $regex: search, $options: 'i' } }
      ];
    }
    
    if (isActive !== undefined) query.isActive = isActive === 'true';
    if (city) query['location.city'] = city;
    if (minRating) query['rating.average'] = { $gte: parseFloat(minRating) };
    
    // Check fuel availability
    if (fuelType) {
      query[`inventory.${fuelType}.available`] = { $gt: 0 };
    }

    let stations = await Station.find(query)
      .select('-reviews')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ 'rating.average': -1, createdAt: -1 });

    // Calculate distance if coordinates provided
    if (latitude && longitude) {
      stations = stations.map(station => {
        const distance = calculateDistance(
          parseFloat(latitude),
          parseFloat(longitude),
          station.location.latitude,
          station.location.longitude
        );
        return {
          ...station.toObject(),
          distance: parseFloat(distance.toFixed(2))
        };
      }).filter(station => station.distance <= parseFloat(maxDistance))
        .sort((a, b) => a.distance - b.distance);
    }

    const count = await Station.countDocuments(query);

    res.json({
      success: true,
      data: {
        stations,
        totalPages: Math.ceil(count / limit),
        currentPage: parseInt(page),
        total: count
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/stations/:id
// @desc    Get station by ID
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const station = await Station.findById(req.params.id)
      .populate('reviews.userId', 'profile.fullName profile.avatar')
      .populate('managerId', 'profile.fullName profile.email profile.phone');

    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    res.json({ success: true, data: station });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/stations
// @desc    Create new station (Admin only)
// @access  Private/Admin
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const station = await Station.create(req.body);
    res.status(201).json({
      success: true,
      data: station,
      message: 'Station created successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/stations/:id
// @desc    Update station
// @access  Private/Admin or Station Manager
router.put('/:id', protect, async (req, res) => {
  try {
    const station = await Station.findById(req.params.id);
    
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    // Check authorization
    const isAdmin = req.user.role === 'admin';
    const isManager = station.managerId && station.managerId.toString() === req.user._id.toString();
    
    if (!isAdmin && !isManager) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const updatedStation = await Station.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      data: updatedStation,
      message: 'Station updated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/stations/:id/inventory
// @desc    Update station inventory
// @access  Private/Station or Admin
router.put('/:id/inventory', protect, async (req, res) => {
  try {
    const station = await Station.findById(req.params.id);
    
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    const isAuthorized = req.user.role === 'admin' || 
                        req.user.role === 'station' && req.user.stationId?.toString() === req.params.id;
    
    if (!isAuthorized) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const { fuelType, available, price } = req.body;
    
    if (station.inventory[fuelType]) {
      if (available !== undefined) {
        station.inventory[fuelType].available = available;
      }
      if (price !== undefined) {
        station.inventory[fuelType].price = price;
      }
      station.inventory[fuelType].lastUpdated = new Date();
    }

    await station.save();

    res.json({
      success: true,
      data: station.inventory,
      message: 'Inventory updated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/stations/:id/reviews
// @desc    Add review to station
// @access  Private
router.post('/:id/reviews', protect, async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const station = await Station.findById(req.params.id);
    
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    // Check if user already reviewed
    const alreadyReviewed = station.reviews.find(
      review => review.userId.toString() === req.user._id.toString()
    );

    if (alreadyReviewed) {
      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this station'
      });
    }

    const review = {
      userId: req.user._id,
      rating,
      comment
    };

    station.reviews.push(review);
    station.updateRating();
    await station.save();

    res.status(201).json({
      success: true,
      data: station.reviews,
      message: 'Review added successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/stations/:id
// @desc    Delete station (Admin only)
// @access  Private/Admin
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const station = await Station.findById(req.params.id);
    
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    await station.deleteOne();
    res.json({ success: true, message: 'Station deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Helper function to calculate distance between two coordinates (Haversine formula)
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(degrees) {
  return degrees * (Math.PI / 180);
}

export default router;
