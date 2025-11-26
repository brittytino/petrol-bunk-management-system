import express from 'express';
import Request from '../models/Request.js';
import User from '../models/User.js';
import Station from '../models/Station.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

// @route   GET /api/analytics/overview
// @desc    Get system overview analytics (Admin only)
// @access  Private/Admin
router.get('/overview', authorize('admin'), async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({ role: 'user' });
    const totalStations = await Station.countDocuments();
    const totalRequests = await Request.countDocuments();
    const activeRequests = await Request.countDocuments({ status: { $in: ['Pending', 'Approved', 'Preparing', 'Ready'] } });
    
    const revenue = await Request.aggregate([
      { $match: { status: 'Fulfilled' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ]);

    const avgRating = await Station.aggregate([
      { $group: { _id: null, avgRating: { $avg: '$rating.average' } } }
    ]);

    res.json({
      success: true,
      data: {
        totalUsers,
        totalStations,
        totalRequests,
        activeRequests,
        totalRevenue: revenue[0]?.total || 0,
        averageRating: avgRating[0]?.avgRating?.toFixed(2) || 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/analytics/requests
// @desc    Get request analytics
// @access  Private/Admin or Station
router.get('/requests', async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'day' } = req.query;
    
    let matchQuery = {};
    
    // Station users see only their station's data
    if (req.user.role === 'station') {
      matchQuery.stationId = req.user.stationId;
    }

    if (startDate && endDate) {
      matchQuery.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Status distribution
    const statusDistribution = await Request.aggregate([
      { $match: matchQuery },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    // Fuel type distribution
    const fuelTypeDistribution = await Request.aggregate([
      { $match: { ...matchQuery, status: 'Fulfilled' } },
      { $group: { _id: '$fuelType', count: { $sum: 1 }, totalQuantity: { $sum: '$quantity' } } }
    ]);

    // Revenue by payment method
    const paymentMethodRevenue = await Request.aggregate([
      { $match: { ...matchQuery, status: 'Fulfilled' } },
      { $group: { _id: '$paymentMethod', revenue: { $sum: '$totalAmount' }, count: { $sum: 1 } } }
    ]);

    res.json({
      success: true,
      data: {
        statusDistribution,
        fuelTypeDistribution,
        paymentMethodRevenue
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/analytics/revenue
// @desc    Get revenue analytics
// @access  Private/Admin or Station
router.get('/revenue', async (req, res) => {
  try {
    const { period = 'month' } = req.query;
    
    let matchQuery = { status: 'Fulfilled' };
    
    if (req.user.role === 'station') {
      matchQuery.stationId = req.user.stationId;
    }

    // Get date range
    const now = new Date();
    let startDate;
    
    switch (period) {
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'year':
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    matchQuery.createdAt = { $gte: startDate };

    const revenueData = await Request.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: {
            $dateToString: {
              format: period === 'year' ? '%Y-%m' : '%Y-%m-%d',
              date: '$createdAt'
            }
          },
          revenue: { $sum: '$totalAmount' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const totalRevenue = revenueData.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrders = revenueData.reduce((sum, item) => sum + item.orders, 0);

    res.json({
      success: true,
      data: {
        revenueData,
        totalRevenue,
        totalOrders,
        averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/analytics/stations
// @desc    Get station performance analytics
// @access  Private/Admin
router.get('/stations', authorize('admin'), async (req, res) => {
  try {
    const stationPerformance = await Request.aggregate([
      { $match: { status: 'Fulfilled' } },
      {
        $group: {
          _id: '$stationId',
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$totalAmount' },
          avgOrderValue: { $avg: '$totalAmount' }
        }
      },
      {
        $lookup: {
          from: 'stations',
          localField: '_id',
          foreignField: '_id',
          as: 'station'
        }
      },
      { $unwind: '$station' },
      {
        $project: {
          stationName: '$station.name',
          totalOrders: 1,
          totalRevenue: 1,
          avgOrderValue: 1,
          rating: '$station.rating.average'
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: stationPerformance
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/analytics/users
// @desc    Get user analytics
// @access  Private/Admin
router.get('/users', authorize('admin'), async (req, res) => {
  try {
    const userStats = await User.aggregate([
      { $match: { role: 'user' } },
      {
        $group: {
          _id: '$isActive',
          count: { $sum: 1 }
        }
      }
    ]);

    const topUsers = await Request.aggregate([
      { $match: { status: 'Fulfilled' } },
      {
        $group: {
          _id: '$userId',
          totalOrders: { $sum: 1 },
          totalSpent: { $sum: '$totalAmount' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      {
        $project: {
          userName: '$user.profile.fullName',
          email: '$user.profile.email',
          totalOrders: 1,
          totalSpent: 1
        }
      },
      { $sort: { totalSpent: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      data: {
        userStats,
        topUsers
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
