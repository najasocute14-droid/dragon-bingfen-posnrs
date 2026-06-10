/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect } from 'react';
import { Order } from '../types';
import ReceiptSlip from './ReceiptSlip';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Clock, CheckCircle2, Sparkles, RefreshCw, X, Receipt, Check, Play, BellRing, LogOut, Smartphone, Monitor,
  Copy, Link2, Zap, Shield, Database, AlertCircle
} from 'lucide-react';

interface MerchantScreenProps {
  orders: Order[];
  onApprovePayment: (orderId: string) => void;
  onCompleteOrder: (orderId: string) => void;
  onArchiveOrder: (orderId: string) => void;
  onResetAllData: () => void;
  onLogout?: () => void;
  promptpayId: string;
  promptpayName: string;
  onUpdatePromptPaySettings: (
    newId: string, 
    newName: string,
    gatewayEnabled?: boolean,
    gatewayProvider?: 'kplus' | 'easyslip' | 'slipok' | 'demo',
    gatewayApiKey?: string,
    gatewayMerchantId?: string
  ) => void;
  onShowQr?: (orderId: string) => void;
  onSwitchToMonitor?: () => void;
  gatewayEnabled?: boolean;
  gatewayProvider?: 'kplus' | 'easyslip' | 'slipok' | 'demo';
  gatewayApiKey?: string;
  gatewayMerchantId?: string;
}

