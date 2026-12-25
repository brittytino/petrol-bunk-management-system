export type Role = 'owner' | 'manager' | 'attendant' | 'customer';
export type PayMode = 'cash' | 'upi' | 'card' | 'credit';
export type OrderStatus = 'pending' | 'accepted' | 'arrived' | 'completed' | 'rejected' | 'cancelled' | 'expired';
export type Unit = 'L' | 'kg';

// Money is integer paise. Fuel quantities are thousandths of a litre or kg.

export interface User {
  id: number; role: Role; name: string; phone: string; email: string | null;
  mustChangePassword: boolean; creditAccountId: number | null;
}

export interface Bunk {
  name: string; company: string | null; dealerCode: string | null; address: string; city: string; state: string | null;
  pincode: string | null; phone: string; whatsapp: string | null; email: string | null; gstin: string | null;
  latitude: number | null; longitude: number | null; upiId: string | null; open24: boolean; openTime: string; closeTime: string;
  services: string[]; receiptNote: string | null;
}

export interface PreorderRules {
  enabled: boolean; autoAccept: boolean; slotMinutes: 15 | 30 | 60; slotCapacity: number; daysAhead: number;
  minQty: number; maxQty: number; maxActive: number; graceMinutes: number;
}

export interface ShopFuel { id: number; name: string; unit: Unit; price: number; color: string; priceSince: string; available: boolean }

export interface Shop {
  setupRequired: boolean; timezone: string; bunk: Bunk; isOpen: boolean;
  preorder: Pick<PreorderRules, 'enabled' | 'autoAccept' | 'daysAhead' | 'minQty' | 'maxQty' | 'slotMinutes'>;
  fuels: ShopFuel[]; rating: { average: number | null; count: number };
  reviews: { id: number; rating: number; review: string; reviewedAt: string; name: string }[];
}

export interface Vehicle { id: number; regNo: string; type: string; label: string | null; fuelId: number; tankCapacity: number | null }
export interface Slot { start: string; end: string; left: number }

export interface Order {
  id: number; userId: number; vehicleId: number | null; vehicleReg: string; fuelId: number; fuelName: string; unit: Unit; color: string;
  mode: 'qty' | 'amount'; qty: number; rate: number; amount: number; currentRate: number; slotStart: string; slotEnd: string; payMode: PayMode;
  notes: string | null; pickupCode?: string; status: OrderStatus; reason: string | null; createdAt: string; acceptedAt: string | null;
  arrivedAt: string | null; completedAt: string | null; closedAt: string | null; rating: number | null; review: string | null;
  customerName: string; customerPhone: string; creditAccountId: number | null; saleId: number | null; billedAmount: number | null;
  paidBy: PayMode | null; filledQty: number | null; filledRate: number | null;
}

export interface SaleItem {
  id: number; kind: 'fuel' | 'product'; name: string; unit: string; qty: number; rate: number; amount: number; gstRate: number; hsn: string | null; nozzleName: string | null;
}
export interface Sale {
  id: number; billNo: string; shiftId: number; orderId: number | null; customerName: string | null; customerPhone: string | null; vehicleReg: string | null;
  payMode: PayMode; reference: string | null; total: number; businessDate: string; createdAt: string; voidedAt: string | null; voidReason: string | null;
  userName: string; creditAccountName: string | null; items: SaleItem[];
}
export interface SaleRow extends Omit<Sale, 'items'> { summary: string; shiftStatus: 'open' | 'closed' }

