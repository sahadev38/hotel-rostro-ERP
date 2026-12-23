import { Printer, X } from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { MEAL_PLAN_INFO } from '../utils/hotel';
import { adToBs } from '../utils/nepal';
import type { GuestKycRecord, HotelReservation } from '../types';

interface GuestGrcModalProps {
  reservation: HotelReservation;
  kycOverride?: Partial<GuestKycRecord>;
  onClose: () => void;
}

export function GuestGrcModal({ reservation, kycOverride, onClose }: GuestGrcModalProps) {
  const { settings, formatMoney } = useRestaurant();
  const { roomTypes, kycRecords } = useHotel();

  const roomType = roomTypes.find((rt) => rt.id === reservation.roomTypeId);
  const storedKyc = kycRecords.find((k) => k.reservationId === reservation.id);
  const kyc = kycOverride ? { ...storedKyc, ...kycOverride } : storedKyc;
  const checkInBs = reservation.checkInBs || adToBs(reservation.checkInDate).iso;
  const checkOutBs = adToBs(reservation.checkOutDate).iso;

  return (
    <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
        <div className="px-5 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between print:hidden">
          <h3 className="font-display font-bold text-sm text-[#121A16]">
            Guest Registration Card (GRC) — Room #{reservation.roomNumber}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 GRC
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#EFF4F1] text-[#4B5B54] cursor-pointer"
              aria-label="Close GRC"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="p-8 space-y-6 text-[#121A16] print-area">
          <div className="flex items-start justify-between border-b-2 border-[#121A16] pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {settings.restaurantName}
              </h1>
              <p className="text-xs text-[#4B5B54]">{settings.address}</p>
              <p className="text-xs text-[#4B5B54] font-mono">
                {settings.phone ? `Tel: ${settings.phone}` : ''}
                {settings.email ? ` · ${settings.email}` : ''}
                {settings.taxId ? ` · PAN/VAT: ${settings.taxId}` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-sm font-bold uppercase tracking-wider text-[#047857]">
                Guest Registration Card
              </p>
              <p className="font-mono text-xs text-[#4B5B54]">Ref: {reservation.reservationNo}</p>
              <p className="font-mono text-xs font-bold mt-1">
                Room #{reservation.roomNumber} · {roomType?.name || 'Standard'}
              </p>
            </div>
          </div>

          {/* Stay Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-[#DCE3DF] rounded-lg p-3.5 bg-[#F6F8F7]">
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Arrival (AD / BS)</p>
              <p className="font-mono font-bold">{reservation.checkInDate}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">BS {checkInBs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Departure (AD / BS)</p>
              <p className="font-mono font-bold">{reservation.checkOutDate}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">BS {checkOutBs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Guests / Plan</p>
              <p className="font-mono font-bold">
                {reservation.adults}A{reservation.children > 0 ? ` + ${reservation.children}C` : ''} · {reservation.nights}N
              </p>
              <p className="text-[10px] text-[#047857] font-semibold">
                {MEAL_PLAN_INFO[reservation.mealPlan].short}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Tariff / Night</p>
              <p className="font-mono font-bold">{formatMoney(reservation.nightlyRateNpr)}</p>
              <p className="text-[10px] text-[#4B5B54]">13% VAT Inclusive</p>
            </div>
          </div>

          {/* Guest Identity & KYC Grid */}
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#047857]">
              Guest Information &amp; Statutory KYC (Nepal Police / Tourism Register)
            </h2>
            <table className="w-full text-xs border border-[#DCE3DF]">
              <tbody>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold w-1/4">Full Name</td>
                  <td className="px-3 py-2 w-1/4">{reservation.guestName}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold w-1/4">Phone / WhatsApp</td>
                  <td className="px-3 py-2 font-mono w-1/4">{reservation.guestPhone || '____________'}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Nationality</td>
                  <td className="px-3 py-2">{reservation.nationality} ({reservation.isForeign ? 'Foreign' : 'Domestic'})</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">ID Document Type</td>
                  <td className="px-3 py-2">{kyc?.idType || 'Citizenship / Passport'}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">ID / Passport No.</td>
                  <td className="px-3 py-2 font-mono">{kyc?.idNumber || '________________'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Purpose of Visit</td>
                  <td className="px-3 py-2">{kyc?.purpose || 'Tourism / Business'}</td>
                </tr>
                {(reservation.isForeign || kyc?.visaNumber) && (
                  <tr className="border-b border-[#DCE3DF]">
                    <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Visa No. / Expiry</td>
                    <td className="px-3 py-2 font-mono">
                      {kyc?.visaNumber || '________'} / {kyc?.visaExpiry || '________'}
                    </td>
                    <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Port of Entry</td>
                    <td className="px-3 py-2">{kyc?.entryPort || 'TIA Kathmandu'}</td>
                  </tr>
                )}
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Arriving From</td>
                  <td className="px-3 py-2">{kyc?.comingFrom || '________________'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Proceeding To</td>
                  <td className="px-3 py-2">{kyc?.goingTo || '________________'}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Company / Group</td>
                  <td className="px-3 py-2">{reservation.groupName || 'Individual Guest'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Vehicle No.</td>
                  <td className="px-3 py-2 font-mono">{kyc?.vehicleNo || '________________'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Terms & House Rules */}
          <div className="space-y-1.5 text-[11px] text-[#4B5B54] leading-relaxed border-t border-[#DCE3DF] pt-4">
            <p className="font-bold text-[#121A16] uppercase tracking-wider text-[10px]">
              Terms, Check-Out Policy &amp; House Rules
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                Standard check-in time is <strong>{settings.checkInTime || '14:00'}</strong> and check-out time is{' '}
                <strong>{settings.checkOutTime || '12:00'}</strong>. Late check-out is subject to room availability and extra charges.
              </li>
              <li>
                All displayed tariffs include <strong>13% VAT</strong>. Per Nepal Supreme Court ruling, no mandatory service charge is levied; gratuities are strictly voluntary.
              </li>
              <li>
                Management is not responsible for cash, jewellery, or valuables left unattended outside the room safe or front-desk deposit.
              </li>
              <li>
                Valid Government Photo ID / Passport &amp; Visa copy is mandatory for all adult guests per Department of Tourism &amp; District Police regulations.
              </li>
              <li>
                Guests agree to settle any room extras, minibar, laundry, or restaurant charges before departure. Any damage to hotel property will be billed to the room folio.
              </li>
            </ul>
          </div>

          {/* Signature Boxes */}
          <div className="grid grid-cols-2 gap-10 pt-8">
            <div className="text-center">
              <div className="border-t border-[#121A16] pt-2 text-xs font-semibold">
                Guest Signature
              </div>
              <p className="text-[10px] text-[#6D7D76] mt-0.5">I have read and agree to the house rules &amp; tariff.</p>
            </div>
            <div className="text-center">
              <div className="border-t border-[#121A16] pt-2 text-xs font-semibold">
                Front Desk / Receptionist Signature
              </div>
              <p className="text-[10px] text-[#6D7D76] mt-0.5">ID verified &amp; key card issued.</p>
            </div>
          </div>

          {settings.wifiSsid && (
            <div className="text-center text-[10px] font-mono text-[#4B5B54] border-t border-dashed border-[#DCE3DF] pt-3">
              Guest Wi-Fi: <strong>{settings.wifiSsid}</strong>
              {settings.wifiPassword ? ` · Password: ${settings.wifiPassword}` : ' (Open)'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
