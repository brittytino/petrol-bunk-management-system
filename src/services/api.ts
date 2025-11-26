import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests if available
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle response errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      // Unauthorized - clear token and redirect to login
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error.response?.data || error.message);
  }
);

// Authentication API
export const authAPI = {
  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),
  
  register: (userData: any) =>
    api.post('/auth/register', userData),
  
  getMe: () =>
    api.get('/auth/me'),
  
  logout: () =>
    api.post('/auth/logout'),
  
  changePassword: (currentPassword: string, newPassword: string) =>
    api.put('/auth/change-password', { currentPassword, newPassword }),
};

// Users API
export const usersAPI = {
  getAll: (params?: any) =>
    api.get('/users', { params }),
  
  getById: (id: string) =>
    api.get(`/users/${id}`),
  
  update: (id: string, data: any) =>
    api.put(`/users/${id}`, data),
  
  toggleStatus: (id: string) =>
    api.put(`/users/${id}/toggle-status`),
  
  delete: (id: string) =>
    api.delete(`/users/${id}`),
  
  addFavorite: (userId: string, stationId: string) =>
    api.post(`/users/${userId}/favorites/${stationId}`),
  
  removeFavorite: (userId: string, stationId: string) =>
    api.delete(`/users/${userId}/favorites/${stationId}`),
};

// Stations API
export const stationsAPI = {
  getAll: (params?: any) =>
    api.get('/stations', { params }),
  
  getById: (id: string) =>
    api.get(`/stations/${id}`),
  
  create: (data: any) =>
    api.post('/stations', data),
  
  update: (id: string, data: any) =>
    api.put(`/stations/${id}`, data),
  
  updateInventory: (id: string, data: any) =>
    api.put(`/stations/${id}/inventory`, data),
  
  addReview: (id: string, rating: number, comment: string) =>
    api.post(`/stations/${id}/reviews`, { rating, comment }),
  
  delete: (id: string) =>
    api.delete(`/stations/${id}`),
  
  getNearby: (latitude: number, longitude: number, maxDistance = 50) =>
    api.get('/stations', { params: { latitude, longitude, maxDistance } }),
};

// Requests API
export const requestsAPI = {
  getAll: (params?: any) =>
    api.get('/requests', { params }),
  
  getById: (id: string) =>
    api.get(`/requests/${id}`),
  
  create: (data: any) =>
    api.post('/requests', data),
  
  updateStatus: (id: string, status: string, rejectionReason?: string) =>
    api.put(`/requests/${id}/status`, { status, rejectionReason }),
  
  cancel: (id: string) =>
    api.put(`/requests/${id}/cancel`),
  
  rate: (id: string, rating: number, comment: string) =>
    api.post(`/requests/${id}/rating`, { rating, comment }),
};

// Notifications API
export const notificationsAPI = {
  getAll: (params?: any) =>
    api.get('/notifications', { params }),
  
  getUnreadCount: () =>
    api.get('/notifications/unread-count'),
  
  markAsRead: (id: string) =>
    api.put(`/notifications/${id}/read`),
  
  markAllAsRead: () =>
    api.put('/notifications/mark-all-read'),
  
  delete: (id: string) =>
    api.delete(`/notifications/${id}`),
};

// Vehicles API
export const vehiclesAPI = {
  getAll: () =>
    api.get('/vehicles'),
  
  create: (data: any) =>
    api.post('/vehicles', data),
  
  update: (vehicleId: string, data: any) =>
    api.put(`/vehicles/${vehicleId}`, data),
  
  delete: (vehicleId: string) =>
    api.delete(`/vehicles/${vehicleId}`),
};

// Analytics API
export const analyticsAPI = {
  getOverview: () =>
    api.get('/analytics/overview'),
  
  getRequests: (params?: any) =>
    api.get('/analytics/requests', { params }),
  
  getRevenue: (params?: any) =>
    api.get('/analytics/revenue', { params }),
  
  getStations: () =>
    api.get('/analytics/stations'),
  
  getUsers: () =>
    api.get('/analytics/users'),
};

export default api;
