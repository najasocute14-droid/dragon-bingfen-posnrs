/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Category = 'drinks' | 'desserts' | 'snacks';

export interface Product {
  id: string;
  name: string;
  thaiName: string;
  price: number;
  category: Category;
  description: string;
  thaiDescription: string;
  imageColor: string; // Tailwind color class for beautiful cards
  iconName: string;   // Lucide icon name mapping
}

export type PaymentMethod = 'cash' | 'promptpay';

export type OrderStatus = 
  | 'pending_payment'       // Cash: Waiting for cash hand-over / Transfer: Waiting code scan
  | 'payment_notified'      // Transfer: Customer declared "Transfer Notification Sent"
  | 'preparing'             // Merchant approved payment. Active cooking
  | 'ready'                 // Merchant cooked successfully. Ready for Customer!
  | 'completed';            // Customer picked it up / Archived

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Order {
  id: string;              // e.g. "ORD-3492"
  queueNumber: string;     // e.g. "A-012"
  customerName: string;
  items: {
    productId: string;
    productName: string;
    productPrice: number;
    quantity: number;
  }[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  slipImage?: string;      // Base64 image string of uploaded slip
  createdAt: string;       // ISO Timestamp
  updatedAt: string;       // ISO Timestamp
}
