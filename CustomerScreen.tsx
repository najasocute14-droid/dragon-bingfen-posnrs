/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, FormEvent, useRef, ChangeEvent, useEffect, useCallback } from 'react';
import { Product, CartItem, PaymentMethod, Category, Order } from '../types';
import { PRODUCTS } from '../data/products';
import ReceiptSlip from './ReceiptSlip';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShoppingBag, Trash2, ArrowLeft, Check, Sparkles, CreditCard, 
  Wallet, CupSoda, Cookie, Croissant, Flame, Moon, Compass, BellRing,
  Upload, Loader2, AlertCircle, CheckCircle2, Volume2, VolumeX, Monitor
} from 'lucide-react';

// 🔊 Custom Synthesized Sound & Speech alerts
let globalAudioCtx: AudioContext | null = null;
let isAudioUnlocked = false;

function getAudioContext() {
  if (globalAudioCtx) return globalAudioCtx;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (AudioContextClass) {
    globalAudioCtx = new AudioContextClass();
  }
  return globalAudioCtx;
}

export function unlockAudioSystem() {
  if (isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume();
  }
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance('');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
  isAudioUnlocked = true;
}

function playNotificationChime() {
  const ctx = getAudioContext();
  if (!ctx) return;
  
  // ensure we're playing
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  
  try {
    const now = ctx.currentTime;
    
    // Play a friendly multi-note gourmet bell chime "C5, E5, G5, C6"
    const playNote = (freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      
      gainNode.gain.setValueAtTime(0, now + startOffset);
      gainNode.gain.linearRampToValueAtTime(0.12, now + startOffset + 0.04);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };
    
    // Delightful dessert buzzer / bell chime sequence
    playNote(523.25, 0, 0.6);        // C5
    playNote(659.25, 0.12, 0.6);     // E5
    playNote(783.99, 0.24, 0.6);     // G5
    playNote(1046.50, 0.36, 1.0);    // C6
    
    // Base note for richness
    playNote(261.63, 0, 0.8, 'triangle'); // C4
  } catch (err) {
    console.error("Failed to play notification chime:", err);
  }
}


// Voice engines are defined dynamically inside the CustomerScreen component to avoid stale scope context and handle voice selection correctly.

interface CustomerScreenProps {
  orders: Order[];
  onPlaceOrder: (customerName: string, paymentMethod: PaymentMethod, cart: CartItem[]) => Order;
  onNotifyTransfer: (orderId: string, slipImage?: string) => void;
  onResetOrder: () => void;
  activeOrder: Order | null;
  onApprovePayment?: (orderId: string) => void;
  promptpayId: string;
  promptpayName: string;
  gatewayEnabled?: boolean;
}

