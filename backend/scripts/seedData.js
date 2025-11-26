import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Station from '../models/Station.js';
import Request from '../models/Request.js';
import { nanoid } from 'nanoid';

dotenv.config();

const vehicles = [
  {
    type: 'Car',
    model: 'Maruti Swift',
    registrationNumber: 'TN-37-AB-1234',
    fuelType: 'Petrol',
    tankCapacity: 37
  },
  {
    type: 'SUV',
    model: 'Tata Nexon',
    registrationNumber: 'TN-99-CD-5678',
    fuelType: 'Diesel',
    tankCapacity: 44
  }
];

const seedData = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing data
    await User.deleteMany({});
    await Station.deleteMany({});
    await Request.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create Admin User
    const admin = await User.create({
      username: 'admin',
      password: 'admin123',
      role: 'admin',
      profile: {
        fullName: 'Senthil Kumar',
        email: 'admin@fueldelivery.com',
        phone: '+919876543210',
        vehicles: [],
        preferences: {
          notificationsEnabled: true,
          lowFuelWarningThreshold: 20,
          preferredFuelType: 'Petrol',
          preferredPaymentMethod: 'UPI'
        }
      }
    });

    // Create Regular User
    const user = await User.create({
      username: 'user',
      password: 'user123',
      role: 'user',
      profile: {
        fullName: 'Karthikeyan Rajan',
        email: 'karthik@example.com',
        phone: '+919876543211',
        vehicles: vehicles,
        preferences: {
          notificationsEnabled: true,
          lowFuelWarningThreshold: 25,
          preferredFuelType: 'Petrol',
          preferredPaymentMethod: 'UPI'
        }
      }
    });

    console.log('✅ Created users');

    // Create Stations
    const stations = await Station.create([
      {
        name: 'Indian Oil - Gandhipuram',
        location: {
          address: '100 Feet Road, Gandhipuram',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          pincode: '641012',
          latitude: 11.0168,
          longitude: 76.9558
        },
        inventory: {
          Petrol: {
            available: 5000,
            capacity: 10000,
            price: 102.50
          },
          Diesel: {
            available: 8000,
            capacity: 15000,
            price: 89.30
          },
          CNG: {
            available: 2000,
            capacity: 5000,
            price: 75.00
          }
        },
        services: ['Air Pressure', 'Car Wash', 'Restroom', 'ATM', 'Shop'],
        contactInfo: {
          phone: '+914224567890',
          email: 'gandhipuram@indianoil.com',
          manager: 'Rajesh Kumar'
        },
        rating: {
          average: 4.5,
          count: 150
        },
        isActive: true,
        isVerified: true
      },
      {
        name: 'HP Petrol Pump - RS Puram',
        location: {
          address: 'Avinashi Road, RS Puram',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          pincode: '641002',
          latitude: 11.0018,
          longitude: 76.9628
        },
        inventory: {
          Petrol: {
            available: 4500,
            capacity: 10000,
            price: 103.00
          },
          Diesel: {
            available: 7500,
            capacity: 15000,
            price: 89.80
          },
          CNG: {
            available: 1800,
            capacity: 5000,
            price: 76.00
          }
        },
        services: ['Air Pressure', 'Oil Change', 'Tire Service', 'Restroom', 'ATM'],
        contactInfo: {
          phone: '+914224567891',
          email: 'rspuram@hp.com',
          manager: 'Suresh Babu'
        },
        rating: {
          average: 4.2,
          count: 98
        },
        isActive: true,
        isVerified: true
      },
      {
        name: 'Bharat Petroleum - Saibaba Colony',
        location: {
          address: 'Trichy Road, Saibaba Colony',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          pincode: '641011',
          latitude: 11.0234,
          longitude: 76.9567
        },
        inventory: {
          Petrol: {
            available: 6000,
            capacity: 12000,
            price: 102.80
          },
          Diesel: {
            available: 9000,
            capacity: 15000,
            price: 89.50
          },
          CNG: {
            available: 2500,
            capacity: 5000,
            price: 75.50
          }
        },
        services: ['Air Pressure', 'Car Wash', 'Oil Change', 'Restroom', 'Shop'],
        contactInfo: {
          phone: '+914224567892',
          email: 'saibaba@bharatpetroleum.com',
          manager: 'Venkatesh Iyer'
        },
        rating: {
          average: 4.7,
          count: 200
        },
        isActive: true,
        isVerified: true
      },
      {
        name: 'Shell - Peelamedu',
        location: {
          address: 'Avinashi Road, Peelamedu',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          pincode: '641004',
          latitude: 11.0269,
          longitude: 76.9711
        },
        inventory: {
          Petrol: {
            available: 5500,
            capacity: 10000,
            price: 104.00
          },
          Diesel: {
            available: 8500,
            capacity: 15000,
            price: 90.50
          },
          CNG: {
            available: 1500,
            capacity: 5000,
            price: 77.00
          }
        },
        services: ['Air Pressure', 'Car Wash', 'Restroom', 'ATM', 'Shop', 'Tire Service'],
        contactInfo: {
          phone: '+914224567893',
          email: 'peelamedu@shell.com',
          manager: 'Arun Kumar'
        },
        rating: {
          average: 4.6,
          count: 175
        },
        isActive: true,
        isVerified: true
      },
      {
        name: 'Essar Oil - Singanallur',
        location: {
          address: 'Trichy Road, Singanallur',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          pincode: '641005',
          latitude: 11.0098,
          longitude: 77.0244
        },
        inventory: {
          Petrol: {
            available: 4000,
            capacity: 10000,
            price: 102.30
          },
          Diesel: {
            available: 7000,
            capacity: 15000,
            price: 89.00
          },
          CNG: {
            available: 1200,
            capacity: 5000,
            price: 74.50
          }
        },
        services: ['Air Pressure', 'Restroom', 'ATM'],
        contactInfo: {
          phone: '+914224567894',
          email: 'singanallur@essar.com',
          manager: 'Prakash Raj'
        },
        rating: {
          average: 4.0,
          count: 85
        },
        isActive: true,
        isVerified: true
      }
    ]);

    console.log('✅ Created stations');

    // Create Station Users
    const station1Manager = await User.create({
      username: 'station1',
      password: 'station123',
      role: 'station',
      stationId: stations[0]._id,
      profile: {
        fullName: 'Rajesh Kumar',
        email: 'rajesh@indianoil.com',
        phone: '+914224567890',
        vehicles: [],
        preferences: {
          notificationsEnabled: true
        }
      }
    });

    stations[0].managerId = station1Manager._id;
    await stations[0].save();

    console.log('✅ Created station managers');

    // Update user favorites
    user.favorites = [stations[0]._id];
    await user.save();

    console.log('✅ Updated user favorites');

    // Create some sample requests
    const sampleRequests = await Request.create([
      {
        userId: user._id,
        stationId: stations[0]._id,
        vehicleId: user.profile.vehicles[0]._id.toString(),
        fuelType: 'Petrol',
        quantity: 30,
        urgency: 'Medium',
        expectedArrival: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours from now
        paymentMethod: 'UPI',
        totalAmount: 30 * 102.50,
        status: 'Pending',
        notes: 'Please prepare the order in advance'
      },
      {
        userId: user._id,
        stationId: stations[1]._id,
        vehicleId: user.profile.vehicles[1]._id.toString(),
        fuelType: 'Diesel',
        quantity: 40,
        urgency: 'High',
        expectedArrival: new Date(Date.now() + 1 * 60 * 60 * 1000), // 1 hour from now
        paymentMethod: 'Card',
        totalAmount: 40 * 89.80,
        status: 'Approved',
        tracking: {
          approvedAt: new Date()
        }
      }
    ]);

    console.log('✅ Created sample requests');

    console.log('\n========================================');
    console.log('✅ Database seeded successfully!');
    console.log('========================================\n');
    console.log('👤 Admin Credentials:');
    console.log('   Username: admin');
    console.log('   Password: admin123\n');
    console.log('👤 User Credentials:');
    console.log('   Username: user');
    console.log('   Password: user123\n');
    console.log('🏭 Station Credentials:');
    console.log('   Username: station1');
    console.log('   Password: station123\n');
    console.log('📊 Data Summary:');
    console.log(`   Users: ${await User.countDocuments()}`);
    console.log(`   Stations: ${await Station.countDocuments()}`);
    console.log(`   Requests: ${await Request.countDocuments()}\n`);
    console.log('========================================\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Seed error:', error);
    process.exit(1);
  }
};

seedData();
