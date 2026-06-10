/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, FormEvent } from 'react';
import { Product, CartItem, PaymentMethod, Order, OrderStatus } from './types';
import CustomerScreen from './components/CustomerScreen';
import MerchantScreen from './components/MerchantScreen';
import QRMonitorScreen from './components/QRMonitorScreen';
import { 
  Monitor, Smartphone, LayoutGrid, Heart, Coffee, ShieldCheck, 
  Lock, LogOut, Store, Users, Key, AlertCircle, HelpCircle, ArrowRight,
  ShoppingBag
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Import Firestore functions and initialized configuration instances
import { collection, doc, setDoc, updateDoc, onSnapshot, query, orderBy, deleteDoc, getDocs } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './lib/firebase';

export default function App() {
  const [orders, setOrders] = useState<Order[]>([]);

  const [promptpayId, setPromptpayId] = useState<string>('0918888888');
  const [promptpayName, setPromptpayName] = useState<string>('ชื่อบัญชีของร้าน (ตั้งค่าได้)');
  const [gatewayEnabled, setGatewayEnabled] = useState<boolean>(false);
  const [gatewayProvider, setGatewayProvider] = useState<'kplus' | 'easyslip' | 'slipok' | 'demo'>('demo');
  const [gatewayApiKey, setGatewayApiKey] = useState<string>('');
  const [gatewayMerchantId, setGatewayMerchantId] = useState<string>('');

  const [activeOrderId, setActiveOrderId] = useState<string | null>(() => {
    return localStorage.getItem('pos_active_order_id') || null;
  });

  // Listen to store settings/promptpay document from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'settings', 'promptpay'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.promptpayId) setPromptpayId(data.promptpayId);
        if (data.promptpayName) setPromptpayName(data.promptpayName);
        if (data.gatewayEnabled !== undefined) setGatewayEnabled(Boolean(data.gatewayEnabled));
        if (data.gatewayProvider) setGatewayProvider(data.gatewayProvider);
        if (data.gatewayApiKey) setGatewayApiKey(data.gatewayApiKey);
        if (data.gatewayMerchantId) setGatewayMerchantId(data.gatewayMerchantId);
      }
    }, (error) => {
      console.warn("Could not load promptpay settings from Firestore, using defaults:", error);
    });
    return () => unsubscribe();
  }, []);

  const handleUpdatePromptPaySettings = async (
    newId: string, 
    newName: string,
    enabled?: boolean,
    provider?: 'kplus' | 'easyslip' | 'slipok' | 'demo',
    apiKey?: string,
    merchantId?: string
  ) => {
    const cleanId = newId.replace(/[-_ ]/g, '').trim();
    setPromptpayId(cleanId);
    setPromptpayName(newName);
    if (enabled !== undefined) setGatewayEnabled(enabled);
    if (provider) setGatewayProvider(provider);
    if (apiKey !== undefined) setGatewayApiKey(apiKey);
    if (merchantId !== undefined) setGatewayMerchantId(merchantId);

    try {
      await setDoc(doc(db, 'settings', 'promptpay'), {
        promptpayId: cleanId,
        promptpayName: newName,
        gatewayEnabled: enabled !== undefined ? enabled : gatewayEnabled,
        gatewayProvider: provider || gatewayProvider,
        gatewayApiKey: apiKey !== undefined ? apiKey : gatewayApiKey,
        gatewayMerchantId: merchantId !== undefined ? merchantId : gatewayMerchantId,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/promptpay');
    }
  };

  // Split role state and layout modes clearly for real-world usage
  const [roleMode, setRoleMode] = useState<'portal' | 'split' | 'customer' | 'merchant' | 'qr-monitor'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const roleParam = params.get('role') || params.get('mode');
      if (roleParam === 'merchant') return 'merchant';
      if (roleParam === 'split') return 'split';
      if (roleParam === 'customer') return 'customer';
      if (roleParam === 'qr-monitor') return 'qr-monitor';

      // Load previous saved device preference for ease of real-world use without URL tweaking every time
      const saved = localStorage.getItem('pos_locked_role_mode');
      if (saved === 'merchant') return 'merchant';
      if (saved === 'customer') return 'customer';
      if (saved === 'split') return 'split';
      if (saved === 'qr-monitor') return 'qr-monitor';
    }
    return 'customer'; // Default immediately to customer ordering screen rather than gateway portal
  });

  // Current view mode inside the chosen role (defaults to match, needed for backwards compatibility of our sub-components)
  const [viewMode, setViewMode] = useState<'split' | 'customer' | 'merchant' | 'qr-monitor'>('customer');

  // Passcode gating state for merchant channel entry
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pendingRole, setPendingRole] = useState<'merchant' | 'split' | 'qr-monitor' | null>(null);

  // Sync internal viewMode with the outer roleMode
  useEffect(() => {
    if (roleMode !== 'portal') {
      setViewMode(roleMode as 'split' | 'customer' | 'merchant' | 'qr-monitor');
    }
  }, [roleMode]);

  // Real-time Firestore sync for all orders
  useEffect(() => {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const updatedOrders: Order[] = [];
      snapshot.forEach((docSnap) => {
        updatedOrders.push(docSnap.data() as Order);
      });
      setOrders(updatedOrders);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    });

    return () => unsubscribe();
  }, []);

  // Sync active order ID to local storage (client-side only preference)
  useEffect(() => {
    if (activeOrderId) {
      localStorage.setItem('pos_active_order_id', activeOrderId);
    } else {
      localStorage.removeItem('pos_active_order_id');
    }
  }, [activeOrderId]);

  // Listener to synchronized tabs active order change
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'pos_active_order_id') {
        setActiveOrderId(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Retrieve current active order object for the Customer View
  const activeOrder = orders.find(o => o.id === activeOrderId) || null;

  // Handle placing a new order from Customer -> Writes to Firestore
  const handlePlaceOrder = (customerName: string, paymentMethod: PaymentMethod, cart: CartItem[]): Order => {
    const randomId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);
    
    // Generate simple queue sequence based on today's orders count
    const queueSeq = String(orders.length + 1).padStart(3, '0');
    const queueNumber = `A-${queueSeq}`;

    const items = cart.map(item => ({
      productId: item.product.id,
      productName: item.product.thaiName,
      productPrice: item.product.price,
      quantity: item.quantity
    }));

    let totalAmount = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);

    // If automated payment gateway is active, generate a unique decimal variation (satang)
    // so the receipt amount is fully unique to allow perfect instant automatic pairing!
    if (paymentMethod === 'promptpay' && gatewayEnabled) {
      const occupiedSatangs = orders
        .filter(o => o.status === 'pending_payment' && o.paymentMethod === 'promptpay' && Math.floor(o.totalAmount) === totalAmount)
        .map(o => Math.round((o.totalAmount - Math.floor(o.totalAmount)) * 100));

      let randomSatangsValue = Math.floor(Math.random() * 99) + 1;
      for (let attempt = 0; attempt < 100; attempt++) {
        if (!occupiedSatangs.includes(randomSatangsValue)) {
          break;
        }
        randomSatangsValue = (randomSatangsValue % 99) + 1;
      }
      totalAmount = totalAmount + (randomSatangsValue / 100);
    }

    const newOrder: Order = {
      id: randomId,
      queueNumber,
      customerName,
      items,
      totalAmount,
      paymentMethod,
      status: 'pending_payment', // Initial waiting state
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Optimistically pre-add locally for instantaneous responsiveness
    setOrders(prev => [newOrder, ...prev]);
    setActiveOrderId(randomId);

    // Save synchronously to cloud database
    setDoc(doc(db, 'orders', randomId), newOrder).catch(err => {
      handleFirestoreError(err, OperationType.CREATE, `orders/${randomId}`);
    });

    // Auto-show QR on monitor for PromptPay
    if (paymentMethod === 'promptpay') {
      setDoc(doc(db, 'settings', 'qrmonitor'), {
        currentOrderId: randomId,
        updatedAt: new Date().toISOString()
      }).catch(err => {
        handleFirestoreError(err, OperationType.WRITE, 'settings/qrmonitor');
      });
    }

    return newOrder;
  };

  // Customer triggers "Notified Scan / แจ้งสแกนโอน"
  const handleNotifyTransfer = (orderId: string, slipImage?: string) => {
    const updateData: any = {
      status: 'payment_notified',
      updatedAt: new Date().toISOString()
    };
    if (slipImage) {
      updateData.slipImage = slipImage;
    }
    
    updateDoc(doc(db, 'orders', orderId), updateData).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    });
  };

  // Merchant approves payment -> starts Preparing/Cooking status
  const handleApprovePayment = (orderId: string) => {
    updateDoc(doc(db, 'orders', orderId), {
      status: 'preparing',
      updatedAt: new Date().toISOString()
    }).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    });
  };

  // Merchant signals Cooking finished -> ready status
  const handleCompleteOrder = (orderId: string) => {
    updateDoc(doc(db, 'orders', orderId), {
      status: 'ready',
      updatedAt: new Date().toISOString()
    }).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    });
  };

  // Merchant hands over to customer -> completed/archived status
  const handleArchiveOrder = (orderId: string) => {
    updateDoc(doc(db, 'orders', orderId), {
      status: 'completed',
      updatedAt: new Date().toISOString()
    }).catch(err => {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    });
  };

  // Customer clicks Reset to order again
  const handleResetOrder = () => {
    setActiveOrderId(null);
  };

  // Clear remote DB and start clean
  const handleReloadData = async () => {
    setOrders([]);
    setActiveOrderId(null);
    localStorage.removeItem('pos_active_order_id');

    try {
      const qSnapshot = await getDocs(collection(db, 'orders'));
      const batchDeletes = qSnapshot.docs.map(oDoc => deleteDoc(oDoc.ref));
      await Promise.all(batchDeletes);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'orders');
    }
  };

  const handleShowQrMonitor = (orderId: string) => {
    setDoc(doc(db, 'settings', 'qrmonitor'), {
      currentOrderId: orderId,
      updatedAt: new Date().toISOString()
    }).catch(err => {
      handleFirestoreError(err, OperationType.WRITE, 'settings/qrmonitor');
    });
  };

  // Pin code validator
  const handleVerifyPin = (e: FormEvent) => {
    e.preventDefault();
    if (pinInput === '1902') {
      if (pendingRole) {
        setRoleMode(pendingRole);
        setViewMode(pendingRole as 'split' | 'customer' | 'merchant');
        localStorage.setItem('pos_locked_role_mode', pendingRole);
        setPendingRole(null);
      }
      setShowPinModal(false);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('รหัสผ่าน PIN ร้านค้าไม่ถูกต้อง!');
    }
  };

  const handleLogout = () => {
    setRoleMode('customer');
    setViewMode('customer');
    localStorage.setItem('pos_locked_role_mode', 'customer');
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.search = '';
        window.history.pushState({}, '', url.toString());
      }
    } catch (e) {
      console.warn("History pushState restricted inside sandbox:", e);
    }
  };

  // If the user is on the portal dashboard, render the beautiful, dedicated Sichuan-styled entry selector
  if (roleMode === 'portal') {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-4 relative overflow-hidden text-[#2B2825] font-sans antialiased selection:bg-[#C2593F] selection:text-white">
        
        {/* Decorative background elements */}
        <div className="absolute top-0 left-0 w-64 h-64 bg-[#C2593F]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#FFD700]/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="max-w-4xl w-full space-y-8 z-10">
          
          {/* Brand Header */}
          <div className="text-center space-y-3">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center justify-center bg-white p-3 rounded-2xl border border-stone-200 shadow-md mb-2 relative"
            >
              <img 
                src="https://i.postimg.cc/4nCtyr0X/d-sin-th-y-ngmi-di-t-ngch-x.png" 
                alt="Dragon Bingfen Logo" 
                className="w-16 h-16 object-contain drop-shadow-sm"
              />
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border border-white z-10"></span>
              </span>
            </motion.div>
            
            <motion.div
              initial={{ y: -10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.5 }}
              className="space-y-1.5 animate-china-float"
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] bg-[#C2593F]/10 text-[#C2593F] font-black uppercase tracking-widest px-3.5 py-1 rounded-full border border-[#C2593F]/15">
                ✦ DRAGON BINGFEN ✦
              </span>
              <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-stone-800">
                เลือกระบบที่ต้องการเปิด
              </h1>
              <p className="text-xs md:text-sm text-stone-500 font-medium max-w-lg mx-auto">
                เลือกส่วนที่ต้องการใช้งานให้ตรงกับอุปกรณ์ของคุณ
              </p>
            </motion.div>
          </div>

          {/* Grid Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            
            {/* Card 1: Customer Side */}
            <motion.div
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              onClick={() => {
                setRoleMode('customer');
                localStorage.setItem('pos_locked_role_mode', 'customer');
              }}
              className="bg-white border border-stone-200/80 hover:border-[#C2593F] transition-all rounded-3xl p-6 shadow-md hover:shadow-xl hover:scale-[1.01] cursor-pointer group relative flex flex-col justify-between space-y-6"
            >
              <div className="absolute top-4 right-4 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg text-[9px] font-bold border border-emerald-100">
                สำหรับวางประจำโต๊ะ/ลูกค้าสั่ง
              </div>

              <div className="space-y-4">
                <div className="w-12 h-12 bg-emerald-500/10 text-emerald-600 rounded-xl flex items-center justify-center shadow-inner">
                  <Smartphone size={22} className="group-hover:scale-110 transition-transform" />
                </div>
                
                <div className="space-y-1">
                  <h2 className="text-lg font-black text-stone-800 flex items-center gap-2">
                    <span>🛒 1. หน้าร้านสำหรับลูกค้า</span>
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    หน้าจอสำหรับให้ลูกค้าเลือกสั่งออเดอร์ด้วยตัวเอง
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <div className="w-full py-3 bg-stone-100 group-hover:bg-[#C2593F] text-stone-700 group-hover:text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5">
                  <span>เข้าหน้าส่งเมนูออเดอร์ของลูกค้า</span>
                  <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </motion.div>

            {/* Card 2: Merchant Side */}
            <motion.div
              initial={{ x: 20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
              onClick={() => {
                setPendingRole('merchant');
                setShowPinModal(true);
              }}
              className="bg-white border border-stone-200/80 hover:border-[#8B0000] transition-all rounded-3xl p-6 shadow-md hover:shadow-xl hover:scale-[1.01] cursor-pointer group relative flex flex-col justify-between space-y-6"
            >
              <div className="absolute top-4 right-4 bg-amber-5 text-amber-700 px-2.5 py-1 rounded-lg text-[9px] font-bold border border-amber-100">
                ควบคุมด้วยรหัสผ่านคนครัว (1234)
              </div>

              <div className="space-y-4">
                <div className="w-12 h-12 bg-amber-500/10 text-amber-600 rounded-xl flex items-center justify-center shadow-inner">
                  <Monitor size={22} className="group-hover:scale-110 transition-transform" />
                </div>
                
                <div className="space-y-1">
                  <h2 className="text-lg font-black text-stone-800 flex items-center gap-2">
                    <span>👨‍🍳 2. แผงควบคุมร้านค้า/ครัว</span>
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    แผงควบคุมออเดอร์สำหรับคนครัว จัดการสถานะและตรวจสอบสลิป
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <div className="w-full py-3 bg-stone-100 group-hover:bg-[#8B0000] text-stone-700 group-hover:text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5">
                  <span>เปิดระบบคนครัวหลังร้าน</span>
                  <Lock size={12} className="text-stone-400 group-hover:text-white/80" />
                </div>
              </div>
            </motion.div>

          </div>

          <div className="flex justify-center pt-2">
            {/* Card 3: QR Monitor Screen */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.5 }}
              onClick={() => {
                setPendingRole('qr-monitor');
                setShowPinModal(true);
              }}
              className="bg-white border border-stone-200/80 hover:border-[#1A3860] transition-all rounded-3xl p-6 shadow-md hover:shadow-xl hover:scale-[1.01] cursor-pointer group relative flex flex-col justify-between space-y-6 w-full max-w-sm"
            >
              <div className="absolute top-4 right-4 bg-amber-5 text-amber-700 px-2.5 py-1 rounded-lg text-[9px] font-bold border border-amber-100">
                ควบคุมด้วยรหัสผ่านคนครัว
              </div>

              <div className="space-y-4">
                <div className="w-12 h-12 bg-[#1A3860]/10 text-[#1A3860] rounded-xl flex items-center justify-center shadow-inner">
                  <Monitor size={22} className="group-hover:scale-110 transition-transform" />
                </div>
                
                <div className="space-y-1">
                  <h2 className="text-lg font-black text-stone-800 flex items-center gap-2">
                    <span>📱 3. จอมอนิเตอร์สำหรับลูกค้า (QR)</span>
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    หน้าจอแสดง QR Code โอนเงินขนาดใหญ่ สำหรับตั้งไว้ฝั่งลูกค้า พนักงานจะกดยิง QR Code ให้อัตโนมัติจากฝั่งคนครัว
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <div className="w-full py-3 bg-stone-100 group-hover:bg-[#1A3860] text-stone-700 group-hover:text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5">
                  <span>เปิดจอมอนิเตอร์ลูกค้า</span>
                  <Lock size={12} className="text-stone-400 group-hover:text-white/80" />
                </div>
              </div>
            </motion.div>
          </div>

          {/* Quick link & Guidance */}
          <div className="flex flex-col items-center justify-center pt-2 space-y-2">
            <button
              onClick={() => {
                setRoleMode('split');
                localStorage.setItem('pos_locked_role_mode', 'split');
              }}
              className="text-xs font-semibold text-stone-500 hover:text-[#C2593F] transition-colors underline flex items-center gap-1 cursor-pointer"
            >
              <LayoutGrid size={12} />
              <span>ต้องการดูรีวิวสองฝั่งจำลองการสั่งซื้อพร้อมกัน (Split Screen)? คลิกตรงนี้</span>
            </button>
            <p className="text-[10px] text-stone-400 font-mono text-center max-w-xl">
              *เคล็ดลับการใช้จริง: หากบันทึกโหมดถาวรไว้แล้วและต้องการสลับเครื่องใหม่ สามารถพิมพ์ URL ตามด้วย <span className="bg-stone-200 px-1 py-0.5 rounded text-stone-605 font-bold">?role=customer</span> หรือ <span className="bg-stone-200 px-1 py-0.5 rounded text-stone-605 font-bold">?role=merchant</span> เพื่อข้ามหน้าและล็อคโหมดบนแท็บเล็ต/มือถือนั้นๆ ทันที
            </p>
          </div>

        </div>

        {/* 🔒 SLEEK PASSCODE GATING MODAL */}
        <AnimatePresence>
          {showPinModal && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 border border-stone-200 shadow-2xl relative"
              >
                <button
                  onClick={() => {
                    setShowPinModal(false);
                    setPinInput('');
                    setPinError('');
                  }}
                  className="absolute top-4 right-4 text-stone-400 hover:text-stone-600"
                >
                  <LogOut size={16} />
                </button>

                <div className="text-center space-y-1">
                  <div className="w-10 h-10 bg-[#8B0000]/10 text-[#8B0000] rounded-full flex items-center justify-center mx-auto mb-2">
                    <Lock size={18} />
                  </div>
                  <h3 className="font-bold text-base text-stone-800">ป้อนรหัสรักษาความปลอดภัย</h3>
                  <p className="text-xs text-stone-500">กรุณาป้อน PIN ส่วนร้านค้าเพื่อปลดล็อคแผงควบคุมคนครัว</p>
                </div>

                <form onSubmit={handleVerifyPin} className="space-y-3">
                  <div>
                    <input
                      type="password"
                      maxLength={8}
                      placeholder="ป้อนรหัส PIN 4 หลัก"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      className="w-full tracking-wider text-center py-2.5 text-lg font-bold border rounded-xl bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#8B0000] focus:bg-white"
                      autoFocus
                    />
                  </div>

                  {pinError && (
                    <div className="flex items-center gap-1.5 p-2 bg-red-50 text-red-600 rounded-lg text-[11px] font-bold">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>{pinError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-[#8B0000] hover:bg-[#5C0303] text-white text-xs font-black rounded-lg shadow transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Key size={13} />
                    <span>ยืนยันปลดล็อค / Unlock Console</span>
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // --- RENDERING COMMITTED DEDICATED DEV OR LIVE MODE ---
  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col font-sans text-[#2B2825] antialiased selection:bg-[#C2593F] selection:text-white">
      
      {/* 🌿 --- Cafe Header (Varies beautifully based on Locked Role Mode for real production) --- */}
      <header className="bg-white border-b border-stone-200 px-4 py-3 md:py-4 flex flex-col md:flex-row items-center justify-between gap-3 sticky top-0 z-40 shadow-sm shrink-0">
        
        {/* View Switch Controller (ONLY visible in 'split' mode to preserve production security!) */}
        {roleMode === 'split' ? (
          <div className="bg-stone-100 border border-stone-200/60 p-1 rounded-xl flex flex-1 w-full md:w-auto overflow-hidden md:flex-none items-center justify-center gap-1 shadow-inner">
            <button
              onClick={() => setViewMode('split')}
              className={`flex flex-1 md:flex-none items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'split'
                  ? 'bg-white text-[#C2593F] shadow-sm scale-[1.02]'
                  : 'text-stone-500 hover:text-stone-850'
              }`}
            >
              <LayoutGrid size={13} />
              <span>Simulator</span>
            </button>
            <button
              onClick={() => setViewMode('customer')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'customer'
                  ? 'bg-white text-[#C2593F] shadow-sm scale-[1.02]'
                  : 'text-stone-500 hover:text-stone-850'
              }`}
            >
              <Smartphone size={13} />
              <span>Customer</span>
            </button>
            <button
              onClick={() => setViewMode('merchant')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'merchant'
                  ? 'bg-white text-[#C2593F] shadow-sm scale-[1.02]'
                  : 'text-stone-500 hover:text-stone-850'
              }`}
            >
              <Monitor size={13} />
              <span>Merchant</span>
            </button>
            <div className="h-5 w-px bg-stone-300 mx-1" />
            <button
              onClick={() => setViewMode('qr-monitor')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'qr-monitor'
                  ? 'bg-white text-[#C2593F] shadow-sm scale-[1.02]'
                  : 'text-stone-500 hover:text-stone-850'
              }`}
            >
              <Monitor size={13} />
              <span>QR Monitor</span>
            </button>
            <div className="h-5 w-px bg-stone-300 mx-1" />
            <button
              onClick={handleLogout}
              className="flex items-center justify-center p-1.5 text-stone-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
              title="ออกจากโหมดจำลองกลับหน้าหลัก"
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          // In customer/merchant production modes, we show helpful actions instead of unsafe switch buttons!
          <div className="flex items-center gap-2">
            {roleMode === 'merchant' && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold text-stone-500 hover:text-red-700 bg-stone-100/70 hover:bg-red-50 border border-stone-200 hover:border-red-100 rounded-xl transition-all"
              >
                <LogOut size={12} />
                <span>ออกจากระบบหลังครัว (Exit Panel)</span>
              </button>
            )}
          </div>
        )}

        {/* Sync telemetry validation */}
        <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-stone-600 font-bold bg-stone-50 border border-stone-200 px-3 py-1 rounded-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>เชื่อมต่อส่วนกลางแบบเรียลไทม์ (Live DB)</span>
        </div>
      </header>

      {/* 🚀 --- SCREEN WORKSPACE WINDOWS --- */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto p-1.5 sm:p-4 md:p-6 overflow-hidden flex flex-col justify-stretch">
        
        {viewMode === 'split' && (
          // 🖥️ --- DUAL SIMULATOR LAYOUT ---
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch h-[calc(100vh-140px)] min-h-[550px] overflow-hidden">
            {/* Left Screen: Customer Side Mobile mockup frame */}
            <div className="flex flex-col h-full bg-[#FAF8F5] border border-stone-200 p-2 md:p-4 rounded-2xl overflow-hidden relative shadow-sm">
              <div className="absolute top-2 left-6 text-[9px] font-bold text-stone-500 bg-stone-100 border border-stone-200/80 px-2.5 py-0.5 rounded-full z-15">
                📱 หน้าร้านสำหรับลูกค้า (Customer View)
              </div>
              <div className="flex-1 h-full pt-6">
                <CustomerScreen
                  orders={orders}
                  onPlaceOrder={handlePlaceOrder}
                  onNotifyTransfer={handleNotifyTransfer}
                  onResetOrder={handleResetOrder}
                  activeOrder={activeOrder}
                  onApprovePayment={handleApprovePayment}
                  promptpayId={promptpayId}
                  promptpayName={promptpayName}
                  gatewayEnabled={gatewayEnabled}
                />
              </div>
            </div>

            {/* Right Screen: Merchant Tablet Console side */}
            <div className="flex flex-col h-full bg-[#FAF8F5] border border-stone-200 p-2 md:p-4 rounded-2xl overflow-hidden relative shadow-sm">
              <div className="absolute top-2 left-6 text-[9px] font-bold text-stone-500 bg-stone-100 border border-stone-200/80 px-2.5 py-0.5 rounded-full z-15">
                👨‍🍳 แผงรับออเดอร์ของคนครัว (Kitchen Console)
              </div>
              <div className="flex-1 h-full pt-6">
                <MerchantScreen
                  orders={orders}
                  onApprovePayment={handleApprovePayment}
                  onCompleteOrder={handleCompleteOrder}
                  onArchiveOrder={handleArchiveOrder}
                  onResetAllData={handleReloadData}
                  onLogout={handleLogout}
                  promptpayId={promptpayId}
                  promptpayName={promptpayName}
                  onUpdatePromptPaySettings={handleUpdatePromptPaySettings}
                  onShowQr={handleShowQrMonitor}
                  onSwitchToMonitor={() => {
                    setViewMode('qr-monitor');
                  }}
                  gatewayEnabled={gatewayEnabled}
                  gatewayProvider={gatewayProvider}
                  gatewayApiKey={gatewayApiKey}
                  gatewayMerchantId={gatewayMerchantId}
                />
              </div>
            </div>
          </div>
        )}

        {viewMode === 'customer' && (
          // 📱 --- FULL CUSTOMER VIEW (maximized for real-world mobile convenience!) ---
          <div className="flex-1 max-w-md md:max-w-xl mx-auto w-full min-h-[calc(100vh-160px)] lg:bg-white lg:border lg:border-stone-200 p-1 lg:p-2 lg:rounded-3xl lg:shadow-md overflow-hidden flex flex-col">
            <CustomerScreen
              orders={orders}
              onPlaceOrder={handlePlaceOrder}
              onNotifyTransfer={handleNotifyTransfer}
              onResetOrder={handleResetOrder}
              activeOrder={activeOrder}
              onApprovePayment={handleApprovePayment}
              promptpayId={promptpayId}
              promptpayName={promptpayName}
              gatewayEnabled={gatewayEnabled}
            />
          </div>
        )}

        {viewMode === 'merchant' && (
          // 👩‍🍳 --- FULL MERCHANT VIEW ---
          <div className="flex-1 w-full h-[calc(100vh-150px)] min-h-[500px] border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
            <MerchantScreen
              orders={orders}
              onApprovePayment={handleApprovePayment}
              onCompleteOrder={handleCompleteOrder}
              onArchiveOrder={handleArchiveOrder}
              onResetAllData={handleReloadData}
              onLogout={handleLogout}
              promptpayId={promptpayId}
              promptpayName={promptpayName}
              onUpdatePromptPaySettings={handleUpdatePromptPaySettings}
              onShowQr={handleShowQrMonitor}
              onSwitchToMonitor={() => {
                setRoleMode('qr-monitor');
                setViewMode('qr-monitor');
                localStorage.setItem('pos_locked_role_mode', 'qr-monitor');
              }}
              gatewayEnabled={gatewayEnabled}
              gatewayProvider={gatewayProvider}
              gatewayApiKey={gatewayApiKey}
              gatewayMerchantId={gatewayMerchantId}
            />
          </div>
        )}

        {viewMode === 'qr-monitor' && (
          // 🖥️ --- FULL QR MONITOR VIEW ---
          <div className="flex-1 w-full h-[calc(100vh-150px)] min-h-[500px] border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
            <QRMonitorScreen
              promptpayId={promptpayId}
              promptpayName={promptpayName}
              gatewayEnabled={gatewayEnabled}
              onBackToPortal={() => {
                const lock = localStorage.getItem('pos_locked_role_mode');
                if (lock === 'qr-monitor') {
                  setPendingRole('split');
                  setShowPinModal(true);
                } else {
                  setViewMode('split');
                }
              }}
            />
          </div>
        )}

      </main>

      {/* 🌿 --- MINIMALIST FOOTER --- */}
      <footer className="py-3 text-center text-[11px] text-stone-400 font-medium shrink-0 border-t border-stone-200 bg-stone-50 flex flex-col items-center justify-center gap-2">
        <p className="mx-auto">
          ลิขสิทธิ์ร้านปิงเฟิร์นเฉพาะนารีรัตน์
        </p>
        
        {/* Subtle real-world Admin Entry door to lock/unlock merchant view */}
        {(roleMode === 'customer' || roleMode === 'qr-monitor') && (
          <button
            onClick={() => {
              setPendingRole(roleMode === 'customer' ? 'merchant' : 'split');
              setShowPinModal(true);
            }}
            className="text-[10px] font-bold text-stone-400 hover:text-[#C2593F] transition-all flex items-center gap-1 cursor-pointer"
          >
            <Lock size={10} />
            <span>{roleMode === 'customer' ? 'ส่วนผู้ดูแล (Admin Login)' : 'ปลดล็อคหน้าจอมอนิเตอร์ (Admin Unlock)'}</span>
          </button>
        )}
      </footer>

      {/* 🔒 SLEEK PASSCODE GATING MODAL IN MAIN VIEWPORTS */}
      <AnimatePresence>
        {showPinModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 border border-stone-200 shadow-2xl relative text-[#2B2825]"
            >
              <button
                type="button"
                onClick={() => {
                  setShowPinModal(false);
                  setPinInput('');
                  setPinError('');
                }}
                className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <LogOut size={16} />
              </button>

              <div className="text-center space-y-1">
                <div className="w-10 h-10 bg-[#8B0000]/10 text-[#8B0000] rounded-full flex items-center justify-center mx-auto mb-2">
                  <Lock size={18} />
                </div>
                <h3 className="font-bold text-base text-stone-800">ป้อนรหัสรักษาความปลอดภัย</h3>
                <p className="text-xs text-stone-500">กรุณาป้อน PIN ส่วนร้านค้าเพื่อปลดล็อคแผงควบคุมคนครัว</p>
              </div>

              <form onSubmit={handleVerifyPin} className="space-y-3">
                <div>
                  <input
                    type="password"
                    maxLength={8}
                    placeholder="ป้อนรหัส PIN 4 หลัก"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    className="w-full tracking-wider text-center py-2.5 text-lg font-bold border rounded-xl bg-stone-50 focus:outline-none focus:ring-2 focus:ring-[#8B0000] focus:bg-white text-stone-950 border-stone-300 shadow-inner"
                    autoFocus
                  />
                </div>

                {pinError && (
                  <div className="flex items-center gap-1.5 p-2 bg-red-50 text-red-600 rounded-lg text-[11px] font-bold">
                    <AlertCircle size={12} className="shrink-0" />
                    <span>{pinError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#8B0000] hover:bg-[#5C0303] text-white text-xs font-black rounded-lg shadow transition-colors flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Key size={13} />
                  <span>ยืนยันปลดล็อค / Unlock Console</span>
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
