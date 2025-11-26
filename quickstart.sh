#!/bin/bash

# On-Road Fuel Pre-Ordering System - Quick Start & Verification

clear
echo "╔════════════════════════════════════════════════════════════╗"
echo "║  🚗 On-Road Fuel Pre-Ordering System                      ║"
echo "║  Quick Start & Verification Script                        ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored messages
print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Check prerequisites
echo "🔍 Checking Prerequisites..."
echo ""

# Check Node.js
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v)
    print_success "Node.js installed: $NODE_VERSION"
else
    print_error "Node.js not found! Please install Node.js 18+"
    exit 1
fi

# Check npm
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm -v)
    print_success "npm installed: $NPM_VERSION"
else
    print_error "npm not found!"
    exit 1
fi

# Check MongoDB
if command -v mongod &> /dev/null; then
    MONGO_VERSION=$(mongod --version | head -1)
    print_success "MongoDB installed"
else
    print_warning "MongoDB not found. Please install MongoDB 6.0+"
fi

# Check if MongoDB is running
if systemctl is-active --quiet mongod; then
    print_success "MongoDB is running"
else
    print_warning "MongoDB is not running. Starting it..."
    sudo systemctl start mongod
    sleep 2
    if systemctl is-active --quiet mongod; then
        print_success "MongoDB started successfully"
    else
        print_error "Failed to start MongoDB"
        exit 1
    fi
fi

echo ""
echo "📦 Checking Dependencies..."
echo ""

# Check backend dependencies
if [ -d "backend/node_modules" ]; then
    print_success "Backend dependencies installed"
else
    print_warning "Backend dependencies not found. Installing..."
    cd backend
    npm install
    cd ..
    print_success "Backend dependencies installed"
fi

# Check frontend dependencies
if [ -d "node_modules" ]; then
    print_success "Frontend dependencies installed"
else
    print_warning "Frontend dependencies not found. Installing..."
    npm install
    print_success "Frontend dependencies installed"
fi

echo ""
echo "🗄️  Checking Database..."
echo ""

# Check if database is seeded
if mongo fuel-delivery --quiet --eval "db.users.countDocuments()" &> /dev/null; then
    USER_COUNT=$(mongo fuel-delivery --quiet --eval "db.users.countDocuments()")
    if [ "$USER_COUNT" -gt 0 ]; then
        print_success "Database is seeded ($USER_COUNT users found)"
    else
        print_warning "Database is empty. Seeding..."
        cd backend
        npm run seed
        cd ..
    fi
else
    print_warning "Cannot check database. Will seed on first backend start."
fi

echo ""
echo "✅ All Checks Passed!"
echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║  🚀 Ready to Start!                                        ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo "Choose an option:"
echo ""
echo "1) 🚀 Start both frontend and backend (Recommended)"
echo "2) 🔧 Start backend only"
echo "3) 🎨 Start frontend only"
echo "4) 📊 Check system status"
echo "5) 📖 View documentation"
echo "6) ❌ Exit"
echo ""
read -p "Enter your choice (1-6): " choice

case $choice in
    1)
        echo ""
        print_info "Starting full system..."
        ./start.sh
        ;;
    2)
        echo ""
        print_info "Starting backend only..."
        cd backend
        npm run dev
        ;;
    3)
        echo ""
        print_info "Starting frontend only..."
        npm run dev
        ;;
    4)
        echo ""
        echo "📊 System Status:"
        echo ""
        
        # Check backend
        if lsof -Pi :5000 -sTCP:LISTEN -t >/dev/null ; then
            print_success "Backend: Running on http://localhost:5000"
        else
            print_warning "Backend: Not running"
        fi
        
        # Check frontend
        if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null ; then
            print_success "Frontend: Running on http://localhost:3000"
        else
            print_warning "Frontend: Not running"
        fi
        
        # Check MongoDB
        if systemctl is-active --quiet mongod; then
            print_success "MongoDB: Running"
        else
            print_warning "MongoDB: Not running"
        fi
        
        echo ""
        ;;
    5)
        echo ""
        print_info "Available Documentation:"
        echo ""
        echo "📄 SETUP_GUIDE.md - Complete setup instructions"
        echo "📄 README.md - Project overview"
        echo "📄 backend/README.md - API documentation"
        echo "📄 PROJECT_DOCUMENTATION.txt - Full system documentation"
        echo "📄 FINAL_STATUS.md - Project completion status"
        echo ""
        read -p "Open SETUP_GUIDE.md? (y/n): " open_doc
        if [ "$open_doc" = "y" ]; then
            if command -v xdg-open &> /dev/null; then
                xdg-open SETUP_GUIDE.md
            elif command -v open &> /dev/null; then
                open SETUP_GUIDE.md
            else
                less SETUP_GUIDE.md
            fi
        fi
        ;;
    6)
        echo ""
        print_info "Goodbye! 👋"
        exit 0
        ;;
    *)
        print_error "Invalid choice!"
        exit 1
        ;;
esac