export default function MerchantScreen({
  orders,
  onApprovePayment,
  onCompleteOrder,
  onArchiveOrder,
  onResetAllData,
  onLogout,
  promptpayId,
  promptpayName,
  onUpdatePromptPaySettings,
  onShowQr,
  onSwitchToMonitor,
  gatewayEnabled,
  gatewayProvider,
  gatewayApiKey,
  gatewayMerchantId
}: MerchantScreenProps) {
  const [selectedOrderForSlip, setSelectedOrderForSlip] = useState<Order | null>(null);
  const [successApproveSlip, setSuccessApproveSlip] = useState<Order | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [tempPpId, setTempPpId] = useState(promptpayId);
  const [tempPpName, setTempPpName] = useState(promptpayName);

  // Auto payment confirmations state
  const [tempGatewayEnabled, setTempGatewayEnabled] = useState(gatewayEnabled || false);
  const [tempGatewayProvider, setTempGatewayProvider] = useState<'kplus' | 'easyslip' | 'slipok' | 'demo'>(gatewayProvider || 'demo');
  const [tempGatewayApiKey, setTempGatewayApiKey] = useState(gatewayApiKey || '');
  const [tempGatewayMerchantId, setTempGatewayMerchantId] = useState(gatewayMerchantId || '');

  // Webhook Simulator State
  const [simulatorOrderId, setSimulatorOrderId] = useState<string>('');
  const [simulatorAmount, setSimulatorAmount] = useState<string>('');
  const [simulatorStatus, setSimulatorStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [simulatorError, setSimulatorError] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setTempPpId(promptpayId);
    setTempPpName(promptpayName);
    setTempGatewayEnabled(gatewayEnabled || false);
    setTempGatewayProvider(gatewayProvider || 'demo');
    setTempGatewayApiKey(gatewayApiKey || '');
    setTempGatewayMerchantId(gatewayMerchantId || '');
  }, [promptpayId, promptpayName, gatewayEnabled, gatewayProvider, gatewayApiKey, gatewayMerchantId]);

  useEffect(() => {
    if (confirmReset) {
      const timer = setTimeout(() => setConfirmReset(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [confirmReset]);

  // Webhook Simulator trigger handler
  const handleTriggerWebhookSimulation = async () => {
    if (!simulatorOrderId) {
      setSimulatorError('กรุณาเลือกออเดอร์ในคิวสแกนจ่ายก่อนจำลองชำระเงินค่ะ');
      setSimulatorStatus('error');
      return;
    }
    
    setSimulatorStatus('sending');
    setSimulatorError('');
    
    try {
      const response = await fetch('/api/webhook/payment-received', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          orderId: simulatorOrderId,
          amount: simulatorAmount ? Number(simulatorAmount) : undefined,
          provider: tempGatewayProvider,
          transactionId: 'TXN-SIM-' + Math.floor(Math.random() * 10000000)
        })
      });
      
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ในการรับส่ง Webhook');
      }
      
      setSimulatorStatus('success');
      setSimulatorOrderId('');
      setSimulatorAmount('');
      setTimeout(() => {
        setSimulatorStatus('idle');
      }, 4000);
    } catch (err: any) {
      setSimulatorError(err instanceof Error ? err.message : String(err));
      setSimulatorStatus('error');
    }
  };

  // Stats Calculations
  const stats = useMemo(() => {
    const todayOrders = orders;
    const active = todayOrders.filter(o => o.status !== 'completed' && o.status !== 'ready').length;
    const totalSales = todayOrders
      .filter(o => o.status !== 'pending_payment' && o.status !== 'payment_notified')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    const cashSales = todayOrders
      .filter(o => o.paymentMethod === 'cash' && o.status !== 'pending_payment')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    const transferSales = todayOrders
      .filter(o => o.paymentMethod === 'promptpay' && o.status !== 'pending_payment' && o.status !== 'payment_notified')
      .reduce((sum, o) => sum + o.totalAmount, 0);

    return {
      activeCount: active,
      totalSales,
      cashSales,
      transferSales,
      totalOrdersCount: todayOrders.length
    };
  }, [orders]);

  // Grouped active queues
  const awaitingPayment = useMemo(() => {
    return orders.filter(o => o.status === 'pending_payment' || o.status === 'payment_notified');
  }, [orders]);

  const activePreparing = useMemo(() => {
    return orders.filter(o => o.status === 'preparing');
  }, [orders]);

  const readyToServe = useMemo(() => {
    return orders.filter(o => o.status === 'ready');
  }, [orders]);

  const handleApproveAction = (order: Order) => {
    onApprovePayment(order.id);
    // When merchant approves, we flash the success slip popup as requested! ("ร้านค้าจะกดชำระแล้วจะมีสลิปเด้งขึ้นมา")
    const updatedOrder = { ...order, status: 'preparing' as const };
    setSuccessApproveSlip(updatedOrder);
  };

  return (
    <div className="flex flex-col bg-stone-50 text-stone-850 h-full overflow-hidden rounded-2xl relative border border-stone-200 shadow-md">
      
      {/* 🚀 --- DASHBOARD METRICS HEADER --- */}
      <div className="px-5 py-4 border-b border-stone-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C2593F] animate-pulse" />
            <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500">รายงานหลังร้าน / อัปเดตแบบเรียลไทม์</span>
          </div>
          <h1 className="text-base font-bold tracking-tight text-stone-800 flex items-center gap-2" id="merchant-dashboard-headline">
            ระบบจัดการรายการหลังร้าน (Kitchen & Orders)
          </h1>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Change this screen/device to QR Monitor */}
          {onSwitchToMonitor && (
            <button
              type="button"
              onClick={onSwitchToMonitor}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A3860]/10 hover:bg-[#1A3860]/20 text-[#1A3860] border border-[#1A3860]/20 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <Monitor size={12} />
              <span>สลับจอนี้เป็นมอนิเตอร์ QR</span>
            </button>
          )}

          {/* Open Customer Screen in new tab */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.open(window.location.pathname + '?mode=customer', '_blank')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/60 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
              title="เปิดดูหน้าร้าน"
            >
              <Smartphone size={12} />
              <span className="hidden sm:inline">เปิดหน้าร้านลูกค้า (แท็บใหม่)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const url = window.location.origin + window.location.pathname + '?mode=customer';
                navigator.clipboard.writeText(url);
                alert('คัดลอกลิ้งค์สำหรับลูกค้าแล้ว นำไปสร้าง QR Code ได้เลยค่ะ');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
              title="คัดลอกลิ้งค์นี้ไปทำ QR Code ให้ลูกค้าสแกน"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-link"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              <span>คัดลอกลิ้งค์ (ทำ QR)</span>
            </button>
          </div>

          {/* Open QR Monitor in new tab */}
          <button
            type="button"
            onClick={() => window.open(window.location.pathname + '?mode=qr-monitor', '_blank')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            <Smartphone size={12} />
            <span>เปิดหน้ามอนิเตอร์ (แท็บใหม่)</span>
          </button>

          {/* Quick Config settings button for PromptPay */}
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#004e8b] border border-blue-200 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            <Receipt size={12} />
            <span>⚙️ ตั้งค่าพร้อมเพย์ร้าน ({promptpayId})</span>
          </button>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200/60 text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <LogOut size={12} />
              <span>ออกจากระบบ (Exit Panel)</span>
            </button>
          )}

          {/* Quick Clear Database button */}
          <button
            type="button"
            onClick={() => {
              if (confirmReset) {
                onResetAllData();
                setSelectedOrderForSlip(null);
                setSuccessApproveSlip(null);
                setConfirmReset(false);
              } else {
                setConfirmReset(true);
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${
              confirmReset 
                ? 'bg-amber-500 hover:bg-amber-600 border-amber-600 text-white animate-pulse' 
                : 'border-stone-200 hover:border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-600'
            }`}
          >
            <RefreshCw size={12} className={confirmReset ? 'animate-spin' : ''} />
            <span>{confirmReset ? '⚠️ ยืนยันล้างข้อมูลทั้งหมด (คลิกอีกครั้ง)' : 'เริ่มต้นบริการใหม่ (Reset Demo)'}</span>
          </button>
        </div>
      </div>

      {/* 💰 --- METRICS CARDS BLOCK --- */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white border-b border-stone-200 p-4 shrink-0">
        <div className="bg-[#FAF8F5] p-3 rounded-xl border border-stone-200/60">
          <span className="text-[10px] text-stone-500 font-bold block">ยอดขายสะสมทั้งหมด</span>
          <span className="text-base font-bold text-stone-800 font-mono block mt-0.5">
            ฿{stats.totalSales.toLocaleString()}
          </span>
          <span className="text-[9px] text-stone-400 font-semibold">(ยอดโอน & เงินสด)</span>
        </div>
        <div className="bg-[#FAF8F5] p-3 rounded-xl border border-stone-200/60">
          <span className="text-[10px] text-stone-500 font-bold block">ชำระด้วยเงินสด</span>
          <span className="text-sm font-bold text-stone-700 font-mono block mt-0.5">
            ฿{stats.cashSales.toLocaleString()}
          </span>
        </div>
        <div className="bg-[#FAF8F5] p-3 rounded-xl border border-stone-200/60">
          <span className="text-[10px] text-stone-500 font-bold block">ชำระด้วยสแกนโอน</span>
          <span className="text-sm font-bold text-[#C2593F] font-mono block mt-0.5">
            ฿{stats.transferSales.toLocaleString()}
          </span>
        </div>
        <div className="bg-[#FAF8F5] p-3 rounded-xl border border-stone-200/60">
          <span className="text-[10px] text-stone-500 font-bold block">รายการเตรียมในครัว</span>
          <span className="text-sm font-bold text-stone-700 block mt-0.5">{stats.activeCount} ออเดอร์</span>
        </div>
      </div>

      {/* 📋 --- THREE-COLUMN ORDER QUEUE --- */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden flex p-4 gap-4 bg-stone-50/50" id="merchant-queues-wrapper">
        
        {/* COLUMN 1: PENDING PAYMENTS & TRANSFERS */}
        <div className="flex-1 min-w-[310px] max-w-[380px] flex flex-col bg-white rounded-2xl border border-stone-200">
          <div className="p-3 border-b border-stone-200 flex items-center justify-between text-xs font-bold bg-stone-50 rounded-t-2xl text-stone-700">
            <span>ตรวจสอบและอนุมัติจ่ายเงิน</span>
            <span className="px-2 py-0.5 rounded-full bg-stone-200 text-[10px] text-stone-600 font-mono font-bold">
              {awaitingPayment.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {awaitingPayment.length === 0 ? (
              <div className="h-40 flex flex-col items-center justify-center text-center text-xs text-stone-400">
                <Clock size={20} className="mb-2 opacity-40 text-stone-500" />
                <p>ไม่มีออเดอร์ค้างตรวจสอบ</p>
              </div>
            ) : (
              awaitingPayment.map((order) => {
                const isTransferNotified = order.status === 'payment_notified';
                return (
                  <div 
                    key={order.id} 
                    className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all relative ${
                      isTransferNotified 
                        ? 'bg-[#FAF8F5] border-[#C2593F] shadow-sm animate-pulse-soft' 
                        : 'bg-white border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    {/* Top Order Row */}
                    <div className="flex justify-between items-start">
                      <div>
                        {/* Queue Indicator Badge */}
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-750 text-xs font-mono font-bold border border-stone-200/85">
                          คิวออเดอร์ {order.queueNumber}
                        </span>
                        <h4 className="font-bold text-stone-800 text-xs mt-2 flex items-center gap-1.5">
                          ผู้สั่ง: {order.customerName}
                          <button 
                            onClick={() => setSelectedOrderForSlip(order)}
                            className="p-1 hover:bg-stone-100 rounded text-stone-500 hover:text-stone-850"
                            title="ดูใบสำคัญ"
                          >
                            <Receipt size={12} />
                          </button>
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono text-stone-400">#{order.id.slice(0, 8)}</span>
                    </div>

                    {/* Compact Items List */}
                    <div className="my-2.5 space-y-1 pl-1 text-xs text-stone-600">
                      {order.items.map((item, id) => (
                        <div key={id} className="flex justify-between font-medium">
                          <span>{item.quantity}x {item.productName}</span>
                        </div>
                      ))}
                    </div>

                    {/* Sub action or alert info depending on user behavior */}
                    <div className="border-t border-stone-100 pt-2.5 flex items-center justify-between gap-2 mt-1">
                      <div>
                        <span className="text-[9px] text-stone-400 block font-bold">ยอดรอตรวจรับ</span>
                        <span className="text-xs font-mono font-bold text-stone-700">฿{order.totalAmount}</span>
                      </div>

                      {/* Cash Handover Confirmation CTA */}
                      {order.paymentMethod === 'cash' ? (
                        <button
                          onClick={() => handleApproveAction(order)}
                          className="px-3 py-1.5 rounded-lg bg-[#C2593F] hover:bg-[#913C27] text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-1"
                        >
                          <Check size={12} />
                          <span>รับแล้ว (รับเงินสด)</span>
                        </button>
                      ) : (
                        // PromptPay Transfer Confirmation CTA
                        <div className="flex flex-col items-end gap-1.5 w-full">
                          {onShowQr && (
                            <button
                              onClick={() => onShowQr(order.id)}
                              className="w-full px-2 py-1.5 bg-[#1A3860] hover:bg-[#0F223D] text-white rounded-lg text-[10px] font-bold shadow-sm transition-colors cursor-pointer text-center flex items-center justify-center gap-1"
                            >
                              <Smartphone size={12} />
                              แสดง QR ที่มอนิเตอร์
                            </button>
                          )}
                          <button
                            onClick={() => handleApproveAction(order)}
                            className="w-full px-2 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[10px] font-bold shadow-sm transition-all flex items-center justify-center gap-1"
                          >
                            <Check size={12} />
                            <span>รับเงินแล้ว / เริ่มทำ</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Customer transfer alert notification flag */}
                    {isTransferNotified && (
                      <div className="absolute -top-2 -right-1 flex items-center gap-1 bg-[#C2593F] text-white text-[9px] font-bold px-2 py-0.5 rounded-md shadow-sm">
                        <span className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                        <span>แจ้งโอนเงินแล้ว</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* COLUMN 2: ACTIVE KITCHEN PREPARATION */}
        <div className="flex-1 min-w-[310px] max-w-[380px] flex flex-col bg-white rounded-2xl border border-stone-200">
          <div className="p-3 border-b border-stone-200 flex items-center justify-between text-xs font-bold bg-stone-50 rounded-t-2xl text-stone-700">
            <span>กำลังเตรียมอาหาร (Preparing)</span>
            <span className="px-2 py-0.5 rounded-full bg-stone-200 text-[10px] text-stone-600 font-mono font-bold">
              {activePreparing.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {activePreparing.length === 0 ? (
              <div className="h-40 flex flex-col items-center justify-center text-center text-xs text-stone-400">
                <Play size={20} className="mb-2 opacity-40 text-stone-500" />
                <p>หมวดปรุงขนมว่างเปล่า</p>
                <p className="text-[10px] text-stone-400 mt-1">ยืนยันการชำระเงินเพื่อเริ่มปรุง</p>
              </div>
            ) : (
              activePreparing.map((order) => (
                <div 
                  key={order.id} 
                  className="p-3.5 rounded-xl border border-stone-200 bg-white flex flex-col justify-between"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      {/* Queue Indicator Badge */}
                      <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-750 text-xs font-mono font-bold border border-stone-200/85">
                        คิวออเดอร์ {order.queueNumber}
                      </span>
                      <h4 className="font-bold text-stone-800 text-xs mt-2 flex items-center gap-1.5">
                        ผู้สั่ง: {order.customerName}
                        <button 
                          onClick={() => setSelectedOrderForSlip(order)}
                          className="p-1 hover:bg-stone-100 rounded text-stone-500 hover:text-stone-850 font-medium"
                        >
                          <Receipt size={12} />
                        </button>
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-stone-500">
                      {order.paymentMethod === 'cash' ? '💵 เงินสด' : '📱 โอนเงิน'}
                    </span>
                  </div>

                  {/* Cooking Checklist items */}
                  <div className="my-3 space-y-2 border-t border-b border-stone-100 py-2.5">
                    {order.items.map((item, id) => (
                      <div key={id} className="flex items-center justify-between text-xs text-stone-750">
                        <span className="font-bold text-stone-800">{item.quantity}x {item.productName}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-stone-400 font-mono font-semibold">อ้างอิง: #{order.id.slice(0, 8)}</span>
                    <button
                      onClick={() => onCompleteOrder(order.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shadow-sm transition-all flex items-center gap-1"
                    >
                      <CheckCircle2 size={12} />
                      <span>ปรุงเสร็จแล้ว ➜</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* COLUMN 3: READY / ARCHIVED LIST */}
        <div className="flex-1 min-w-[310px] max-w-[380px] flex flex-col bg-white rounded-2xl border border-stone-200">
          <div className="p-3 border-b border-stone-200 flex items-center justify-between text-xs font-bold bg-stone-50 rounded-t-2xl text-stone-700">
            <span>พร้อมเสิร์ฟรอรับ (Ready to Serve)</span>
            <span className="px-2 py-0.5 rounded-full bg-stone-200 text-[10px] text-stone-600 font-mono font-bold">
              {readyToServe.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {readyToServe.length === 0 ? (
              <div className="h-40 flex flex-col items-center justify-center text-center text-xs text-stone-400">
                <CheckCircle2 size={20} className="mb-2 opacity-40 text-stone-500" />
                <p>หน้าร้านไม่มีออเดอร์คอยเสิร์ฟ</p>
              </div>
            ) : (
              readyToServe.map((order) => (
                <div 
                  key={order.id} 
                  className="p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/20 flex flex-col justify-between"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-mono font-bold border border-emerald-250">
                        คิวของหวาน {order.queueNumber}
                      </span>
                      <h4 className="font-bold text-stone-800 text-xs mt-2">
                        ผู้สั่ง: {order.customerName}
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-600 animate-pulse">ปรุงเสร็จแล้ว ✨</span>
                  </div>

                  <div className="my-2.5 text-xs text-stone-700 font-semibold pl-1">
                    {order.items.map((item, id) => (
                      <span key={id} className="block">{item.quantity}x {item.productName}</span>
                    ))}
                  </div>

                  <div className="border-t border-stone-100 pt-2 flex items-center justify-between mt-1">
                    <button 
                      onClick={() => setSelectedOrderForSlip(order)}
                      className="text-[10px] text-stone-600 hover:underline flex items-center gap-1 font-bold"
                    >
                      <Receipt size={12} />
                      <span>พิมพ์สลิปรับบิล</span>
                    </button>

                    <button
                      onClick={() => onArchiveOrder(order.id)}
                      className="px-3.5 py-1.5 bg-stone-800 hover:bg-stone-900 text-white rounded-lg text-[9.5px] font-bold transition-all"
                    >
                      ส่งถึงมือคุณลูกค้าเรียบร้อย ✔
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* 🧾 --- SUCCESS SLIP OVERLAY DIALOG --- */}
      <AnimatePresence>
        {successApproveSlip && (
          <div 
            onClick={() => setSuccessApproveSlip(null)}
            className="fixed inset-0 bg-slate-900/60 z-[9999] flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto cursor-pointer"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-stone-200 max-w-sm w-full p-5 rounded-3xl relative text-center space-y-3.5 shadow-xl text-stone-850 my-auto max-h-[90vh] flex flex-col overflow-y-auto"
              id="approved-success-slip"
            >
              {/* Close Button at top right for absolute redundancy on desktop */}
              <button 
                onClick={() => setSuccessApproveSlip(null)}
                className="absolute top-4 right-4 p-1 rounded-full text-stone-400 hover:text-stone-750 hover:bg-stone-100 cursor-pointer"
                type="button"
                title="ปิด"
              >
                <X size={16} />
              </button>

              <div className="w-11 h-11 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-full flex items-center justify-center mx-auto shrink-0">
                <Check size={20} />
              </div>
              
              <div className="shrink-0">
                <h3 className="text-sm font-bold text-stone-850">💰 ตรวจรับเงินและอนุมัติผลิตแล้ว!</h3>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  ระบบได้บันทึกการส่งยอด ออเดอร์และสลิปถูกส่งตรงเข้าฝ่ายผลิตของพ่อครัวเรียบร้อยแล้ว
                </p>
              </div>

              {/* Thermal Slip (Make this scrollable and constrained) */}
              <div className="text-left py-1 text-stone-850 max-h-[38vh] overflow-y-auto border border-stone-100 rounded-xl p-2 bg-stone-50 shadow-inner">
                <ReceiptSlip order={successApproveSlip} showStatusBanner={false} />
              </div>

              <div className="flex gap-2 shrink-0 pt-1">
                <button
                  type="button"
                  onClick={() => setSuccessApproveSlip(null)}
                  className="w-full py-2.5 bg-[#C2593F] hover:bg-[#913C27] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow active:scale-95"
                >
                  ปิดหน้าต่างและเริ่มปรุงเมนูอื่นถัดไป
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 📄 ---- OPTIONAL DETAILED THERMAL SLIP OVERLAY CLIENT ---- */}
      <AnimatePresence>
        {selectedOrderForSlip && (
          <div 
            onClick={() => setSelectedOrderForSlip(null)}
            className="fixed inset-0 bg-slate-900/60 z-[9999] flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto cursor-pointer"
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-stone-200 rounded-3xl p-5 text-center shadow-xl max-w-xs md:max-w-sm w-full relative space-y-3.5 my-auto max-h-[90vh] flex flex-col overflow-y-auto"
              id="view-slip-overlay"
            >
              <button 
                onClick={() => setSelectedOrderForSlip(null)}
                className="absolute top-4 right-4 p-1 rounded-full text-stone-400 hover:text-stone-750 hover:bg-stone-100 cursor-pointer"
                type="button"
                title="ปิด"
              >
                <X size={16} />
              </button>

              <h3 className="font-bold text-sm text-stone-800 flex items-center justify-center gap-1.5 pt-1 shrink-0">
                <Receipt size={16} className="text-stone-600" /> บิลคิวออเดอร์ {selectedOrderForSlip.queueNumber}
              </h3>

              {/* Thermal Slip (Make this scrollable and constrained) */}
              <div className="text-left font-sans text-stone-800 max-h-[38vh] overflow-y-auto border border-stone-100 rounded-xl p-2 bg-stone-50 shadow-inner">
                <ReceiptSlip order={selectedOrderForSlip} showStatusBanner={true} />
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrderForSlip(null)}
                className="w-full py-2.5 bg-stone-800 text-white hover:bg-stone-900 text-xs font-bold rounded-xl transition-all cursor-pointer shadow active:scale-95 shrink-0"
              >
                ปิดรายการตัวอย่างบิล
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ⚙️ ---- PROMPTPAY & AUTO WEBHOOK GATEWAY SETTINGS MODAL INTERFACE ---- */}
      <AnimatePresence>
        {showSettingsModal && (
          <div className="fixed inset-0 bg-slate-900/65 z-[9999] flex items-center justify-center p-2.5 md:p-4 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white border border-stone-200 rounded-3xl p-5 md:p-7 shadow-2xl max-w-xl w-full relative space-y-5 max-h-[88vh] overflow-y-auto"
              id="promptpay-settings-modal"
            >
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full text-stone-400 hover:text-stone-750 hover:bg-stone-100 cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>

              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 bg-[#004e8b]/10 text-[#004e8b] px-3 py-1 rounded-full text-xs font-bold font-sans">
                  <Zap size={12} className="animate-pulse" /> ระบบชำระเงินอัจฉริยะ (Smart POS Pay)
                </div>
                <h3 className="font-extrabold text-lg text-stone-850 flex items-center justify-center gap-2 mt-1">
                  <span>⚙️ ตั้งค่าระบบรับเงินและยืนยันยอดอัตโนมัติ</span>
                </h3>
                <p className="text-xs text-stone-500">
                  กำหนดค่าพร้อมเพย์ร้านค้า พร้อมเชื่อมต่อระบบ API Webhook ตรวจสอบยอดเงินอัจฉริยะแบบไม่ต้องดูสลิป
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdatePromptPaySettings(
                    tempPpId, 
                    tempPpName, 
                    tempGatewayEnabled, 
                    tempGatewayProvider, 
                    tempGatewayApiKey, 
                    tempGatewayMerchantId
                  );
                  setShowSettingsModal(false);
                }}
                className="space-y-5 pt-1 text-left font-sans"
              >
                {/* SECTION 1: Standard PromptPay Info */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-3.5">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                    <span className="w-5 h-5 rounded bg-[#004e8b] text-white flex items-center justify-center font-bold text-xs">P</span>
                    <h4 className="text-xs font-black text-stone-800 uppercase tracking-wider">ส่วนที่ 1: ข้อมูลแสดง QR Code พร้อมเพย์ร้าน</h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        เบอร์พร้อมเพย์ / เลขผู้เสียภาษี:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="เช่น 0918888888 หรือ 1200100xxxxxx"
                        value={tempPpId}
                        onChange={(e) => setTempPpId(e.target.value)}
                        className="w-full px-3.5 py-1.5 rounded-xl text-stone-850 bg-white border border-stone-200 focus:outline-none focus:border-[#004e8b] text-xs font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        ชื่อบัญชีผู้รับโอนเงิน (แสดงบนคิวอาร์):
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="ใส่ชื่อ-นามสกุล หรือชื่อร้าน"
                        value={tempPpName}
                        onChange={(e) => setTempPpName(e.target.value)}
                        className="w-full px-3.5 py-1.5 rounded-xl text-stone-850 bg-white border border-stone-200 focus:outline-none focus:border-[#004e8b] text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: Auto Payment Checking Gateway via Webhook */}
                <div className="bg-blue-50/45 rounded-2xl p-4 border border-blue-100 space-y-4">
                  <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                    <div className="flex items-center gap-1.5">
                      <Shield size={14} className="text-[#004e8b]" />
                      <h4 className="text-xs font-black text-[#004e8b] uppercase tracking-wider">ส่วนที่ 2: ระบบตรวจเช็คสัญญาณยอดฝากอัตโนมัติ</h4>
                    </div>
                    
                    {/* Toggle Switch */}
                    <button
                      type="button"
                      onClick={() => setTempGatewayEnabled(!tempGatewayEnabled)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${tempGatewayEnabled ? 'bg-emerald-500' : 'bg-slate-350'}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${tempGatewayEnabled ? 'translate-x-5' : 'translate-x-0'}`}
                      />
                    </button>
                  </div>

                  {tempGatewayEnabled ? (
                    <div className="space-y-4 animate-fade-in">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-700 block">
                            ระบบธนาคาร/ผู้ให้บริการ API:
                          </label>
                          <select
                            value={tempGatewayProvider}
                            onChange={(e) => setTempGatewayProvider(e.target.value as any)}
                            className="w-full px-3 py-1.5 rounded-xl text-stone-800 bg-white border border-stone-200 focus:outline-none focus:border-[#004e8b] text-xs font-bold"
                          >
                            <option value="demo">Demo Simulator (ระบบทดสอบจำลองภาพเสมือน)</option>
                            <option value="kplus">K-Plus (ธนาคารกสิกรไทย / K-Merchant)</option>
                            <option value="easyslip">EasySlip (บริการลูปตั๋วสัญญาสลิป)</option>
                            <option value="slipok">SlipOK API (เกตเวย์ความเร็วสูง)</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-stone-700 block">
                            Merchant ID / เลขประจำตัวร้านเกตเวย์:
                          </label>
                          <input
                            type="text"
                            placeholder="ระบบจำลองเว้นว่างได้ หรือระบุ ID"
                            value={tempGatewayMerchantId}
                            onChange={(e) => setTempGatewayMerchantId(e.target.value)}
                            className="w-full px-3.5 py-1.5 rounded-xl text-stone-800 bg-white border border-stone-200 focus:outline-none focus:border-[#004e8b] text-xs font-bold"
                          />
                        </div>

                        <div className="space-y-1 md:col-span-2">
                          <label className="text-[11px] font-bold text-stone-700 block">
                            API Key / Private Secret Token คีย์เข้ารหัส:
                          </label>
                          <input
                            type="password"
                            placeholder="ระบุ Private Key เพื่อรับสัญญาณความปลอดภัยสูงสุด"
                            value={tempGatewayApiKey}
                            onChange={(e) => setTempGatewayApiKey(e.target.value)}
                            className="w-full px-3.5 py-1.5 rounded-xl text-stone-800 bg-white border border-stone-200 focus:outline-none focus:border-[#004e8b] text-xs font-mono font-bold"
                          />
                        </div>
                      </div>

                      {/* Display the Webhook Endpoint URL to Copy */}
                      <div className="bg-white p-3 rounded-xl border border-blue-100 flex flex-col gap-1.5">
                        <span className="text-[10px] font-bold text-stone-500 uppercase flex items-center gap-1">
                          <Link2 size={10} /> แدرسรับสัญญาณ Webhook URL (นำจุดคัดลอกนี้ไปเซ็ตในระบบ KPlus/EasySlip):
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={typeof window !== 'undefined' ? `${window.location.origin}/api/webhook/payment-received` : '/api/webhook/payment-received'}
                            className="flex-1 px-2.5 py-1 text-[10px] text-blue-800 font-mono bg-blue-50/50 border border-blue-100/80 rounded focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const url = typeof window !== 'undefined' ? `${window.location.origin}/api/webhook/payment-received` : '/api/webhook/payment-received';
                              navigator.clipboard.writeText(url);
                              setCopiedUrl(true);
                              setTimeout(() => setCopiedUrl(false), 2000);
                            }}
                            className="p-1.5 hover:bg-stone-100 text-stone-600 rounded transition"
                          >
                            {copiedUrl ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>

                      {/* Webhook Simulator Action Form */}
                      <div className="bg-[#FAF8F5] p-3 rounded-xl border border-stone-200 flex flex-col gap-2.5">
                        <span className="text-[10px] font-bold text-[#004e8b] uppercase tracking-wide flex items-center gap-1 border-b border-stone-200 pb-1.5">
                          <Database size={11} className="text-orange-500" /> เครื่องมือยิงจำลองสัญญาณ API Webhook ตรวจยอดเงินสำเร็จ:
                        </span>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-stone-500">เลือกออเดอร์ในคิวสแตนด์บายจำลองจ่ายเงิน:</label>
                            <select
                              value={simulatorOrderId}
                              onChange={(e) => {
                                const oid = e.target.value;
                                setSimulatorOrderId(oid);
                                const order = orders.find(o => o.id === oid);
                                if (order) {
                                  setSimulatorAmount(String(order.totalAmount));
                                }
                              }}
                              className="w-full p-1 text-[11px] text-stone-800 bg-white border border-stone-200 rounded focus:outline-none font-medium"
                            >
                              <option value="">-- เลือกออเดอร์ในคิวสแกนจ่าย --</option>
                              {orders.filter(o => o.status === 'pending_payment' || o.status === 'payment_notified').map(o => (
                                <option key={o.id} value={o.id}>
                                  คิว {o.queueNumber} - คุณ{o.customerName} (฿{o.totalAmount})
                                </option>
                              ))}
                              {orders.filter(o => o.status === 'pending_payment' || o.status === 'payment_notified').length === 0 && (
                                <option value="" disabled>* ยังไม่มีออเดอร์ค้างจ่ายในขณะนี้ *</option>
                              )}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-stone-500">จำนวนยอดเงินรับฝาก (THB):</label>
                            <input
                              type="number"
                              placeholder="ยอดเงินสอดคล้องออเดอร์"
                              value={simulatorAmount}
                              onChange={(e) => setSimulatorAmount(e.target.value)}
                              className="w-full px-2 py-1 text-[11px] text-stone-800 bg-white border border-stone-200 rounded focus:outline-none font-mono"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2.5 pt-1.5 border-t border-stone-200/50">
                          {simulatorStatus === 'success' ? (
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 animate-pulse">
                              ✓ ส่งสัญญาณรับเงินสำเร็จ! จอมอนิเตอร์อัปเดตสถานะปรุงอาหารทันทีแล้วค่ะ!
                            </span>
                          ) : simulatorStatus === 'error' ? (
                            <span className="text-[10px] text-red-500 font-bold flex items-center gap-1 max-w-[200px] truncate">
                              <AlertCircle size={10} /> {simulatorError || 'ยิงจำลองขัดข้อง'}
                            </span>
                          ) : (
                            <span className="text-[10px] text-stone-500 font-medium">
                              * กดเพื่อทดสอบทันทีโดยไม่ต้องส่งสลิปจริง
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={simulatorStatus === 'sending' || !simulatorOrderId}
                            onClick={handleTriggerWebhookSimulation}
                            className="px-3.5 py-1.5 rounded-lg bg-[#004e8b] hover:bg-[#003865] disabled:bg-slate-300 text-white text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1 active:scale-95 disabled:pointer-events-none"
                          >
                            {simulatorStatus === 'sending' ? (
                              <>
                                <RefreshCw size={11} className="animate-spin" />
                                กำลังทดสอบ...
                              </>
                            ) : (
                              <>
                                <Zap size={11} />
                                จำลอง Webhook สำเร็จ
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-500 border border-dashed border-stone-200 p-2 text-center rounded-xl bg-white select-none">
                      🔒 ระบบกึ่งอัตโนมัติ (ปัจจุบัน): ลูกค้าต้องชำระเงินและยื่นแนบสลิปผ่านทางหน้าเว็บเพื่อให้ร้านค้าทำการตรจจสอบด้วยมือหรือ AI slip verification
                    </p>
                  )}
                </div>

                {/* Submits and dismisses */}
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    className="w-1/2 py-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 text-xs font-semibold cursor-pointer transition-all"
                  >
                    ยกเลิก (Cancel)
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 py-2.5 rounded-xl bg-stone-850 hover:bg-stone-900 text-white text-xs font-bold shadow transition-all active:scale-95 cursor-pointer"
                  >
                    บันทึกข้อมูล (Save)
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