export interface ShiftNozzle {
  id: number; nozzleId: number; nozzleName: string; fuelId: number; fuelName: string; unit: Unit; color: string; rate: number;
  opening: number; closing: number | null; testQty: number; qty: number | null; value: number | null; billedQty: number;
}
export interface ShiftRow {
  id: number; userId: number; userName: string; businessDate: string; status: 'open' | 'closed'; openingCash: number; openedAt: string; closedAt: string | null;
  fuelValue: number | null; productValue: number | null; creditValue: number | null; receiptsValue: number | null; expenseValue: number | null;
  upiTotal: number | null; cardTotal: number | null; expectedCash: number | null; cashCounted: number | null; difference: number | null;
  denominations: Record<string, number> | null; note: string | null; nozzleNames?: string | null;
}
export interface Shift extends ShiftRow {
  closedByName: string | null; nozzles: ShiftNozzle[];
  recorded: { cash: number; upi: number; card: number; credit: number; products: number; receipts: number; expenses: number; bills: number };
  expenses?: CashEntry[]; payments?: { id: number; amount: number; payMode: string; accountName: string }[];
}
export interface ClosePreview {
  fuelValue: number; productValue: number; creditValue: number; receiptsValue: number; expenseValue: number; openingCash: number;
  upiTotal: number; cardTotal: number; expectedCash: number; cashCounted: number; difference: number;
  nozzles: { id: number; nozzleName: string; fuelName: string; unit: Unit; qty: number; rate: number; value: number }[];
}

export interface Counter {
  shift: Shift | null;
  products: { id: number; name: string; unit: string; price: number; stock: number }[];
  creditAccounts: { id: number; name: string; phone: string | null; vehicles: string[]; available: number }[];
}

export interface Tank {
  id: number; name: string; fuelId: number; fuelName: string; unit: Unit; color: string; capacity: number; deadStock: number; lowLevel: number;
  stock: number; level: number; inUse: boolean; active: boolean; lastDipAt: string | null;
}
export interface Fuel { id: number; name: string; unit: Unit; price: number; commission: number; color: string; active: boolean }
export interface Nozzle { id: number; name: string; tankId: number; tankName: string; fuelName: string; unit: Unit; meter: number; active: boolean; inUse: boolean }
export interface Equipment { fuels: Fuel[]; tanks: (Omit<Tank, 'level' | 'inUse' | 'color' | 'lastDipAt'>)[]; nozzles: Nozzle[] }

export interface Product { id: number; name: string; unit: string; hsn: string | null; gstRate: number; price: number; cost: number; stock: number; lowLevel: number; active: boolean }

export interface CreditAccount {
  id: number; name: string; contactName: string | null; phone: string | null; gstin: string | null; address: string | null; vehicles: string[];
  creditLimit: number; balance: number; active: boolean; lastPayment?: string | null;
}
export interface LedgerEntry {
  id: number; kind: 'opening' | 'sale' | 'payment' | 'void' | 'adjust'; amount: number; balanceAfter: number; payMode: string | null; reference: string | null;
  note: string | null; businessDate: string; createdAt: string; saleId: number | null; billNo?: string | null; vehicleReg?: string | null;
}
export interface CreditDetail extends CreditAccount { from: string; to: string; opening: number; entries: LedgerEntry[]; logins: { id: number; name: string; phone: string }[] }

export interface CashEntry {
  id: number; kind: 'expense' | 'deposit' | 'cash_in'; category: string; amount: number; shiftId: number | null; reference: string | null; note: string | null;
  businessDate: string; userName?: string; shiftStatus?: string | null;
}

export interface DaySummary {
  date: string; fuels: Record<string, { qty: number; value: number }>; fuelValue: number; productValue: number; sales: number;
  cash: number; upi: number; card: number; credit: number; receipts: number; expenses: number; difference: number;
  commission: number; productMargin: number; profit: number;
}
export interface StockDay {
  date: string; tankId: number; tankName: string; fuelName: string; unit: Unit; opening: number; received: number; sold: number; corrected: number;
  closing: number; dip: number | null; variance: number | null; variancePercent: number | null;
}
export interface Dashboard {
  date: string; today: DaySummary; yesterday: DaySummary; trend: DaySummary[]; tanks: Tank[];
  openShifts: { id: number; openedAt: string; businessDate: string; userName: string; nozzleNames: string | null; billed: number }[];
  alerts: { level: 'warning' | 'critical'; text: string; link: string }[];
  queue: { pending: number; accepted: number; arrived: number }; creditOutstanding: number; cashInHand: number;
}

export interface Person {
  id: number; role: Role; name: string; phone: string; email: string | null; active: boolean; mustChangePassword: boolean; creditAccountId: number | null;
  creditAccountName: string | null; createdAt: string; lastLoginAt: string | null; completedOrders: number; missedOrders: number;
}
