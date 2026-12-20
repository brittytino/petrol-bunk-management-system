# 🚗 On-Road Fuel Pre-Ordering System

A complete, production-ready fuel pre-ordering platform that allows travelers to pre-order fuel in advance, eliminating long queues and ensuring fuel availability during long-distance travel.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/React-18.3-blue.svg)
![Node](https://img.shields.io/badge/Node-18+-green.svg)
![MongoDB](https://img.shields.io/badge/MongoDB-6.0-green.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue.svg)

## ✨ Features

### 🎯 For Users
- 📝 User registration and secure authentication
- 🚙 Multi-vehicle management
- 🗺️ Browse nearby fuel stations with distance calculation
- ⛽ Pre-order fuel with quantity and urgency selection
- 📊 Real-time order tracking
- 💳 Multiple payment methods (UPI, Card, Cash, Wallet)
- 📜 Order history and re-ordering
- ⭐ Rate and review stations
- ❤️ Favorite stations
- 📱 WhatsApp notifications

### 🏭 For Fuel Stations
- 📊 Real-time order dashboard
- 📦 Inventory management (Petrol, Diesel, CNG)
- ✅ Order approval/rejection workflow
- 💰 Revenue analytics
- ⭐ Customer feedback viewing

### 👨‍💼 For Administrators
- 📈 Complete system overview
- 👥 User management
- 🏪 Station management
- 📊 System analytics and reports
- 📉 Performance metrics

## 🛠️ Technology Stack

### Frontend
- **React 18** with TypeScript
- **Vite** - Lightning fast build tool
- **Tailwind CSS** + Shadcn/UI - Modern, elegant UI
- **React Router v6** - Client-side routing
- **Axios** - HTTP client
- **Chart.js** - Data visualization
- **React Hot Toast** - Notifications

### Backend
- **Node.js** + **Express.js**
- **MongoDB** - Database
- **JWT** - Authentication
- **bcrypt** - Password hashing
- **Helmet** - Security
- **Rate Limiting** - API protection

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- MongoDB 6.0+
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/brittytino/fuel-preordering-platform.git
   cd On-road-Fuel
   ```

2. **Setup Backend**
   ```bash
   cd backend
   npm install
   
   # Start MongoDB
   sudo systemctl start mongod
   
   # Seed database
   npm run seed
   
   # Start server
   npm run dev
   ```

3. **Setup Frontend** (in new terminal)
   ```bash
   cd On-road-Fuel
   npm install
   npm run dev
   ```

4. **Access Application**
   ```
   Frontend: http://localhost:3000
   Backend:  http://localhost:5000
   ```

### 🔐 Default Credentials

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin123` |
| User | `user` | `user123` |
| Station | `station1` | `station123` |

## 📖 Documentation

- **[Complete Setup Guide](SETUP_GUIDE.md)** - Detailed installation and configuration
- **[Backend API Documentation](backend/README.md)** - API endpoints and usage
- **[Project Documentation](PROJECT_DOCUMENTATION.txt)** - Full system documentation

## 🎨 Screenshots

### User Dashboard
Clean, modern interface for browsing stations and creating orders.

### Station Management
Real-time order management and inventory tracking.

### Admin Analytics
Comprehensive analytics and system monitoring.

## 🗂️ Project Structure

```
On-road-Fuel/
├── backend/              # Backend API
│   ├── config/          # Database configuration
│   ├── models/          # MongoDB models
│   ├── routes/          # API routes
│   ├── middleware/      # Auth & error handling
│   └── server.js        # Main server file
├── src/                 # Frontend source
│   ├── components/      # React components
│   ├── contexts/        # State management
│   ├── pages/           # Page components
│   └── App.tsx          # Main app
├── public/              # Static assets
└── package.json         # Dependencies
```

## 🧪 Testing

### Test User Flow
1. Login as user (`user` / `user123`)
2. Browse fuel stations
3. Create a fuel request
4. Track order status

### Test Station Flow
1. Login as station (`station1` / `station123`)
2. View pending orders
3. Approve/reject orders
4. Update inventory

### Test Admin Flow
1. Login as admin (`admin` / `admin123`)
2. View system overview
3. Manage users and stations
4. View analytics

## 🔧 Configuration

### Frontend Environment Variables
```env
VITE_API_URL=http://localhost:5000/api
VITE_WHATSAPP_PHONE=919786350537
```

### Backend Environment Variables
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/fuel-delivery
JWT_SECRET=your-secret-key
JWT_EXPIRE=7d
CORS_ORIGIN=http://localhost:3000
```

## 📊 API Endpoints

### Authentication
- `POST /api/auth/register` - Register user
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Stations
- `GET /api/stations` - Get all stations
- `GET /api/stations/:id` - Get station details
- `PUT /api/stations/:id/inventory` - Update inventory

### Requests
- `POST /api/requests` - Create fuel request
- `GET /api/requests` - Get user requests
- `PUT /api/requests/:id/status` - Update status

[See full API documentation](backend/README.md)

## 🐛 Troubleshooting

### MongoDB Connection Error
```bash
# Start MongoDB
sudo systemctl start mongod
sudo systemctl status mongod
```

### Port Already in Use
```bash
# Kill process on port
lsof -i :5000
kill -9 PID
```

### Empty Database
```bash
cd backend
npm run seed
```

[See complete troubleshooting guide](SETUP_GUIDE.md#-common-issues--solutions)

## 🚀 Deployment

### Frontend
- Vercel (Recommended)
- Netlify
- GitHub Pages

### Backend
- Heroku
- AWS EC2
- DigitalOcean

### Database
- MongoDB Atlas (Cloud)
- Self-hosted MongoDB

## 🎯 Roadmap

- [ ] Mobile app (React Native)
- [ ] Real-time GPS tracking
- [ ] Payment gateway integration (Razorpay/Stripe)
- [ ] Push notifications
- [ ] Advanced analytics
- [ ] AI-based route optimization
- [ ] Electric vehicle charging support

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👨‍💻 Author

**Britty Tino**
- GitHub: [@brittytino](https://github.com/brittytino)

## 🙏 Acknowledgments

- React Team for the amazing framework
- Shadcn for the beautiful UI components
- MongoDB for the flexible database
- All contributors and users

## 📞 Support

For support, email support@fueldelivery.com or create an issue on GitHub.

---

**Made with ❤️ for travelers everywhere**

⭐ Star this repo if you find it helpful!