export default function CustomerScreen({ 
  orders, 
  onPlaceOrder, 
  onNotifyTransfer, 
  onResetOrder,
  activeOrder,
  onApprovePayment,
  promptpayId,
  promptpayName,
  gatewayEnabled = false
}: CustomerScreenProps) {
  const [selectedCategory, setSelectedCategory] = useState<Category | 'all'>('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Record order ID + Status to prevent multiple announcements for the same state
  const lastAnnouncedStatusKeyRef = useRef<string | null>(null);

  // Dynamic SpeechSynthesis States & Hooks
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('cust_voice_name') || '';
    }
    return '';
  });

  const thaiVoices = useMemo(() => {
    return availableVoices.filter(v => 
      v.lang.toLowerCase().replace('_', '-').includes('th') || 
      v.name.toLowerCase().includes('thai') ||
      v.name.toLowerCase().includes('kanya')
    );
  }, [availableVoices]);

  // Load and pre-warm SpeechSynthesis voices
  useEffect(() => {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const voicesList = window.speechSynthesis.getVoices() || [];
        setAvailableVoices(voicesList);
        
        // Find saved or default Thai voice
        if (typeof window !== 'undefined') {
          const savedVoiceName = localStorage.getItem('cust_voice_name');
          if (savedVoiceName) {
            const match = voicesList.find(v => v.name === savedVoiceName);
            if (match) {
              setSelectedVoiceName(match.name);
              return;
            }
          }
        }

        // Try to match Thai language
        const defaultThai = voicesList.find(v => 
          v.lang.toLowerCase().replace('_', '-').includes('th') || 
          v.name.toLowerCase().includes('thai') ||
          v.name.toLowerCase().includes('kanya')
        );
        if (defaultThai) {
          setSelectedVoiceName(defaultThai.name);
        }
      };

      loadVoices();
      
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    }
  }, []);

  const speakThaiText = useCallback((text: string) => {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'th-TH';
        utterance.rate = 1.05; // sweet and natural rate
        utterance.pitch = 1.1; // natural high-ish pitch
        
        let targetVoice = availableVoices.find(v => v.name === selectedVoiceName);
        if (!targetVoice) {
          // Fallback search
          targetVoice = availableVoices.find(v => 
            v.lang.toLowerCase().replace('_', '-').includes('th') || 
            v.name.toLowerCase().includes('thai') ||
            v.name.toLowerCase().includes('kanya')
          );
        }
        
        if (targetVoice) {
          utterance.voice = targetVoice;
          // Sync utterance language with the chosen voice tag (usually th-TH or th_TH)
          utterance.lang = targetVoice.lang;
        } else {
          utterance.lang = 'th-TH';
        }
        
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.error("Speech Synthesis failed:", err);
      }
    }
  }, [availableVoices, selectedVoiceName]);

  const announceOrderStatusChange = useCallback((order: Order, muted: boolean = false) => {
    if (muted) return;

    // First play the chime
    playNotificationChime();
    
    let text = '';
    switch (order.status) {
      case 'pending_payment':
        if (order.paymentMethod === 'promptpay') {
           text = `คิวที่ ${order.queueNumber} กรุณาไปชำระเงินที่หน้าจอมอนิเตอร์นะคะ ขอบคุณค่ะ`;
        }
        break;
      case 'preparing':
        text = `คิวที่ ${order.queueNumber} ออเดอร์ของคุณได้รับการอนุมัติเรียบร้อยแล้วค่ะ ขณะนี้ทางครัวกำลังจัดเตรียมอาหารอย่างสุดฝีมือ รอสักครู่นะคะ`;
        break;
      case 'ready':
        text = `คิวที่ ${order.queueNumber} วุ้นสมุนไพรเสร็จเรียบร้อยแล้วค่ะ เชิญมารับอาหารที่หน้าเคาน์เตอร์ครัวได้เลยค่ะ`;
        break;
      case 'completed':
        text = `เรียบร้อยค่ะ ออเดอร์คิวที่ ${order.queueNumber} ได้ส่งมอบให้กับท่านแล้ว ทานให้อร่อยนะคะ ขอบคุณค่ะ`;
        break;
      default:
        return;
    }

    if (!text) return;

    // Wait a little for chime, then speak in Thai
    setTimeout(() => {
      speakThaiText(text);
    }, 850);
  }, [speakThaiText]);

  useEffect(() => {
    if (activeOrder) {
      const combinedKey = `${activeOrder.id}-${activeOrder.status}`;
      
      // Only announce when status has actually changed and is one of the target statuses
      if (lastAnnouncedStatusKeyRef.current !== combinedKey) {
        const lastKey = lastAnnouncedStatusKeyRef.current;
        lastAnnouncedStatusKeyRef.current = combinedKey;
        
        // If there was a previous state (means this is a transition, not just first load of draft)
        if (lastKey && lastKey.startsWith(activeOrder.id)) {
          announceOrderStatusChange(activeOrder, false);
        } else {
          // If the order was just loaded / refreshed and its status is "ready"
          if (activeOrder.status === 'ready') {
            announceOrderStatusChange(activeOrder, false);
          } else if (activeOrder.status === 'pending_payment' && activeOrder.paymentMethod === 'promptpay') {
             announceOrderStatusChange(activeOrder, false);
          }
        }
      }
    } else {
      lastAnnouncedStatusKeyRef.current = null;
    }
  }, [activeOrder, announceOrderStatusChange]);

  // Filter items
  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') return PRODUCTS;
    return PRODUCTS.filter(p => p.category === selectedCategory);
  }, [selectedCategory]);

  // Calculate cart total
  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  }, [cart]);

  const cartItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  // Add item
  const handleAddToCart = (product: Product) => {
    unlockAudioSystem(); // warm up audio on first user action
    setCart(prevCart => {
      const existing = prevCart.find(item => item.product.id === product.id);
      if (existing) {
        return prevCart.map(item => 
          item.product.id === product.id 
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prevCart, { product, quantity: 1 }];
    });
  };

  // Modify quantity
  const handleUpdateQuantity = (productId: string, delta: number) => {
    setCart(prevCart => {
      return prevCart.map(item => {
        if (item.product.id === productId) {
          const newQty = item.quantity + delta;
          return { ...item, quantity: Math.max(1, newQty) };
        }
        return item;
      }).filter(item => item.quantity > 0);
    });
  };

  // Remove from cart
  const handleRemoveFromCart = (productId: string) => {
    setCart(prevCart => prevCart.filter(item => item.product.id !== productId));
  };

  // Submit order placement
  const handleCheckoutSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (!customerName.trim()) {
      setCheckoutError('กรุณากรอกชื่อของคุณลูกค้าก่อนกดสั่งซื้อค่ะ');
      return;
    }
    if (cart.length === 0) return;

    // Process actual order creation
    const finalOrder = onPlaceOrder(customerName, paymentMethod, cart);
    
    // Clear local form states
    setCart([]);
    setIsCartOpen(false);
    setShowCheckout(false);
    setCheckoutError('');
  };

  const handleReset = () => {
    onResetOrder();
  };

  const categoryIcon = (cat: string) => {
    switch (cat) {
      case 'all': return <span className="text-sm">✨</span>;
      case 'drinks': return <span className="text-sm">🍹</span>;
      case 'desserts': return <span className="text-sm">🍧</span>;
      case 'snacks': return <span className="text-sm">🍪</span>;
      default: return null;
    }
  };

  return (
    <div 
      className="flex flex-col bg-white h-full text-[#2B2825] overflow-hidden relative rounded-2xl border border-stone-200 shadow-sm"
      onClick={unlockAudioSystem}
    >
      
      {/* Scrollable Main Area wrapping either Menu or Active Slip */}
      <div className="flex-1 overflow-y-auto pb-24">
        
        {!activeOrder ? (
          // 📦 --- VIEW 1: PRODUCT BROWSER & CATALOGUE ---
          <div className="p-4 md:p-6 space-y-6">
            
            {/* Banner Cafe Header - Elegant Minimal Soft Clay */}
            <div className="relative overflow-hidden bg-[#FAF8F5] text-stone-800 rounded-2xl p-6 border border-stone-200 flex flex-col items-center text-center">
              <img 
                src="https://i.postimg.cc/4nCtyr0X/d-sin-th-y-ngmi-di-t-ngch-x.png" 
                alt="Dragon Bingfen Logo" 
                className="w-24 h-24 object-contain mb-3 drop-shadow-sm"
              />
              <div className="flex items-center justify-center gap-1.5 bg-[#1F455A]/10 text-[#1F455A] w-fit px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider mb-2 border border-[#1F455A]/20">
                <Sparkles size={11} className="animate-pulse" /> 🌿 วุ้นปิงเฝิ่นโฮมเมด สดใหม่ทุกวัน
              </div>
              <h1 className="text-lg md:text-xl font-extrabold tracking-tight text-stone-850 flex items-center justify-center gap-1.5" id="customer-store-headline">
                DRAGON BINGFEN (龍冰粉)
              </h1>
              <p className="text-xs text-stone-500 font-medium mt-1.5 leading-relaxed max-w-[280px] mx-auto">
                ดับกระหายอย่างละมุนด้วยวุ้นสมุนไพรเสฉวน ราดซอสน้ำตาลโบราณเข้มข้น ทำจากวัตถุดิบและผลไม้สดคัดสรรพิเศษเพื่อดูแลสุขภาพคุณ
              </p>
            </div>

            {/* Product Card Lists */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" id="customer-products-grid">
              {filteredProducts.map((product) => (
                <motion.div
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  key={product.id}
                  className="bg-white border border-stone-200/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm relative overflow-hidden group hover:shadow-md transition-all duration-200"
                >
                  <div className="flex gap-4">
                    {/* Visual Thumb representation */}
                    <div className="w-14 h-14 rounded-xl bg-[#C2593F]/5 text-[#C2593F] flex flex-col items-center justify-center font-bold text-xs shrink-0 border border-[#C2593F]/10 font-mono">
                      <span className="text-[8px] text-stone-400 font-bold leading-none mb-1">ราคา</span>
                      <span className="text-sm leading-none">฿{product.price}</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1">
                        <span className="bg-[#C2593F]/10 text-[#C2593F] text-[9.5px] font-bold px-2 py-0.5 rounded-full">
                          แนะนำ
                        </span>
                        <h3 className="font-bold text-stone-800 text-sm leading-tight">
                          {product.thaiName}
                        </h3>
                      </div>
                      <p className="text-[10px] text-stone-400 font-mono tracking-wide">{product.name}</p>
                      <p className="text-[11.5px] text-stone-500 leading-relaxed pt-1">
                        {product.thaiDescription}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-stone-100">
                    <span className="text-sm font-extrabold text-[#C2593F] font-mono">
                      ฿{product.price}
                    </span>
                    <button
                      onClick={() => handleAddToCart(product)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#C2593F]/5 hover:bg-[#C2593F] text-[#C2593F] hover:text-white border border-[#C2593F]/20 text-xs font-bold transition-all flex items-center gap-1.5"
                    >
                      <span>ใส่ตะกร้า</span>
                      <ShoppingBag size={12} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>

          </div>
        ) : (
          // 📄 --- VIEW 2: ACTIVE ORDER REAL-TIME STATUS & SLIP ---
          <div className="p-4 md:p-6 flex flex-col items-center justify-center min-h-[500px]">
            <div className="w-full text-center max-w-sm mb-4 flex flex-col items-center">
              <span className="inline-flex items-center gap-1.5 bg-[#C2593F]/10 text-[#C2593F] text-[10px] px-3 py-1 rounded-full font-bold border border-[#C2593F]/20 select-none mb-3 animate-china-float">
                <BellRing size={11} className="animate-pulse" /> อัปเดตคิวและจัดเตรียมแบบเรียลไทม์...
              </span>
              <h2 className="text-base font-extrabold text-[#2B2825] tracking-tight">ส่งรายการออเดอร์เรียบร้อยแล้ว</h2>
              <p className="text-[11px] text-stone-500 mt-1 mb-2.5">ออเดอร์ของท่านจะอัปเดตสถานะอัตโนมัติเมื่อร้านค้าจัดเตรียมเสร็จสิ้น</p>
            </div>

            {/* Receipt display, including active state indicator */}
            <ReceiptSlip order={activeOrder} />

            {activeOrder.status === 'pending_payment' && activeOrder.paymentMethod === 'promptpay' && (
              <div className="w-full max-w-sm mt-5 bg-white space-y-5" id="deposit-section-container">
                {/* Visual indicator about active automatic webhook gateway network */}
                {gatewayEnabled && (
                  <div className="bg-emerald-50 border border-emerald-100/85 rounded-2xl p-4 flex gap-3 text-left">
                    <span className="relative flex h-2 w-2 mt-1.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <div className="space-y-0.5">
                      <span className="text-[11.5px] font-black text-emerald-800 flex items-center gap-1">
                        ระบบตรวจสอบยอดโอนอัตโนมัติเปิดใช้งานอยู่นะคะ
                      </span>
                      <p className="text-[10px] text-emerald-600 font-medium leading-relaxed">
                        โอนปุ๊บคิวเริ่มทำเองโดยอัตโนมัติทันที! เพื่อความรวดเร็ว ระบบจะเพิ่มสตางค์เศษทศนิยมเฉพาะออเดอร์นี้ เพื่อให้ยอดฝากของท่านตรงกับยอดชำระ โดยไม่ต้องส่งรูปสลิปแสดงเลยค่ะ
                      </p>
                    </div>
                  </div>
                )}

                <motion.div 
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="bg-[#FAF8F5] rounded-xl p-6 border-2 border-[#C2593F]/50 shadow-md flex flex-col items-center justify-center text-center space-y-4 relative overflow-hidden"
                >
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-[#C2593F]/10 rounded-full blur-2xl pointer-events-none" />
                  
                  <div className="w-16 h-16 bg-[#C2593F]/10 text-[#C2593F] rounded-full flex items-center justify-center animate-pulse">
                    <Monitor size={32} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-stone-800 tracking-tight">กรุณาไปชำระเงินที่หน้าจอมอนิเตอร์</h3>
                    <p className="text-xs text-stone-600 mt-2 leading-relaxed max-w-[200px] mx-auto">
                      ท่านสามารถตรวจสอบยอดเงินรวมและสแกน QR Code สำหรับออเดอร์นี้ได้ที่หน้าจอมอนิเตอร์ของร้านนะคะ
                    </p>
                  </div>
                </motion.div>
              </div>
            )}


            {/* Food success completion banner/modal when food state is ready! */}
            {activeOrder.status === 'ready' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="w-full max-w-sm mt-4 text-center bg-white p-5 rounded-2xl shadow-sm border border-stone-200 flex flex-col items-center justify-center space-y-3"
              >
                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center animate-bounce">
                  <Check size={24} className="text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-stone-800">ออเดอร์ของท่านเสร็จพร้อมหยิบแล้วค่ะ</h3>
                  <p className="text-xs text-stone-500 mt-1">
                    กรุณาเดินถือใบเสร็จคิว <span className="font-mono font-bold text-sm bg-stone-100 border border-stone-200 text-stone-800 px-2 py-0.5 rounded ml-1">{activeOrder.queueNumber}</span> ไปรับอาหารได้เลย
                  </p>
                </div>
              </motion.div>
            )}

            {/* Completed instructions */}
            {(activeOrder.status === 'ready' || activeOrder.status === 'completed') && (
              <button
                onClick={handleReset}
                className="mt-6 font-bold text-xs bg-white text-stone-800 hover:bg-stone-50 border border-stone-200 px-6 py-3 rounded-xl text-center shadow-sm transition-transform hover:scale-[1.02]"
              >
                สั่งเมนูถัดไป
              </button>
            )}

          </div>
        )}

      </div>

      {/* 🧾 --- STICKY FOOTER CART INDICATOR --- */}
      {!activeOrder && cart.length > 0 && (
        <div className="absolute bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-md flex items-center justify-between rounded-b-2xl">
          <div className="flex items-center gap-3">
            <div className="relative">
              <button 
                onClick={() => setIsCartOpen(true)}
                className="p-3 bg-[#C2593F] text-white rounded-xl shadow-md hover:bg-[#913C27] transition-all"
                id="cart-trigger-btn"
              >
                <ShoppingBag size={20} />
              </button>
              <div className="absolute -top-1.5 -right-1.5 bg-[#C2593F] text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center shadow-md">
                {cartItemsCount}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">ตะกร้าสินค้าของคุณ</p>
              <p className="text-sm font-bold text-stone-850 font-mono text-[#C2593F]">฿{cartTotal.toLocaleString()}</p>
            </div>
          </div>

          <button
            onClick={() => {
              setIsCartOpen(false);
              setShowCheckout(true);
            }}
            className="px-6 py-3 bg-[#C2593F] text-white rounded-xl text-xs font-bold shadow-sm hover:bg-[#913C27] hover:scale-[1.01] active:scale-95 transition-all"
            id="order-now-btn"
          >
            ระบุรายละเอียดและชำระค่าสินค้า
          </button>
        </div>
      )}

      {/* 🛒 --- SLIDE OVER: CART DRAWER --- */}
      <AnimatePresence>
        {isCartOpen && (
          <>
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-black/40 z-40 transition-opacity" 
              onClick={() => setIsCartOpen(false)}
            />
            
            {/* Drawer */}
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="absolute bottom-0 left-0 right-0 max-h-[85%] bg-white rounded-t-3xl shadow-2xl z-50 overflow-hidden flex flex-col"
              id="cart-drawer"
            >
              <div className="p-4 border-b flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <ShoppingBag size={18} className="text-amber-600" />
                  <span className="font-extrabold text-sm text-slate-800">รายการในตะกร้า ({cartItemsCount})</span>
                </div>
                <button 
                  onClick={() => setIsCartOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  ปิดหน้าต่าง
                </button>
              </div>

              {/* Items loop */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {cart.map((item) => (
                  <div key={item.product.id} className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div className="flex-1">
                      <h4 className="text-xs font-bold text-slate-800">{item.product.thaiName}</h4>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">฿{item.product.price} / แก้ว</p>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Quantity controls */}
                      <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden font-mono text-xs">
                        <button 
                          onClick={() => handleUpdateQuantity(item.product.id, -1)}
                          className="px-2.5 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        >
                          -
                        </button>
                        <span className="px-2.5 py-1 font-bold">{item.quantity}</span>
                        <button 
                          onClick={() => handleUpdateQuantity(item.product.id, 1)}
                          className="px-2.5 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        >
                          +
                        </button>
                      </div>

                      <button
                        onClick={() => handleRemoveFromCart(item.product.id)}
                        className="text-red-400 hover:text-red-650 p-1 bg-white border border-red-100 rounded-lg hover:shadow-sm"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Grand total & action */}
              <div className="p-4 border-t bg-slate-50 space-y-3">
                <div className="flex justify-between items-center text-sm">
                  <span className="font-medium text-slate-500">ราคารวมทั้งสิ้น:</span>
                  <span className="text-lg font-black text-amber-700 font-mono">฿{cartTotal.toLocaleString()}</span>
                </div>
                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    setShowCheckout(true);
                  }}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
                >
                  ขั้นตอนการสั่งซื้อ ➜
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* 📝 --- CHECKOUT SLIDE OVER / COMPREHENSIVE DIALOG --- */}
      <AnimatePresence>
        {showCheckout && (
          <div className="absolute inset-0 bg-slate-900/40 z-50 flex flex-col justify-end">
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white rounded-t-3xl max-h-[92%] overflow-y-auto p-5 md:p-6 shadow-2xl flex flex-col space-y-4"
              id="checkout-drawer"
            >
              {/* Checkout Form Container */}
              <form onSubmit={handleCheckoutSubmit} className="space-y-4">

                {/* Back / Title */}
                <div className="flex items-center gap-2">
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowCheckout(false);
                    }}
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <h3 className="font-bold text-slate-800 text-sm md:text-base leading-none">กรอกรายละเอียดคำสั่งซื้อ</h3>
                </div>

                <div className="space-y-4 pt-1">
                  {/* Customer Name input */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-605 block col-span-2">
                      ชื่อคุณลูกค้า (สำหรับเรียกคิว) <span className="text-[#C2593F]">*</span>
                    </label>
                    <input 
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        if (checkoutError) setCheckoutError('');
                      }}
                      placeholder="กรุณากรอกชื่อของคุณ เช่น คุณณัฏฐา, สมชาย"
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C2593F]/10 focus:border-[#C2593F] transition-all font-sans text-stone-800"
                      required
                      id="customer-name-input"
                    />
                    {checkoutError && (
                      <div className="flex items-center gap-1.5 p-2 bg-red-50 text-red-600 rounded-xl text-[10px] font-semibold mt-1">
                        <AlertCircle size={12} className="shrink-0 text-red-500" />
                        <span>{checkoutError}</span>
                      </div>
                    )}
                  </div>

                  {/* Payment methods list */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-stone-600 block">วิธีชำระเงิน</label>
                    
                    <div className="grid grid-cols-2 gap-3">
                      {/* Option 1: Cash */}
                      <div 
                        onClick={() => setPaymentMethod('cash')}
                        className={`p-4 rounded-xl border cursor-pointer flex flex-col items-center gap-2.5 transition-all ${
                          paymentMethod === 'cash'
                            ? 'border-[#C2593F] bg-[#C2593F]/5'
                            : 'border-stone-200 bg-white hover:bg-stone-50'
                        }`}
                      >
                        <div className={`p-2 rounded-full ${paymentMethod === 'cash' ? 'bg-[#C2593F]/10 text-[#C2593F]' : 'bg-stone-100 text-stone-400'}`}>
                          <Wallet size={16} />
                        </div>
                        <div className="text-center font-sans">
                          <span className="text-[11px] font-bold text-stone-850 block">💵 จ่ายด้วยเงินสด</span>
                          <span className="text-[9px] text-stone-400 font-medium">จ่ายที่เคาน์เตอร์ร้าน</span>
                        </div>
                      </div>

                      {/* Option 2: QR Transfer */}
                      <div 
                        onClick={() => setPaymentMethod('promptpay')}
                        className={`p-4 rounded-xl border cursor-pointer flex flex-col items-center gap-2.5 transition-all ${
                          paymentMethod === 'promptpay'
                            ? 'border-[#C2593F] bg-[#C2593F]/5'
                            : 'border-stone-200 bg-white hover:bg-stone-50'
                        }`}
                      >
                        <div className={`p-2.5 rounded-full ${paymentMethod === 'promptpay' ? 'bg-[#C2593F]/10 text-[#C2593F]' : 'bg-stone-100 text-stone-400'}`}>
                          <CreditCard size={16} />
                        </div>
                        <div className="text-center font-sans">
                          <span className="text-[11px] font-bold text-stone-850 block">📱 สแกน QR โอน</span>
                          <span className="text-[9px] text-stone-400 font-medium">สแกนชำระพร้อมเพย์</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Summary item detail info */}
                  <div className="bg-stone-50 p-4 rounded-xl text-xs space-y-1.5 border border-stone-200/65">
                    <div className="flex justify-between text-stone-500">
                      <span>จำนวนสินค้า:</span>
                      <span className="font-bold text-stone-700 font-mono">{cartItemsCount} ชิ้น</span>
                    </div>
                    <div className="flex justify-between text-stone-800 pt-1.5 border-t border-stone-150">
                      <span className="font-bold">ราคาที่ต้องชำระ:</span>
                      <span className="font-extrabold text-[#C2593F] font-mono text-sm">฿{cartTotal.toLocaleString()}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 bg-[#C2593F] hover:bg-[#913C27] text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                  >
                    <span>ส่งรายการและยืนยันสั่งซื้อ ➜</span>
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🌟 CUSTOMER THANK YOU POPUP WHEN COMPLETED */}
      <AnimatePresence>
        {activeOrder && activeOrder.status === 'completed' && (
          <div className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm z-55 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="bg-white border border-stone-200 max-w-sm w-full p-6 rounded-2xl relative text-center space-y-5 shadow-xl overflow-hidden font-sans"
              id="customer-thank-you-popup"
            >
              {/* Minimalist background flares */}
              <div className="absolute -right-6 -top-6 w-32 h-32 bg-stone-50 rounded-full blur-2xl pointer-events-none" />

              {/* Success icon */}
              <div className="relative flex justify-center mt-2">
                <div className="w-14 h-14 bg-emerald-50 border border-emerald-100 rounded-full flex items-center justify-center shadow-sm">
                  <Check className="text-2xl text-emerald-600" />
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-lg font-bold text-stone-800 tracking-tight flex items-center justify-center gap-1.5">
                  ขอบคุณที่อุดหนุนค่ะ
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed max-w-[240px] mx-auto">
                  ร้านยินดีให้บริการคำหวานนี้แก่คุณลูกค้า <span className="text-stone-800 font-bold">"{activeOrder.customerName}"</span> นะคะ
                </p>
                <div className="bg-stone-50 p-4 rounded-xl border border-stone-100 inline-block w-full">
                  <span className="text-[10px] text-stone-400 font-medium block uppercase tracking-wide">หมายเลขคิวของคุณ</span>
                  <span className="font-mono text-2xl font-bold text-stone-800 block mt-1">{activeOrder.queueNumber}</span>
                  <span className="text-[10px] font-medium text-emerald-600 block mt-2">รับสินค้าเรียบร้อยแล้ว</span>
                </div>
                <p className="text-[11px] text-stone-400 leading-relaxed px-2">
                  โฮมเมดคัดสรรพิเศษเพื่อบำรุงสุขภาพและดับกระหาย อร่อยเย็นสดชื่น มีความสุขในทุกๆ คำที่เสิร์ฟนะคะ
                </p>
              </div>

              {/* Action details */}
              <button
                type="button"
                onClick={handleReset}
                className="w-full py-3 bg-white text-stone-800 border border-stone-200 hover:bg-stone-50 rounded-xl text-xs font-bold shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-stone-200 flex items-center justify-center"
              >
                <span>สั่งเมนูถัดไป / กลับไปหน้าหลัก</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
