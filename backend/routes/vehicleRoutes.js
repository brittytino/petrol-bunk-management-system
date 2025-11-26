import express from 'express';
import User from '../models/User.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

// @route   GET /api/vehicles
// @desc    Get user's vehicles
// @access  Private
router.get('/', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    res.json({
      success: true,
      data: user.profile.vehicles || []
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   POST /api/vehicles
// @desc    Add new vehicle
// @access  Private
router.post('/', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    if (!user.profile.vehicles) {
      user.profile.vehicles = [];
    }
    
    user.profile.vehicles.push(req.body);
    await user.save();

    res.status(201).json({
      success: true,
      data: user.profile.vehicles,
      message: 'Vehicle added successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   PUT /api/vehicles/:vehicleId
// @desc    Update vehicle
// @access  Private
router.put('/:vehicleId', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const vehicle = user.profile.vehicles.id(req.params.vehicleId);
    
    if (!vehicle) {
      return res.status(404).json({ success: false, message: 'Vehicle not found' });
    }

    Object.assign(vehicle, req.body);
    await user.save();

    res.json({
      success: true,
      data: user.profile.vehicles,
      message: 'Vehicle updated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @route   DELETE /api/vehicles/:vehicleId
// @desc    Delete vehicle
// @access  Private
router.delete('/:vehicleId', async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    user.profile.vehicles = user.profile.vehicles.filter(
      v => v._id.toString() !== req.params.vehicleId
    );
    await user.save();

    res.json({
      success: true,
      data: user.profile.vehicles,
      message: 'Vehicle deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
