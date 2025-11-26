# On-Road Fuel Pre-Ordering System - Backend API

Complete backend API server with MongoDB integration for the fuel delivery system.

## 🚀 Quick Start

### Prerequisites

- Node.js (v18 or higher)
- MongoDB (v6.0 or higher) or MongoDB Compass
- npm or yarn

### Installation

1. **Navigate to backend directory:**
   ```bash
   cd backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   
   The `.env` file is already created with default values. Update if needed:
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/fuel-delivery
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   JWT_EXPIRE=7d
   CORS_ORIGIN=http://localhost:3000
   ```

4. **Start MongoDB:**
   
   **Option A: Using MongoDB Service**
   ```bash
   sudo systemctl start mongod
   ```
   
   **Option B: Using MongoDB Compass**
   - Open MongoDB Compass
   - Connect to `mongodb://localhost:27017`
   - The database will be created automatically

5. **Seed the database:**
   ```bash
   npm run seed
   ```
   
   This will create:
   - Admin user (username: `admin`, password: `admin123`)
   - Regular user (username: `user`, password: `user123`)
   - Station manager (username: `station1`, password: `station123`)
   - 5 fuel stations in Coimbatore
   - Sample fuel requests

6. **Start the server:**
   
   **Development mode (with auto-reload):**
   ```bash
   npm run dev
   ```
   
   **Production mode:**
   ```bash
   npm start
   ```

7. **Verify the server is running:**
   
   Open browser or use curl:
   ```bash
   curl http://localhost:5000/health
   ```

## 📁 Project Structure

```
backend/
├── config/
│   └── database.js          # MongoDB connection
├── models/
│   ├── User.js              # User model with auth
│   ├── Station.js           # Fuel station model
│   ├── Request.js           # Fuel request/order model
│   └── Notification.js      # Notification model
├── routes/
│   ├── authRoutes.js        # Authentication endpoints
│   ├── userRoutes.js        # User management
│   ├── stationRoutes.js     # Station operations
│   ├── requestRoutes.js     # Request/order handling
│   ├── notificationRoutes.js # Notifications
│   ├── analyticsRoutes.js   # Analytics & reports
│   └── vehicleRoutes.js     # Vehicle management
├── middleware/
│   ├── authMiddleware.js    # JWT authentication
│   ├── errorMiddleware.js   # Error handling
│   └── rateLimiter.js       # Rate limiting
├── utils/
│   └── whatsapp.js          # WhatsApp notifications
├── scripts/
│   └── seedData.js          # Database seeding
├── server.js                # Main server file
├── .env                     # Environment variables
└── package.json             # Dependencies
```

## 🔐 API Endpoints

### Base URL: `http://localhost:5000/api`

### Authentication (`/api/auth`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/register` | Register new user | No |
| POST | `/login` | Login user | No |
| GET | `/me` | Get current user | Yes |
| POST | `/logout` | Logout user | Yes |
| PUT | `/change-password` | Change password | Yes |

### Users (`/api/users`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get all users (Admin) | Yes (Admin) |
| GET | `/:id` | Get user by ID | Yes |
| PUT | `/:id` | Update user | Yes |
| PUT | `/:id/toggle-status` | Activate/deactivate user | Yes (Admin) |
| DELETE | `/:id` | Delete user | Yes (Admin) |
| POST | `/:id/favorites/:stationId` | Add to favorites | Yes |
| DELETE | `/:id/favorites/:stationId` | Remove from favorites | Yes |

### Stations (`/api/stations`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get all stations | No |
| GET | `/:id` | Get station by ID | No |
| POST | `/` | Create station | Yes (Admin) |
| PUT | `/:id` | Update station | Yes (Admin/Manager) |
| PUT | `/:id/inventory` | Update inventory | Yes (Station/Admin) |
| POST | `/:id/reviews` | Add review | Yes |
| DELETE | `/:id` | Delete station | Yes (Admin) |

### Requests (`/api/requests`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get all requests | Yes |
| GET | `/:id` | Get request by ID | Yes |
| POST | `/` | Create fuel request | Yes (User) |
| PUT | `/:id/status` | Update request status | Yes (Station/Admin) |
| PUT | `/:id/cancel` | Cancel request | Yes (User) |
| POST | `/:id/rating` | Rate completed request | Yes (User) |

### Notifications (`/api/notifications`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get user notifications | Yes |
| GET | `/unread-count` | Get unread count | Yes |
| PUT | `/:id/read` | Mark as read | Yes |
| PUT | `/mark-all-read` | Mark all as read | Yes |
| DELETE | `/:id` | Delete notification | Yes |

