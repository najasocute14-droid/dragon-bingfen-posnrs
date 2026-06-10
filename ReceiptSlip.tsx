/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Order, OrderStatus } from '../types';
import { Check, ClipboardList, Clock, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

interface ReceiptSlipProps {
  order: Order;
  showStatusBanner?: boolean;
}

export default function ReceiptSlip({ order, showStatusBanner = true }: ReceiptSlipProps) {
  const [isPrinting, setIsPrinting] = useState(true);

  useEffect(() => {
    setIsPrinting(true);
    
    // Play printer sound
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        const ctx = new AudioContextClass();
        const startTime = ctx.currentTime;
        
        // Simulate printer mechanical sound for 3 seconds
        for (let i = 0; i < 30; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          
          osc.type = 'square';
          osc.frequency.value = 300 + (Math.random() * 100); 
          
          const time = startTime + (i * 0.1);
          
          osc.connect(gain);
          gain.connect(ctx.destination);
          
          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(0.03, time + 0.02); // VERY quiet volume to not hurt ears
          gain.gain.linearRampToValueAtTime(0, time + 0.08);
          
          osc.start(time);
          osc.stop(time + 0.1);
        }
      }
    } catch {
      // Ignore if user hasn't interacted with document
    }

    const timer = setTimeout(() => {
      setIsPrinting(false);
    }, 3000); // 3 seconds print animation
    return () => clearTimeout(timer);
  }, [order.id]);
  
  // Convert ISO string to beautiful Thai localized date-time
  const formatThaiDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }) + ' น.';
    } catch {
      return 'วันเวลาปัจจุบัน';
    }
  };

  // Status mapping to Thai terms & design elements
  const getStatusDetails = (status: OrderStatus) => {
    switch (status) {
      case 'pending_payment':
        return order.paymentMethod === 'cash' 
          ? { text: 'กำลังรอชำระเงินสดหน้าร้าน', color: 'bg-amber-100 text-amber-800 border-amber-300', icon: Clock }
          : { text: 'ลูกค้ากำลังสแกนโอนเงิน', color: 'bg-blue-100 text-blue-800 border-blue-300', icon: Clock };
      case 'payment_notified':
        return { text: 'แจ้งโอนเงินแล้ว รอยืนยัน', color: 'bg-purple-100 text-purple-800 border-purple-300', icon: ClipboardList };
      case 'preparing':
        return { text: 'ร้านค้ารับยอดแล้ว • กำลังทำอาหาร', color: 'bg-yellow-100 text-yellow-800 border-yellow-300', icon: Sparkles, spin: true };
      case 'ready':
        return { text: 'ปรุงเสร็จแล้ว! • กรุณามารับ', color: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-extrabold shadow-sm animate-pulse', icon: Check };
      case 'completed':
        return { text: 'เสร็จสิ้นเรียบร้อย (รับสินค้าแล้ว)', color: 'bg-slate-100 text-slate-800 border-slate-300', icon: Check };
    }
  };

  const statusInfo = getStatusDetails(order.status);
  const StatusIcon = statusInfo.icon;

  return (
    <div className="relative w-full max-w-sm mx-auto select-none font-sans text-slate-800" id={`receipt-printer-container-${order.id}`}>
      
      {/* 📟 MINI PHYSICAL PRINTER LID AND CASING */}
      <motion.div 
        animate={isPrinting ? {
          y: [0, -0.7, 0.7, -0.7, 0.7, 0],
          x: [0, 0.3, -0.3, 0.3, -0.3, 0]
        } : {}}
        transition={{
          repeat: Infinity,
          duration: 0.1,
        }}
        className="bg-stone-850 text-stone-100 text-[10px] font-mono p-2.5 rounded-t-2xl border-b border-stone-950 flex items-center justify-between shadow-lg relative z-15 select-none"
      >
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            {isPrinting ? (
              <>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </>
            ) : (
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            )}
          </span>
          <span className="font-extrabold tracking-wider uppercase text-[9px]">
            {isPrinting ? '📟 เครื่องกำลังจัดพิมพ์... / PRINTING' : '📟 พิมพ์บิลสำเร็จ / ONLINE'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[8px] bg-stone-900 px-2 py-0.5 rounded border border-stone-750 font-semibold">
          <span className="text-stone-400">PAPER:</span>
          <span className={isPrinting ? 'text-amber-400 font-bold animate-pulse' : 'text-emerald-400 font-bold'}>
            {isPrinting ? 'FEED' : 'READY'}
          </span>
        </div>
      </motion.div>

      {/* Printer slit gap with deep drop shadows */}
      <div className="bg-stone-950 h-3 relative z-15 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] border-b border-stone-900/60" />

      {/* Viewport content clipping area for receipt rollout */}
      <div className="overflow-hidden bg-[#fafafa]/20 rounded-b-2xl border-x border-b border-stone-200/80 shadow-2xl relative">
        <motion.div
          key={order.id}
          initial={{ y: '-100%', opacity: 0.95 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{
            duration: 3.0,
            ease: [0.15, 0.85, 0.35, 1], // steady feed ease
          }}
          className="bg-white"
        >
          {/* Decorative top ribbon representing the active status (printed on the roll) */}
          {showStatusBanner && (
            <div className={`py-2 px-4 border-b flex items-center justify-center gap-1.5 text-xs font-semibold ${statusInfo.color}`}>
              <StatusIcon size={14} className={statusInfo.spin ? "animate-spin" : ""} />
              <span>{statusInfo.text}</span>
            </div>
          )}

          {/* Actual paper slip with thermal style */}
          <div id={`slip-${order.id}`} className="relative p-6 bg-stone-50/20 shadow-inner">
            {/* Paper top tooth line decoration in pure CSS/SVG */}
            <div className="absolute top-0 left-0 right-0 h-1 flex overflow-hidden">
              {Array.from({ length: 16 }).map((_, i) => (
                <div key={i} className="flex-1 h-2 bg-slate-100 rounded-full -translate-y-1" />
              ))}
            </div>

            {/* Cafe/Shop Header */}
            <div className="text-center mt-3 pt-2">
              <h2 className="text-xl font-bold tracking-tight text-slate-800 uppercase flex items-center justify-center gap-1">
                ใบเสร็จรับเงิน
              </h2>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide">วุ้นสมุนไพรและขนมหวานสไตล์เสฉวนโบราณ</p>
              <p className="text-[9px] text-slate-400 font-mono mt-0.5">บริการด้วยความใส่ใจและประณีต</p>
            </div>

            {/* Splitting divider line */}
            <div className="border-t border-dashed border-slate-300 my-4" />

            {/* Queue and Order ID Highlight */}
            <div className="flex justify-between items-center bg-slate-100/70 p-3 rounded-xl mb-4">
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">คิวออเดอร์</span>
                <span className="text-xl font-extrabold text-slate-800 font-mono">{order.queueNumber}</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">หมายเลขออเดอร์</span>
                <span className="text-xs font-mono font-bold text-slate-700">{order.id}</span>
              </div>
            </div>

            {/* Customer name and pay info */}
            <div className="space-y-1.5 text-xs mb-4">
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">ชื่อผู้สั่งซื้อ:</span>
                <span className="font-bold text-slate-800">{order.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">วันที่สั่งอาหาร:</span>
                <span className="font-mono text-slate-600">{formatThaiDate(order.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">การชำระเงิน:</span>
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  {order.paymentMethod === 'cash' ? '💵 เงินสด' : '📱 โอนเงิน (PromptPay)'}
                </span>
              </div>
            </div>

            {/* Items separator */}
            <div className="border-t border-dashed border-slate-300 my-4" />
            <span className="text-[10px] font-extrabold text-slate-400 tracking-wider uppercase block mb-2">รายการที่สั่ง</span>

            {/* Item table list */}
            <div className="space-y-3">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-start text-xs">
                  <div className="flex-1 pr-4">
                    <p className="font-semibold text-slate-800 leading-tight">{item.productName}</p>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                      <span>฿{item.productPrice} แก้ว</span>
                      <span>x</span>
                      <span className="font-bold text-slate-600 font-mono">{item.quantity} ชิ้น</span>
                    </div>
                  </div>
                  <span className="font-semibold text-slate-800 font-mono">
                    ฿{(item.productPrice * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            {/* Total price section */}
            <div className="border-t border-dashed border-slate-300 my-4" />
            
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500">
                <span>จำนวนทั้งหมด:</span>
                <span className="font-bold font-mono">
                  {order.items.reduce((acc, curr) => acc + curr.quantity, 0)} ชิ้น
                </span>
              </div>
              <div className="flex justify-between text-base font-black text-slate-900 pt-1">
                <span>ราคารวมทั้งสิ้น:</span>
                <span className="font-mono text-lg text-emerald-600">
                  ฿{order.totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Thermal Barcode Stamp */}
            <div className="border-t border-dashed border-slate-300 my-4" />
            
            <div className="flex flex-col items-center justify-center py-2">
              {/* Mock barcode bars */}
              <div className="flex items-center justify-center gap-0.5 h-7 w-2/3 overflow-hidden opacity-80">
                {Array.from({ length: 32 }).map((_, i) => {
                  const weights = [1, 2, 3, 1, 4, 1, 2, 1, 3, 2];
                  const w = weights[i % weights.length];
                  const colors = ['bg-slate-800', 'bg-slate-300', 'bg-slate-800', 'bg-slate-900'];
                  return (
                    <div 
                      key={i} 
                      className={`h-full ${colors[i % colors.length]}`} 
                      style={{ width: `${w}px` }} 
                    />
                  );
                })}
              </div>
              <span className="text-[8px] font-mono text-slate-400 tracking-widest mt-1">
                *{order.id.slice(4)}-{order.createdAt.slice(14, 19).replace(':', '')}*
              </span>
            </div>

            {/* Visual slip image rendering if uploaded */}
            {order.slipImage && (
              <div className="mt-4 pt-4 border-t border-dashed border-slate-300 flex flex-col items-center">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-2">หลักฐานสลิปโอนเงิน</span>
                <img 
                  src={order.slipImage} 
                  alt="หลักฐานสลิปโอนเงิน" 
                  referrerPolicy="no-referrer"
                  className="max-h-56 max-w-full rounded-lg border border-slate-200 object-contain shadow-sm"
                />
              </div>
            )}

            {/* Friendly greeting */}
            <div className="text-center text-[10px] text-slate-400 mt-4 leading-relaxed font-medium">
              <p>❤️ ทำด้วยความใส่ใจ สวนผสมธรรมชาติแท้ ❤️</p>
              <p className="mt-0.5">กรุณาแจ้งหมายเลขคิวเพื่อรับถ้วยของหวานของคุณ</p>
            </div>

            {/* Paper jagged bottom edge shape */}
            <div className="absolute bottom-0 left-0 right-0 h-1.5 flex overflow-hidden translate-y-1 bg-white">
              {Array.from({ length: 16 }).map((_, i) => (
                <div key={i} className="flex-1 h-3 bg-stone-100 rounded-full rotate-45 border-slate-200" />
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
