import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { money } from '@/lib/format';

export function upiLink(upiId: string, payee: string, paise: number, note: string) {
  const params = new URLSearchParams({ pa: upiId, pn: payee, am: (paise / 100).toFixed(2), cu: 'INR', tn: note });
  // UPI apps expect %20, not +, for spaces.
  return `upi://pay?${params.toString().replaceAll('+', '%20')}`;
}

/** A UPI QR with the exact amount, so the customer types nothing. */
export function UpiQr({ upiId, payee, amount, note }: { upiId: string; payee: string; amount: number; note: string }) {
  const [src, setSrc] = useState('');
  const link = upiLink(upiId, payee, amount, note);
  useEffect(() => {
    let current = true;
    void QRCode.toDataURL(link, { width: 440, margin: 1, errorCorrectionLevel: 'M' }).then((url) => { if (current) setSrc(url); });
    return () => { current = false; };
  }, [link]);
  return (
    <figure className="flex items-center gap-4 rounded-lg border border-line p-3">
      {src ? <img src={src} alt={`UPI QR code for ${money(amount)}`} className="size-36" /> : <div className="size-36 bg-ground" />}
      <figcaption>
        <p className="text-xl font-semibold">{money(amount)}</p>
        <p className="text-sm break-all text-ink-2">{upiId}</p>
        <p className="mt-1 text-sm text-ink-2">Check the credit in your UPI app or soundbox before you save the bill.</p>
      </figcaption>
    </figure>
  );
}