### Vehicles (`/api/vehicles`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/` | Get user vehicles | Yes |
| POST | `/` | Add vehicle | Yes |
| PUT | `/:vehicleId` | Update vehicle | Yes |
| DELETE | `/:vehicleId` | Delete vehicle | Yes |

### Analytics (`/api/analytics`)

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/overview` | System overview | Yes (Admin) |
| GET | `/requests` | Request analytics | Yes (Admin/Station) |
| GET | `/revenue` | Revenue analytics | Yes (Admin/Station) |
| GET | `/stations` | Station performance | Yes (Admin) |
| GET | `/users` | User analytics | Yes (Admin) |

## 📝 Request Examples

### Register User

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "newuser",
    "password": "password123",
    "role": "user",
    "profile": {
      "fullName": "John Doe",
      "email": "john@example.com",
      "phone": "+919876543210"
    }
  }'
```

### Login

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "admin123"
  }'
```

Response:
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": { ... },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

### Create Fuel Request

```bash
curl -X POST http://localhost:5000/api/requests \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "stationId": "STATION_ID",
    "vehicleId": "VEHICLE_ID",
    "fuelType": "Petrol",
    "quantity": 30,
    "urgency": "Medium",
    "expectedArrival": "2024-12-01T14:30:00Z",
    "paymentMethod": "UPI",
    "notes": "Please prepare in advance"
  }'
```

### Get Nearby Stations

```bash
curl "http://localhost:5000/api/stations?latitude=11.0168&longitude=76.9558&maxDistance=50"
```

## 🔒 Authentication

All protected endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer YOUR_JWT_TOKEN
```

Get the token by logging in via `/api/auth/login`.

## 👥 Default Users

After running the seed script, you can login with:

### Admin
- **Username:** `admin`
- **Password:** `admin123`
- **Access:** Full system control

### Regular User
- **Username:** `user`
- **Password:** `user123`
- **Access:** Create orders, manage profile

### Station Manager
- **Username:** `station1`
- **Password:** `station123`
- **Access:** Manage station orders and inventory

## 📊 Database Schema

### Users Collection
- Authentication credentials
- Profile information
- Vehicles
- Preferences
- Favorite stations

### Stations Collection
- Location details
- Fuel inventory (Petrol, Diesel, CNG)
- Operating hours
- Services offered
- Ratings and reviews

### Requests Collection
- User and station references
- Fuel details (type, quantity)
- Order status tracking
- Payment information
- Rating and feedback

### Notifications Collection
- User notifications
- Read/unread status
- Notification type and priority
- Related entities

## 🛠️ Development

### Available Scripts

- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon
- `npm run seed` - Seed database with sample data

### MongoDB Compass

1. Open MongoDB Compass
2. Connect to `mongodb://localhost:27017`
3. Browse the `fuel-delivery` database
4. View and edit collections:
   - users
   - stations
   - requests
   - notifications

## 🔧 Troubleshooting

### MongoDB Connection Error

**Error:** `MongoServerError: connect ECONNREFUSED`

**Solution:**
```bash
# Start MongoDB service
sudo systemctl start mongod

# Check status
sudo systemctl status mongod

# Enable on boot
sudo systemctl enable mongod
```

### Port Already in Use

**Error:** `EADDRINUSE: address already in use :::5000`

**Solution:**
```bash
# Find process using port 5000
lsof -i :5000

# Kill the process
kill -9 PID
```

Or change the PORT in `.env` file.

### JWT Token Error

**Error:** `Not authorized, token failed`

**Solution:**
- Ensure you're sending the token in the Authorization header
- Token format: `Bearer YOUR_TOKEN`
- Check if token has expired (default: 7 days)
- Login again to get a new token

## 🚀 Deployment

### Production Checklist

- [ ] Change JWT_SECRET in .env
- [ ] Update MONGODB_URI for production database
- [ ] Set NODE_ENV=production
- [ ] Configure CORS_ORIGIN for production frontend
- [ ] Enable MongoDB authentication
- [ ] Set up SSL/TLS
- [ ] Configure rate limiting
- [ ] Set up logging and monitoring
- [ ] Configure backup strategy

### Deploy to Cloud

**MongoDB Atlas (Cloud Database):**
1. Create account at mongodb.com/cloud/atlas
2. Create cluster
3. Get connection string
4. Update MONGODB_URI in .env

**Deploy API:**
- Heroku, AWS, Azure, DigitalOcean, etc.
- Ensure Node.js 18+ is available
- Set environment variables
- Run `npm install && npm start`

## 📞 Support

For issues or questions:
1. Check the troubleshooting section
2. Review API documentation
3. Check MongoDB logs: `sudo journalctl -u mongod`
4. Check server logs in console

## 📄 License

MIT License - See LICENSE file for details

---

**Built with ❤️ using Node.js, Express, and MongoDB**
