import React, { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { Order } from '../types';
import PromptPayQR from './PromptPayQR';
import { ShoppingBag, ArrowLeft, Check, Zap, Cpu } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  onBackToPortal: () => void;
  promptpayId: string;
  promptpayName: string;
  gatewayEnabled?: boolean;
}

export default function QRMonitorScreen({ onBackToPortal, promptpayId, promptpayName, gatewayEnabled }: Props) {
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);

  useEffect(() => {
    let orderUnsub: (() => void) | null = null;

    // Listen to qrmonitor settings
    const unsubConf = onSnapshot(doc(db, 'settings', 'qrmonitor'), (docSnap) => {
      // Clean up previous order listener if active
      if (orderUnsub) {
        orderUnsub();
        orderUnsub = null;
      }

      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.currentOrderId) {
          // Listen to the order updates in real-time
          orderUnsub = onSnapshot(doc(db, 'orders', data.currentOrderId), (orderSnap) => {
            if (orderSnap.exists()) {
              setCurrentOrder(orderSnap.data() as Order);
            } else {
              setCurrentOrder(null);
            }
          }, (err) => {
            handleFirestoreError(err, OperationType.GET, `orders/${data.currentOrderId}`);
          });
        } else {
          setCurrentOrder(null);
        }
      } else {
        setCurrentOrder(null);
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'settings/qrmonitor');
    });

    return () => {
      unsubConf();
      if (orderUnsub) {
        orderUnsub();
      }
    };
  }, []);

  return (
    <div className="flex flex-col bg-[#FAF8F5] h-screen text-[#2B2825] overflow-hidden">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#C2593F]/10 flex items-center justify-center text-[#C2593F] shadow-sm">
            <ShoppingBag size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-800">
              จอมอนิเตอร์สำหรับลูกค้า (QR Code)
            </h1>
            <p className="text-sm text-stone-500">สแกนชำระเงินผ่านระบบพร้อมเพย์</p>
          </div>
        </div>
        
        <button
          onClick={onBackToPortal}
          className="flex items-center gap-2 px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-sm font-bold transition-colors"
        >
          <ArrowLeft size={16} />
          กลับหน้าหลัก
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-8">
        {!currentOrder ? (
          <div className="text-center text-stone-400 space-y-4">
            <ShoppingBag size={64} className="mx-auto opacity-20" />
            <h2 className="text-2xl font-bold">ยังไม่มีรายการที่ต้องชำระเงิน</h2>
            <p>กรุณารอสักครู่ ทางร้านจะแสดง QR Code เพื่อรับชำระเงิน</p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            key={currentOrder.id}
            className="bg-white p-10 rounded-3xl shadow-xl border border-stone-200 max-w-2xl w-full flex flex-col md:flex-row gap-10 items-center justify-center"
          >
            {/* Left side: Order Info */}
            <div className="flex-1 space-y-6">
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 inline-block">
                <span className="text-xs text-stone-500 font-bold uppercase tracking-wide">หมายเลขคิวของคุณ</span>
                <span className="block text-4xl font-black text-stone-800 mt-1">{currentOrder.queueNumber}</span>
              </div>
              
              <div>
                <h3 className="text-xl font-bold text-stone-800">คุณ {currentOrder.customerName}</h3>
                <p className="text-sm text-stone-500 mt-1">ยอดชำระสุทธิของคุณคือ</p>
                <div className="text-5xl font-black text-[#C2593F] mt-2 tracking-tight">
                  ฿{currentOrder.totalAmount.toLocaleString()}
                </div>
              </div>

              <div className="pt-4 border-t border-stone-200 space-y-2 text-sm text-stone-600">
                {currentOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between font-medium">
                    <span>{item.quantity}x {item.productName}</span>
                    <span>฿{(item.productPrice * item.quantity).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right side: QR or Success */}
            <div className="w-auto flex flex-col items-center">
              {(currentOrder.status === 'pending_payment' || currentOrder.status === 'payment_notified') ? (
                <>
                  <div className="bg-white p-4 rounded-3xl border-2 border-[#1A3860] shadow-sm flex flex-col items-center">
                    <PromptPayQR 
                      amount={currentOrder.totalAmount} 
                      referenceId={currentOrder.id.slice(0, 8)} 
                      promptpayId={promptpayId}
                      promptpayName={promptpayName}
                      gatewayEnabled={gatewayEnabled}
                    />
                    
                    {gatewayEnabled && (
                      <div className="mt-4 flex flex-col items-center gap-1.5 p-2.5 bg-emerald-50/70 rounded-2xl border border-emerald-100 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                            <Zap size={10} className="fill-emerald-500 stroke-0" />
                            ระบบตรวจสอบเครือข่ายธนาคารอัตโนมัติ
                          </span>
                        </div>
                        <p className="text-[9.5px] text-emerald-600 text-center font-medium leading-normal">
                          สแกนโอนแล้ว ระบบธนาคารรับและเปลี่ยนหน้าจอทันที ไม่ต้องส่งกระดาษสลิปค่ะ
                        </p>
                      </div>
                    )}
                  </div>
                  
                  {currentOrder.status === 'payment_notified' && (
                    <div className="mt-6 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold animate-pulse">
                      ✓ ส่งสลิปเรียบร้อย กำลังรอตรวจสอบ
                    </div>
                  )}
                </>
              ) : (
                <div className="bg-emerald-50 p-10 rounded-3xl border border-emerald-100 flex flex-col items-center text-center space-y-4">
                  <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center animate-bounce">
                    <Check size={40} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-emerald-700 mt-2">ชำระเงินสำเร็จ</h3>
                    <p className="text-emerald-600 mt-1 font-medium">ร้านค้ารับยอดเรียบร้อยแล้ว ขอบคุณที่อุดหนุนค่ะ</p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
