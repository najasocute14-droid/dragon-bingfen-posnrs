/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

interface PromptPayQRProps {
  amount: number;
  referenceId: string;
  promptpayId: string;
  promptpayName: string;
  gatewayEnabled?: boolean;
}

// TLV String helper
function clen(val: string): string {
  return String(val.length).padStart(2, '0');
}

// CRC-16-CCITT Checker for EMVCo standard (Polynomial: 0x1021, Seed: 0xFFFF)
function crc16(str: string): number {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc = crc << 1;
      }
    }
  }
  return crc & 0xFFFF;
}

// EMVCo Payload generator for PromptPay transfers
export function generatePromptPayPayload(target: string, amount?: number): string {
  // Sanitize input number - remove dashes, spaces, underscores
  const sanitizeTarget = target.replace(/[-_ ]/g, '').trim();
  
  let formattedTarget = sanitizeTarget;
  let targetType: 'MSISDN' | 'NATID' = sanitizeTarget.length >= 13 ? 'NATID' : 'MSISDN';
  
  if (targetType === 'MSISDN') {
    let number = sanitizeTarget;
    // Standard Thai phone format to MSISDN prefix standard (66...)
    if (number.startsWith('0')) {
      number = number.slice(1);
    }
    if (!number.startsWith('66')) {
      number = '66' + number;
    }
    formattedTarget = '00' + number;
    formattedTarget = formattedTarget.padStart(13, '0');
  }

  // Segment 29: PromptPay AID tag and number target
  const tagAID = '00' + clen('A000000677010111') + 'A000000677010111';
  const subTag = targetType === 'MSISDN' ? '01' : '02';
  const tagTarget = subTag + clen(formattedTarget) + formattedTarget;
  
  const value29 = tagAID + tagTarget;
  const tag29 = '29' + clen(value29) + value29;

  let parts = [
    '000201',    // Payload Format Indicator
    '010212',    // Point of Initiation Method: 12 (Dynamic)
    tag29,       // Merchant Account Identification info
    '5303764',   // Currency: THB (764)
  ];

  if (amount !== undefined && amount > 0) {
    const amountStr = amount.toFixed(2);
    parts.push('54' + clen(amountStr) + amountStr);
  }

  parts.push('5802TH'); // Country Code: TH

  const basePayload = parts.join('') + '6304';
  const crcSum = crc16(basePayload);
  const finalPayload = basePayload + crcSum.toString(16).toUpperCase().padStart(4, '0');
  
  return finalPayload;
}

export default function PromptPayQR({ amount, referenceId, promptpayId, promptpayName, gatewayEnabled }: PromptPayQRProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Use default sandbox info if PromptPay ID is empty
    const activePpId = promptpayId.trim() || '0918888888';
    const finalPayload = generatePromptPayPayload(activePpId, amount);

    // Dynamic width of canvas
    const size = 260;
    
    QRCode.toCanvas(canvas, finalPayload, {
      width: size,
      margin: 1,
      color: {
        dark: '#01224d', // Elegant PromptPay Navy Blue
        light: '#FFFFFF'
      }
    }, (err) => {
      if (err) {
        console.error('QR rendering error:', err);
        return;
      }

      // Draw beautiful brand overlays on top of the rendered QR code
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw stylized boundary markers
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(3, 3, size - 6, size - 6);

      // Draw beautiful center PromptPay Mini Logo badge
      const badgeSize = 38;
      const badgeX = (size - badgeSize) / 2;
      const badgeY = (size - badgeSize) / 2;

      // Draw white background card for PromptPay badge
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(badgeX, badgeY, badgeSize, badgeSize, 5);
      } else {
        ctx.rect(badgeX, badgeY, badgeSize, badgeSize);
      }
      ctx.fill();

      // Draw blue outline border
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#00539c';
      ctx.stroke();

      // Draw stylized droplets logo representing PromptPay
      ctx.fillStyle = '#00539c'; // Blue
      ctx.beginPath();
      ctx.arc(badgeX + 14, badgeY + 19, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff7000'; // Amber/Orange
      ctx.beginPath();
      ctx.arc(badgeX + 24, badgeY + 19, 5, 0, Math.PI * 2);
      ctx.fill();

      // Text "PP" inside the blue section
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 8px system-ui, sans-serif';
      ctx.fillText('PP', badgeX + 9, badgeY + 22);
    });

  }, [amount, promptpayId]);

  return (
    <div id="promptpay-qr-card" className="flex flex-col items-center bg-white border-2 border-dashed border-blue-200 p-5 rounded-2xl shadow-xl max-w-sm mx-auto">
      {/* Brand Header */}
      <div className="w-full bg-[#004e8b] text-white flex flex-col items-center justify-center py-2 px-6 rounded-xl mb-4">
        <div className="flex items-center gap-2">
          {/* Mock prompt pay branding bar */}
          <div className="w-5 h-5 flex items-center justify-center font-bold text-xs rounded bg-white text-[#004e8b]">
            P
          </div>
          <span className="font-extrabold text-sm tracking-wide">PromptPay</span>
        </div>
        <span className="text-[10px] text-blue-100 uppercase font-medium tracking-widest mt-0.5">Thai QR Payment</span>
      </div>

      {/* QR Code Container */}
      <div className="relative p-2 bg-white rounded-lg border border-slate-100">
        <canvas ref={canvasRef} className="w-[180px] h-[180px] md:w-[220px] md:h-[220px]" />
        
        {/* Dynamic Scan Border Deco */}
        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-blue-500 rounded-tl"></div>
        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-blue-500 rounded-tr"></div>
        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-blue-500 rounded-bl"></div>
        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-blue-500 rounded-br"></div>
      </div>

      {/* Payment Details */}
      <div className="w-full text-center mt-3 font-sans">
        <p className="text-[11px] text-slate-700 font-bold block truncate">ชื่อผู้รับ: {promptpayName}</p>
        <p className="text-[10px] text-[#004e8b] font-mono font-bold mt-0.5" id="display-promptpay-id">
          PromptPay ID: {promptpayId || '091-888-8888'}
        </p>
        <span className="text-2xl font-black text-stone-850 font-mono tracking-tight block mt-1">
          ฿{amount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
        <p className="text-[9px] text-slate-400 font-mono mt-1">Ref ID: {referenceId}</p>
      </div>

      {/* Instruction Tip */}
      <div className="w-full mt-4 flex items-center justify-center gap-2 border-t border-slate-100 pt-3 md:pt-4">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
        <span className="text-[11px] text-slate-600 font-semibold font-sans">
          {gatewayEnabled 
            ? "เมื่อโอนเสร็จสิ้น ระบบจะตรวจสอบยอดเงินให้อัตโนมัติ" 
            : "สแกน QR เพื่อชำระเงิน"
          }
        </span>
      </div>
    </div>
  );
}
