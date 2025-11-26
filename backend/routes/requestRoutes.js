import express from 'express';
import Request from '../models/Request.js';
import Station from '../models/Station.js';
import Notification from '../models/Notification.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { sendWhatsAppNotification } from '../utils/whatsapp.js';

const router = express.Router();

router.use(protect);

// @route   GET /api/requests
// @desc    Get all requests (filtered by role)
// @access  Private
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, status, stationId, userId } = req.query;
    
    let query = {};
    
    // Filter based on user role
    if (req.user.role === 'user') {
      query.userId = req.user._id;
    } else if (req.user.role === 'station') {
      query.stationId = req.user.stationId;
    }
    
    // Admin can filter by userId or stationId
    if (req.user.role === 'admin') {
      if (userId) query.userId = userId;
      if (stationId) query.stationId = stationId;
    }
    
    if (status) query.status = status;

    const requests = await Request.find(query)
      .populate('userId', 'profile.fullName profile.phone profile.email')
      .populate('stationId', 'name location contactInfo')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const count = await Request.countDocuments(query);

    res.json({
      success: true,
      data: {
        requests,
        totalPages: Math.ceil(count / limit),
        currentPage: parseInt(page),
        total: count
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   GET /api/requests/:id
// @desc    Get request by ID
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const request = await Request.findById(req.params.id)
      .populate('userId', 'profile')
      .populate('stationId');

    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    // Authorization check
    const isOwner = request.userId._id.toString() === req.user._id.toString();
    const isStationManager = req.user.stationId?.toString() === request.stationId._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isStationManager && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.json({ success: true, data: request });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/requests
// @desc    Create new fuel request
// @access  Private/User
router.post('/', authorize('user'), async (req, res) => {
  try {
    const { stationId, vehicleId, fuelType, quantity, urgency, expectedArrival, paymentMethod, notes } = req.body;

    // Get station to calculate total amount
    const station = await Station.findById(stationId);
    
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }

    if (!station.isActive) {
      return res.status(400).json({ success: false, message: 'Station is not active' });
    }

    // Check fuel availability
    const fuelInventory = station.inventory[fuelType];
    if (!fuelInventory || fuelInventory.available < quantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient ${fuelType} available. Only ${fuelInventory?.available || 0} liters in stock.`
      });
    }

    // Calculate total amount
    const totalAmount = quantity * fuelInventory.price;

    // Create request
    const request = await Request.create({
      userId: req.user._id,
      stationId,
      vehicleId,
      fuelType,
      quantity,
      urgency,
      expectedArrival,
      paymentMethod,
      notes,
      totalAmount,
      status: 'Pending'
    });

    // Populate for response
    await request.populate('userId', 'profile');
    await request.populate('stationId', 'name location contactInfo');

    // Create notification for user
    await Notification.create({
      userId: req.user._id,
      type: 'order_confirmed',
      title: 'Order Confirmed',
      message: `Your fuel request for ${quantity}L of ${fuelType} has been placed at ${station.name}`,
      relatedId: request._id,
      relatedModel: 'Request'
    });

    // Send WhatsApp notification
    await sendWhatsAppNotification(
      req.user.profile.phone,
      `✅ Order Confirmed!\n\nYour fuel request has been placed:\n📍 ${station.name}\n⛽ ${quantity}L ${fuelType}\n💰 ₹${totalAmount}\n⏰ Expected: ${new Date(expectedArrival).toLocaleString()}\n\nOrder ID: ${request._id}`
    );

    res.status(201).json({
      success: true,
      data: request,
      message: 'Fuel request created successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/requests/:id/status
// @desc    Update request status
// @access  Private/Station or Admin
router.put('/:id/status', async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;
    const request = await Request.findById(req.params.id)
      .populate('userId', 'profile')
      .populate('stationId', 'name');

    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    // Authorization
    const isStationManager = req.user.stationId?.toString() === request.stationId._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isStationManager && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Update status
    request.status = status;
    if (rejectionReason) request.rejectionReason = rejectionReason;
    await request.save();

    // Create notifications based on status
    let notificationType, notificationMessage;
    
    switch (status) {
      case 'Approved':
        notificationType = 'order_approved';
        notificationMessage = `Your order has been approved by ${request.stationId.name}`;
        break;
      case 'Preparing':
        notificationType = 'order_preparing';
        notificationMessage = `Your order is being prepared at ${request.stationId.name}`;
        break;
      case 'Ready':
        notificationType = 'order_ready';
        notificationMessage = `Your order is ready for pickup at ${request.stationId.name}`;
        break;
      case 'Fulfilled':
        notificationType = 'order_completed';
        notificationMessage = `Your order has been completed. Thank you!`;
        break;
      case 'Rejected':
        notificationType = 'order_rejected';
        notificationMessage = `Your order was rejected. Reason: ${rejectionReason || 'Not specified'}`;
        break;
    }

    if (notificationType) {
      await Notification.create({
        userId: request.userId._id,
        type: notificationType,
        title: `Order ${status}`,
        message: notificationMessage,
        relatedId: request._id,
        relatedModel: 'Request',
        priority: status === 'Ready' ? 'high' : 'medium'
      });

      // Send WhatsApp notification
      await sendWhatsAppNotification(
        request.userId.profile.phone,
        `🔔 Order Update\n\n${notificationMessage}\n\n📍 ${request.stationId.name}\n⛽ ${request.quantity}L ${request.fuelType}\n💰 ₹${request.totalAmount}\n\nOrder ID: ${request._id}`
      );
    }

    res.json({
      success: true,
      data: request,
      message: `Request status updated to ${status}`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/requests/:id/cancel
// @desc    Cancel request (User only, before approval)
// @access  Private/User
router.put('/:id/cancel', authorize('user'), async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);

    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    // Check ownership
    if (request.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Can only cancel pending requests
    if (request.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Can only cancel pending requests'
      });
    }

    request.status = 'Cancelled';
    await request.save();

    res.json({
      success: true,
      data: request,
      message: 'Request cancelled successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/requests/:id/rating
// @desc    Rate completed request
// @access  Private/User
router.post('/:id/rating', authorize('user'), async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const request = await Request.findById(req.params.id);

    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    // Check ownership
    if (request.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Can only rate fulfilled requests
    if (request.status !== 'Fulfilled') {
      return res.status(400).json({
        success: false,
        message: 'Can only rate fulfilled orders'
      });
    }

    // Check if already rated
    if (request.rating.value) {
      return res.status(400).json({
        success: false,
        message: 'Order already rated'
      });
    }

    request.rating = {
      value: rating,
      comment,
      ratedAt: new Date()
    };
    await request.save();

    // Add review to station
    const station = await Station.findById(request.stationId);
    if (station) {
      station.reviews.push({
        userId: req.user._id,
        rating,
        comment
      });
      station.updateRating();
      await station.save();
    }

    res.json({
      success: true,
      data: request.rating,
      message: 'Rating submitted successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
