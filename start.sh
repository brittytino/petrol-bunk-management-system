#!/bin/bash

# On-Road Fuel Pre-Ordering System - Startup Script

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  🚗 On-Road Fuel Pre-Ordering System                      ║"
echo "║  Starting application...                                   ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check if MongoDB is running
echo "📊 Checking MongoDB status..."
if ! systemctl is-active --quiet mongod; then
    echo "⚠️  MongoDB is not running. Attempting to start..."
    sudo systemctl start mongod
    sleep 2
    if systemctl is-active --quiet mongod; then
        echo "✅ MongoDB started successfully"
    else
        echo "❌ Failed to start MongoDB. Please start it manually:"
        echo "   sudo systemctl start mongod"
        exit 1
    fi
else
    echo "✅ MongoDB is already running"
fi

echo ""
echo "🔧 Starting Backend Server..."
cd backend

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing backend dependencies..."
    npm install
fi

# Start backend in background
npm run dev > ../backend.log 2>&1 &
BACKEND_PID=$!
echo "✅ Backend server started (PID: $BACKEND_PID)"
echo "📝 Backend logs: backend.log"

# Wait for backend to start
sleep 3

# Check if backend is running
if ps -p $BACKEND_PID > /dev/null; then
    echo "✅ Backend is running on http://localhost:5000"
else
    echo "❌ Backend failed to start. Check backend.log for errors"
    exit 1
fi

cd ..

echo ""
echo "🎨 Starting Frontend Server..."

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing frontend dependencies..."
    npm install
fi

# Start frontend in background
npm run dev > frontend.log 2>&1 &
FRONTEND_PID=$!
echo "✅ Frontend server started (PID: $FRONTEND_PID)"
echo "📝 Frontend logs: frontend.log"

# Wait for frontend to start
sleep 3

# Check if frontend is running
if ps -p $FRONTEND_PID > /dev/null; then
    echo "✅ Frontend is running on http://localhost:3000"
else
    echo "❌ Frontend failed to start. Check frontend.log for errors"
    kill $BACKEND_PID 2>/dev/null
    exit 1
fi

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║  ✅ Application Started Successfully!                      ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo "📱 Frontend:  http://localhost:3000"
echo "🔌 Backend:   http://localhost:5000"
echo "🗄️  MongoDB:  mongodb://localhost:27017"
echo ""
echo "🔐 Default Credentials:"
echo "   Admin:   admin / admin123"
echo "   User:    user / user123"
echo "   Station: station1 / station123"
echo ""
echo "📊 View logs:"
echo "   Backend:  tail -f backend.log"
echo "   Frontend: tail -f frontend.log"
echo ""
echo "🛑 To stop the servers:"
echo "   kill $BACKEND_PID $FRONTEND_PID"
echo "   or use: ./stop.sh"
echo ""

# Save PIDs to file
echo "$BACKEND_PID" > .backend.pid
echo "$FRONTEND_PID" > .frontend.pid

echo "Press Ctrl+C to view logs, or close this terminal to run in background"
echo ""

# Follow logs
tail -f backend.log frontend.log
