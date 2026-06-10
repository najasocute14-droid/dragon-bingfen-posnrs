/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Product } from '../types';

export const PRODUCTS: Product[] = [
  {
    id: 'p1',
    name: 'Lychee Flavor',
    thaiName: 'ลิ้นจี่',
    price: 25,
    category: 'desserts',
    description: 'Refreshing and sweet lychee flavor, perfect with ice jelly.',
    thaiDescription: 'วุ้นปิงเฝิ่นรสลิ้นจี่ หอมหวานสดชื่น ดับกระหายคลายร้อน',
    imageColor: 'from-pink-400 to-rose-400',
    iconName: 'Sparkles'
  },
  {
    id: 'p2',
    name: 'Grape Flavor',
    thaiName: 'องุ่น',
    price: 25,
    category: 'desserts',
    description: 'Sweet and juicy grape flavor infused into the dessert.',
    thaiDescription: 'วุ้นปิงเฝิ่นรสองุ่น อร่อย หอมหวานชื่นใจ',
    imageColor: 'from-purple-500 to-purple-700',
    iconName: 'Sparkles'
  },
  {
    id: 'p3',
    name: 'Strawberry Flavor',
    thaiName: 'สตอ',
    price: 25,
    category: 'desserts',
    description: 'Delicious strawberry flavor with a slight tangy twist.',
    thaiDescription: 'วุ้นปิงเฝิ่นรสสตรอว์เบอร์รี หวานอมเปรี้ยว สดชื่นละมุนลิ้น',
    imageColor: 'from-red-400 to-red-600',
    iconName: 'Sparkles'
  },
  {
    id: 'p4',
    name: 'Honey Lemon Flavor',
    thaiName: 'น้ำผึ้งมะนาว',
    price: 25,
    category: 'desserts',
    description: 'A perfect balance of sweet honey and sour lemon.',
    thaiDescription: 'วุ้นปิงเฝิ่นรสน้ำผึ้งมะนาว หอมน้ำผึ้ง เปรี้ยวมะนาว สดชื่นเต็มร้อย',
    imageColor: 'from-yellow-400 to-yellow-600',
    iconName: 'Sparkles'
  }
];
