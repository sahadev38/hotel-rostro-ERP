import { useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../types';
import { exportReorderSheet, exportRestaurantWorkbook } from '../utils/excelEngine';
import {
  adToBs,
  buildAggregatorBreakdown,
  getBsFiscalYear,
  getFiscalMonthOptions,
  getNextVatReturnMonthLabel,
} from '../utils/nepal';

import { AgingReportPanel, ReconciliationPanel } from './AccountingExtras';
import { ProfitabilityPanel } from './ProfitabilityPanel';

type AcctTab =
  | 'pnl'
  | 'profitability'
  | 'sales_reg'
  | 'purchase_reg'
  | 'credit_notes'
  | 'aging'
  | 'reconcile'
  | 'aggregators'
  | 'expenses'
  | 'shift'
  | 'tax'
  | 'daybook';

export function AccountingView() {
  const {
    menu,
    modifiers,
    orders,
    inventory,
    recipes,
    expenses,
    shifts,
    tables,
    coupons,
    suppliers,
    purchases,
    customers,
    creditNotes,
    khataLedger,
    wastageLogs,
    auditLogs,
    staffAttendance,
    staffAdvances,
    branches,
    activeBranchId,
    settings,
    formatMoney,
    saveExpense,
    deleteExpense,
    saveShiftClose,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<AcctTab>('pnl');
  const [bsMonthFilter, setBsMonthFilter] = useState<string>('all');

  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Produce');
  const [expVendor, setExpVendor] = useState('');
  const [expVendorPan, setExpVendorPan] = useState('');
  const [expBillNo, setExpBillNo] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expTax, setExpTax] = useState('');
  const [expMethod, setExpMethod] = useState<'cash' | 'card' | 'bank' | 'fonepay' | 'esewa' | 'khalti'>('cash');
  const [expRef, setExpRef] = useState('');

  const [openingFloat, setOpeningFloat] = useState(5000);
  const [countedCash, setCountedCash] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');

  const fiscalMonths = useMemo(() => getFiscalMonthOptions(), []);
  const currentBs = useMemo(() => adToBs(new Date()), []);
  const activeMonthNum = bsMonthFilter === 'all' ? currentBs.month : Number(bsMonthFilter);
  const menuCostMap = useMemo(() => new Map(menu.map((m) => [m.sku, m.cost])), [menu]);

  const inSelectedMonth = (dateInput: Date | string) => {
    if (bsMonthFilter === 'all') return true;
    return adToBs(dateInput).month === Number(bsMonthFilter);
  };

  const fOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          inSelectedMonth(o.createdAt) &&
          (activeBranchId === 'all' || !o.branchId || o.branchId === activeBranchId)
      ),
    [orders, bsMonthFilter, activeBranchId]
  );
  const fExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          inSelectedMonth(e.date) &&
          (activeBranchId === 'all' || !e.branchId || e.branchId === activeBranchId)
      ),
    [expenses, bsMonthFilter, activeBranchId]
  );
  const fPurchases = useMemo(
    () => purchases.filter((p) => p.status !== 'cancelled' && inSelectedMonth(p.orderDate || p.createdAt)),
    [purchases, bsMonthFilter]
  );
  const fCreditNotes = useMemo(
    () => creditNotes.filter((cn) => inSelectedMonth(cn.adDate || cn.createdAt)),
    [creditNotes, bsMonthFilter]
  );
  const fKhataCollected = useMemo(
    () =>
      khataLedger
        .filter((k) => k.type === 'payment' && inSelectedMonth(k.adDate || k.createdAt))
        .reduce((s, k) => s + k.amount, 0),
    [khataLedger, bsMonthFilter]
  );

  const metrics = useMemo(() => {
    const valid = fOrders.filter((o) => o.status !== 'cancelled');
    const grossSales = valid.reduce((s, o) => s + o.subtotal, 0);
    const discounts = valid.reduce((s, o) => s + o.discount, 0);
    const netRevenue = grossSales - discounts;
    const cogs = valid.reduce(
      (s, o) =>
        s +
        o.items.reduce((is, line) => {
          const unitCost = line.unitCost ?? menuCostMap.get(line.sku) ?? 0;
          return is + unitCost * line.qty;
        }, 0),
      0
    );
    const grossProfit = netRevenue - cogs;
    const totalExpenses = fExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;

    const outputTax = valid.reduce((s, o) => s + o.tax, 0);
    const creditNoteVat = fCreditNotes.reduce((s, cn) => s + cn.vatAmount, 0);
    const inputTaxExp = fExpenses.reduce((s, e) => s + e.taxAmount, 0);
    const inputTaxPo = fPurchases.reduce((s, p) => s + p.taxAmount, 0);
    const inputTax = inputTaxExp + inputTaxPo;
    const tipsTotal = valid.reduce((s, o) => s + (o.tip ?? 0), 0);

    const paid = valid.filter((o) => o.paymentStatus === 'paid');
    const cashSales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'cash') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.cashPaid ?? 0);
      return s;
    }, 0);
    const cardSales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'card') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.cardPaid ?? 0);
      return s;
    }, 0);
    const fonepaySales = paid.reduce((s, o) => {
      if (o.paymentMethod === 'fonepay') return s + o.total;
      if (o.paymentMethod === 'split') return s + (o.digitalPaid ?? 0);
      return s;
    }, 0);
    const esewaSales = paid.reduce((s, o) => (o.paymentMethod === 'esewa' ? s + o.total : s), 0);
    const khaltiSales = paid.reduce((s, o) => (o.paymentMethod === 'khalti' ? s + o.total : s), 0);
    const bankSales = paid.reduce((s, o) => (o.paymentMethod === 'bank' ? s + o.total : s), 0);
    const onlineSales = paid.reduce((s, o) => (o.paymentMethod === 'online' ? s + o.total : s), 0);
    const khataIssued = valid
      .filter((o) => o.paymentMethod === 'khata')
      .reduce((s, o) => s + o.total, 0);

    const cashExpenses = fExpenses
      .filter((e) => e.paymentMethod === 'cash')
      .reduce((s, e) => s + e.amount, 0);

    const bySource = {
      storefront: valid.filter((o) => o.source === 'storefront').reduce((s, o) => s + o.total, 0),
      table_qr: valid.filter((o) => o.source === 'table_qr').reduce((s, o) => s + o.total, 0),
      pos: valid.filter((o) => o.source === 'pos').reduce((s, o) => s + o.total, 0),
    };

    const byExpCat = new Map<string, number>();
    fExpenses.forEach((e) => {
      byExpCat.set(e.category, (byExpCat.get(e.category) ?? 0) + e.amount);
    });

    const foodmanduGross = valid
      .filter((o) => o.deliveryChannel === 'foodmandu')
      .reduce((s, o) => s + o.total, 0);
    const pathaoGross = valid
      .filter((o) => o.deliveryChannel === 'pathao')
      .reduce((s, o) => s + o.total, 0);

    return {
      orderCount: valid.length,
      grossSales,
      discounts,
      netRevenue,
      cogs,
      grossProfit,
      grossMarginPct: netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0,
      totalExpenses,
      netProfit,
      netMarginPct: netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0,
      outputTax,
      creditNoteVat,
      inputTax,
      netTaxPayable: outputTax - creditNoteVat - inputTax,
      tipsTotal,
      cashSales,
      cardSales,
      fonepaySales,
      esewaSales,
      khaltiSales,
      bankSales,
      onlineSales,
      khataIssued,
      cashExpenses,
      expectedCash: openingFloat + cashSales - cashExpenses,
      bySource,
      byExpCat: Array.from(byExpCat.entries()).sort((a, b) => b[1] - a[1]),
      foodmandu: buildAggregatorBreakdown(foodmanduGross, settings.foodmanduCommissionPct ?? 20),
      pathao: buildAggregatorBreakdown(pathaoGross, settings.pathaoCommissionPct ?? 18),
    };
  }, [fOrders, fExpenses, fPurchases, fCreditNotes, menuCostMap, openingFloat, settings]);

  const purchaseRegisterRows = useMemo(() => {
    const rows = [
      ...fPurchases.map((p) => ({
        id: `PO_${p.id}`,
        bsDate: p.bsDate || adToBs(p.orderDate || p.createdAt).iso,
        adDate: p.orderDate || p.createdAt.toISOString().slice(0, 10),
        billNo: p.vendorBillNo || p.poNumber,
        supplier: p.supplierName,
        pan: p.supplierPan || '',
        total: p.total,
        exempt: p.exemptAmount ?? (p.taxAmount <= 0 ? p.subtotal : 0),
        taxable: p.taxAmount > 0 ? p.subtotal : 0,
        vat: p.taxAmount,
        source: 'PO',
      })),
      ...fExpenses.map((e) => ({
        id: `EXP_${e.id}`,
        bsDate: e.bsDate || adToBs(e.date).iso,
        adDate: e.date,
        billNo: e.billNo || e.reference || '—',
        supplier: e.vendor,
        pan: e.vendorPan || '',
        total: e.amount,
        exempt: e.exemptAmount ?? (e.taxAmount <= 0 ? e.amount : 0),
        taxable: e.taxAmount > 0 ? Math.max(0, e.amount - e.taxAmount) : 0,
        vat: e.taxAmount,
        source: e.category,
      })),
    ];
    return rows.sort((a, b) => b.adDate.localeCompare(a.adDate));
  }, [fPurchases, fExpenses]);

  const daybookEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      date: string;
      bsDate: string;
      label: string;
      ref: string;
      method: string;
      debit: number;
      credit: number;
      ts: number;
    }> = [];

    fOrders
      .filter((o) => o.status !== 'cancelled' && o.paymentStatus === 'paid')
      .forEach((o) => {
        entries.push({
          id: `ORD_${o.id}`,
          date: o.createdAt.toISOString().slice(0, 10),
          bsDate: o.bsDate || adToBs(o.createdAt).iso,
          label: `Sale ${o.fiscalInvoiceNo || `#${o.orderNumber}`} (${o.deliveryChannel && o.deliveryChannel !== 'direct' ? o.deliveryChannel : o.source.replace('_', ' ')})`,
          ref: `#${o.orderNumber}`,
          method: o.paymentMethod,
          debit: o.total,
          credit: 0,
          ts: o.createdAt.getTime(),
        });
      });

    fExpenses.forEach((e) => {
      entries.push({
        id: `EXP_${e.id}`,
        date: e.date,
        bsDate: e.bsDate || adToBs(e.date).iso,
        label: `Expense: ${e.vendor} (${e.category})`,
        ref: e.billNo || e.reference || e.category,
        method: e.paymentMethod,
        debit: 0,
        credit: e.amount,
        ts: new Date(e.date).getTime(),
      });
    });

    entries.sort((a, b) => a.ts - b.ts);
    let balance = openingFloat;
    return entries.map((e) => {
      balance += e.debit - e.credit;
      return { ...e, balance };
    });
  }, [fOrders, fExpenses, openingFloat]);

  const handleAddExpense = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = Number(expAmount);
    if (!expVendor.trim() || !Number.isFinite(amount) || amount <= 0) {
      notify('Enter a valid vendor and expense amount.', 'amber');
      return;
    }
    await saveExpense({
      date: expDate,
      bsDate: adToBs(expDate).iso,
      category: expCategory,
      vendor: expVendor.trim(),
      vendorPan: expVendorPan.trim() || undefined,
      billNo: expBillNo.trim() || undefined,
      description: expDesc.trim(),
      amount,
      taxAmount: Math.max(0, Number(expTax) || 0),
      paymentMethod: expMethod,
      reference: expRef.trim(),
    });
    setExpVendor('');
    setExpVendorPan('');
    setExpBillNo('');
    setExpDesc('');
    setExpAmount('');
    setExpTax('');
    setExpRef('');
  };

  const handleCloseShift = async () => {
    const counted = countedCash === '' ? metrics.expectedCash : Math.max(0, Number(countedCash) || 0);
    const variance = Number((counted - metrics.expectedCash).toFixed(2));
    const today = new Date().toISOString().slice(0, 10);
    await saveShiftClose({
      date: today,
      bsDate: adToBs(today).iso,
      fiscalYear: settings.fiscalYear || getBsFiscalYear(),
      openedBy: settings.restaurantName,
      openingFloat,
      cashSales: Number(metrics.cashSales.toFixed(2)),
      cardSales: Number(metrics.cardSales.toFixed(2)),
      fonepaySales: Number(metrics.fonepaySales.toFixed(2)),
      esewaSales: Number(metrics.esewaSales.toFixed(2)),
      khaltiSales: Number(metrics.khaltiSales.toFixed(2)),
      bankSales: Number(metrics.bankSales.toFixed(2)),
      khataIssued: Number(metrics.khataIssued.toFixed(2)),
      khataCollected: Number(fKhataCollected.toFixed(2)),
      onlineSales: Number(metrics.onlineSales.toFixed(2)),
      cashExpenses: Number(metrics.cashExpenses.toFixed(2)),
      expectedCash: Number(metrics.expectedCash.toFixed(2)),
      countedCash: Number(counted.toFixed(2)),
      variance,
      notes: shiftNotes.trim(),
    });
    setCountedCash('');
    setShiftNotes('');
  };

  const varianceLive =
    countedCash === '' ? 0 : Number((Number(countedCash) - metrics.expectedCash).toFixed(2));
  const lowStockCount = inventory.filter((i) => i.onHand <= i.reorderLevel).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Accounting &amp; IRD Registers</h2>
          <p className="text-sm text-[#4B5B54]">
            FY {settings.fiscalYear || getBsFiscalYear()} · विक्री खाता / खरिद खाता · VAT return · Delivery aggregator reconciliation · Z-Reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={bsMonthFilter}
            onChange={(e) => setBsMonthFilter(e.target.value)}
            aria-label="Filter by Bikram Sambat month"
            className="h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16]"
          >
            <option value="all">All BS Months ({settings.fiscalYear || getBsFiscalYear()})</option>
            {fiscalMonths.map((m) => (
              <option key={m.month} value={String(m.month)}>
                {m.label} ({m.labelNp})
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              exportReorderSheet(inventory);
              notify(`Exported supplier reorder sheet (${lowStockCount} low-stock items).`);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#B45309]" />
            Reorder ({lowStockCount})
          </button>

          <button
            onClick={() => {
              exportRestaurantWorkbook({
                menu,
                modifiers,
                orders,
                inventory,
                recipes,
                expenses,
                shifts,
                tables,
                coupons,
                suppliers,
                purchases,
                customers,
                creditNotes,
                wastageLogs,
                auditLogs,
                staffAttendance,
                staffAdvances,
                branches,
                settings,
              });
              notify('Exported 22-sheet Nepal IRD & Operations workbook (.xlsx).');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-medium hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export 22-Sheet .xlsx
          </button>
        </div>
      </div>

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Net Revenue</p>
          <p className="font-mono text-2xl font-bold text-[#121A16] tabular-nums mt-1">{formatMoney(metrics.netRevenue)}</p>
          <p className="text-[11px] text-[#6D7D76] mt-1 font-mono tabular-nums">{metrics.orderCount} bills · Tips {formatMoney(metrics.tipsTotal)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Gross Profit</p>
          <p className="font-mono text-2xl font-bold text-[#047857] tabular-nums mt-1">{formatMoney(metrics.grossProfit)}</p>
          <p className="text-[11px] text-[#047857] mt-1 font-mono tabular-nums">{metrics.grossMarginPct.toFixed(1)}% gross margin</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Net VAT Payable</p>
          <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums mt-1">{formatMoney(metrics.netTaxPayable)}</p>
          <p className="text-[11px] text-[#6D7D76] mt-1 font-mono tabular-nums">Due {getNextVatReturnMonthLabel(activeMonthNum)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Net Profit</p>
          <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${metrics.netProfit >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
            {formatMoney(metrics.netProfit)}
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-1 font-mono tabular-nums">{metrics.netMarginPct.toFixed(1)}% net margin</p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['pnl', 'P&L'],
            ['profitability', 'Profitability & BOM'],
            ['sales_reg', 'Sales Reg (विक्री खाता)'],
            ['purchase_reg', 'Purchase Reg (खरिद खाता)'],
            ['credit_notes', `Credit Notes (${fCreditNotes.length})`],
            ['aging', 'Aging (30/60/90+)'],
            ['reconcile', 'Wallet/Bank Reconcile'],
            ['aggregators', 'Aggregators'],
            ['tax', `${settings.taxLabel} Return`],
            ['shift', 'Shift Z-Report'],
            ['expenses', 'Expenses'],
            ['daybook', 'Daybook'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id
                ? 'bg-[#047857] text-white'
                : 'bg-white border border-[#DCE3DF] text-[#4B5B54] hover:bg-[#EFF4F1]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: P&L */}
      {tab === 'pnl' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] font-display text-sm font-semibold text-[#121A16]">
              Income Statement (P&amp;L)
            </div>
            <table className="w-full text-sm border-collapse">
              <tbody>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-5 py-3">Gross Sales</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{formatMoney(metrics.grossSales)}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF] text-[#6D7D76]">
                  <td className="px-5 py-2.5 pl-8">Less: Discounts &amp; Coupons</td>
                  <td className="px-5 py-2.5 text-right font-mono tabular-nums">-{formatMoney(metrics.discounts)}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF] bg-[#F6F8F7] font-semibold">
                  <td className="px-5 py-3">Net Revenue</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{formatMoney(metrics.netRevenue)}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF] text-[#6D7D76]">
                  <td className="px-5 py-2.5 pl-8">Less: Cost of Goods Sold (COGS)</td>
                  <td className="px-5 py-2.5 text-right font-mono tabular-nums">-{formatMoney(metrics.cogs)}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF] bg-[#ECFDF5]/60 font-semibold text-[#064E3B]">
                  <td className="px-5 py-3">Gross Profit ({metrics.grossMarginPct.toFixed(1)}%)</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{formatMoney(metrics.grossProfit)}</td>
                </tr>
                {metrics.byExpCat.map(([cat, amt]) => (
                  <tr key={cat} className="border-b border-[#DCE3DF] text-[#6D7D76] text-xs">
                    <td className="px-5 py-2 pl-8">Expense · {cat}</td>
                    <td className="px-5 py-2 text-right font-mono tabular-nums">-{formatMoney(amt)}</td>
                  </tr>
                ))}
                <tr className="bg-[#EFF4F1] font-bold text-base">
                  <td className="px-5 py-3.5">Net Profit</td>
                  <td className={`px-5 py-3.5 text-right font-mono tabular-nums ${metrics.netProfit >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {formatMoney(metrics.netProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#121A16]">Payment Mix (Collected)</h3>
            {[
              ['Cash', metrics.cashSales],
              ['Fonepay QR', metrics.fonepaySales],
              ['eSewa', metrics.esewaSales],
              ['Khalti', metrics.khaltiSales],
              ['Card', metrics.cardSales],
              ['Bank Transfer', metrics.bankSales],
              ['Khata Credit Issued', metrics.khataIssued],
            ].map(([label, val]) => (
              <div key={String(label)} className="flex justify-between text-xs border-b border-[#DCE3DF] pb-2 last:border-0">
                <span className="text-[#4B5B54]">{label}</span>
                <span className="font-mono font-semibold tabular-nums">{formatMoney(Number(val))}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: IRD Sales Register (विक्री खाता) */}
      {tab === 'sales_reg' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#121A16]">IRD Sales Register (विक्री खाता)</h3>
              <p className="text-[11px] text-[#6D7D76]">
                Taxable, Exempt, and 13% VAT columns per Nepal IRD format. Reversals are tracked separately via Credit Notes.
              </p>
            </div>
            <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs cursor-pointer">
              <Printer className="w-3.5 h-3.5" />Print
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F6F8F7] text-[#4B5B54]">
                <tr>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS Date</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Invoice #</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Buyer Name</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Buyer PAN</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Total Sales</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Exempt</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Taxable</th>
                  <th className="px-3 py-2.5 text-right border-b border-[#DCE3DF]">13% VAT</th>
                </tr>
              </thead>
              <tbody>
                {fOrders.filter((o) => o.status !== 'cancelled').map((o) => (
                  <tr key={o.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-3 py-2 font-mono border-b border-r border-[#DCE3DF] whitespace-nowrap">{o.bsDate || adToBs(o.createdAt).iso}</td>
                    <td className="px-3 py-2 font-mono font-semibold border-b border-r border-[#DCE3DF] whitespace-nowrap">{o.fiscalInvoiceNo || `#${o.orderNumber}`}</td>
                    <td className="px-3 py-2 border-b border-r border-[#DCE3DF]">{o.customerName || 'Walk-in Guest'}</td>
                    <td className="px-3 py-2 font-mono border-b border-r border-[#DCE3DF] text-[#6D7D76]">{o.customerPan || '—'}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(o.total)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(o.exemptAmount ?? 0)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(o.taxableAmount ?? 0)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#047857] border-b border-[#DCE3DF]">{formatMoney(o.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: IRD Purchase Register (खरिद खाता) */}
      {tab === 'purchase_reg' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#121A16]">IRD Purchase Register (खरिद खाता)</h3>
              <p className="text-[11px] text-[#6D7D76]">Combines supplier Purchase Orders and recorded expense bills with input VAT credit.</p>
            </div>
            <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs cursor-pointer">
              <Printer className="w-3.5 h-3.5" />Print
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F6F8F7] text-[#4B5B54]">
                <tr>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS Date</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Bill #</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Supplier</th>
                  <th className="px-3 py-2.5 text-left border-b border-r border-[#DCE3DF]">Supplier PAN</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Total</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Exempt</th>
                  <th className="px-3 py-2.5 text-right border-b border-r border-[#DCE3DF]">Taxable</th>
                  <th className="px-3 py-2.5 text-right border-b border-[#DCE3DF]">Input VAT</th>
                </tr>
              </thead>
              <tbody>
                {purchaseRegisterRows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-3 py-2 font-mono border-b border-r border-[#DCE3DF] whitespace-nowrap">{r.bsDate}</td>
                    <td className="px-3 py-2 font-mono border-b border-r border-[#DCE3DF]">{r.billNo}</td>
                    <td className="px-3 py-2 border-b border-r border-[#DCE3DF]">{r.supplier}</td>
                    <td className="px-3 py-2 font-mono border-b border-r border-[#DCE3DF] text-[#6D7D76]">{r.pan || '—'}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(r.total)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(r.exempt)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(r.taxable)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#047857] font-semibold border-b border-[#DCE3DF]">{formatMoney(r.vat)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Credit Notes Register */}
      {tab === 'credit_notes' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Credit Note #</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS Date</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Orig. Invoice</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Buyer</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Reason</th>
                <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">VAT Reversed</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Total</th>
              </tr>
            </thead>
            <tbody>
              {fCreditNotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#6D7D76]">
                    No Credit Notes issued in this period. Issue reversals from Sales &amp; Invoices.
                  </td>
                </tr>
              ) : (
                fCreditNotes.map((cn) => (
                  <tr key={cn.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#B91C1C] border-b border-r border-[#DCE3DF]">{cn.creditNoteNo}</td>
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF]">{cn.bsDate}</td>
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF]">{cn.originalInvoiceNo}</td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF]">{cn.customerName}</td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF] text-[#4B5B54]">{cn.reason}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(cn.vatAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums border-b border-[#DCE3DF]">{formatMoney(cn.total)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Aggregator Payout Reconciliation */}
      {tab === 'aggregators' && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { name: 'Foodmandu', rate: settings.foodmanduCommissionPct ?? 20, data: metrics.foodmandu },
              { name: 'Pathao Food', rate: settings.pathaoCommissionPct ?? 18, data: metrics.pathao },
            ].map((agg) => (
              <div key={agg.name} className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-2.5">
                  <h3 className="font-display font-bold text-base text-[#121A16]">{agg.name}</h3>
                  <span className="font-mono text-[#6D7D76]">Comm: {agg.rate}%</span>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between"><span>Gross Orders</span><span className="font-mono tabular-nums">{formatMoney(agg.data.gross)}</span></div>
                  <div className="flex justify-between text-[#B45309]"><span>Less: Platform Commission ({agg.rate}%)</span><span className="font-mono tabular-nums">-{formatMoney(agg.data.commission)}</span></div>
                  <div className="flex justify-between text-[#B45309]"><span>Less: 13% VAT on Commission</span><span className="font-mono tabular-nums">-{formatMoney(agg.data.commissionVat)}</span></div>
                  <div className="flex justify-between font-bold text-sm pt-2 border-t border-[#DCE3DF] text-[#047857]">
                    <span>Estimated Net Payout</span>
                    <span className="font-mono tabular-nums">{formatMoney(agg.data.netPayout)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#6D7D76] bg-white border border-[#DCE3DF] rounded-lg p-3">
            Note: In Nepal, aggregator commissions attract <strong>13% VAT</strong> (deducted above as claimable input VAT on platform invoice). The <strong>5% transport VAT</strong> applies to rider delivery fees billed separately as pass-through by the delivery platform.
          </p>
        </div>
      )}

      {/* Tab: VAT Return */}
      {tab === 'tax' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 max-w-2xl space-y-4">
          <div className="pb-3 border-b border-[#DCE3DF]">
            <h3 className="font-display text-lg font-bold text-[#121A16]">
              Monthly {settings.taxLabel} Return ({settings.taxRegMode === 'pan' ? 'PAN-Only · 0%' : `${(settings.taxRate * 100).toFixed(0)}%`})
            </h3>
            <p className="text-xs text-[#6D7D76]">
              Filing deadline: <strong>{getNextVatReturnMonthLabel(activeMonthNum)}</strong> (25th of next BS month).
            </p>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-[#DCE3DF]">
              <span>Output {settings.taxLabel} Collected on Sales</span>
              <span className="font-mono font-semibold tabular-nums">{formatMoney(metrics.outputTax)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#DCE3DF]">
              <span>Less: {settings.taxLabel} Reversed via Credit Notes</span>
              <span className="font-mono font-semibold text-[#B91C1C] tabular-nums">-{formatMoney(metrics.creditNoteVat)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#DCE3DF]">
              <span>Less: Input {settings.taxLabel} (POs + Expenses)</span>
              <span className="font-mono font-semibold text-[#047857] tabular-nums">-{formatMoney(metrics.inputTax)}</span>
            </div>
            <div className="flex justify-between py-3 text-base font-bold bg-[#ECFDF5] px-4 rounded-lg border border-[#A7F3D0]">
              <span>Net {settings.taxLabel} Payable / (Credit)</span>
              <span className="font-mono text-[#047857] tabular-nums">{formatMoney(metrics.netTaxPayable)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Expenses */}
      {tab === 'expenses' && (
        <div className="space-y-6">
          <form onSubmit={(e) => void handleAddExpense(e)} className="bg-white border border-[#DCE3DF] rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white">
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="text" required value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Vendor name" className="h-10 px-3 rounded-lg border border-[#DCE3DF]" />
            <input type="text" value={expVendorPan} onChange={(e) => setExpVendorPan(e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder="Supplier 9-digit PAN" className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <input type="text" value={expBillNo} onChange={(e) => setExpBillNo(e.target.value)} placeholder="Supplier Bill #" className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <input type="number" step="0.01" required value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="Total Amount" className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <input type="number" step="0.01" value={expTax} onChange={(e) => setExpTax(e.target.value)} placeholder={`Input ${settings.taxLabel} paid`} className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <select value={expMethod} onChange={(e) => setExpMethod(e.target.value as typeof expMethod)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white capitalize">
              <option value="cash">Cash Drawer</option>
              <option value="fonepay">Fonepay</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="card">Card</option>
              <option value="bank">Bank Transfer</option>
            </select>
            <input type="text" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Description..." className="sm:col-span-2 lg:col-span-2 h-10 px-3 rounded-lg border border-[#DCE3DF]" />
            <input type="text" value={expRef} onChange={(e) => setExpRef(e.target.value)} placeholder="Reference / Ref ID" className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
            <button type="submit" className="h-10 px-4 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] cursor-pointer">
              <Plus className="w-4 h-4" />Log Expense
            </button>
          </form>

          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS / AD Date</th>
                  <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Vendor / PAN</th>
                  <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Category</th>
                  <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Method</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">{settings.taxLabel}</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Amount</th>
                  <th className="px-3 py-2.5 border-b border-[#DCE3DF]" />
                </tr>
              </thead>
              <tbody>
                {fExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF] whitespace-nowrap">
                      <div>BS {e.bsDate || adToBs(e.date).iso}</div>
                      <div className="text-[10px] text-[#6D7D76]">{e.date}</div>
                    </td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF]">
                      <div className="font-medium">{e.vendor}</div>
                      {e.vendorPan && <div className="text-[10px] font-mono text-[#6D7D76]">PAN {e.vendorPan}</div>}
                    </td>
                    <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF]">{e.category}</td>
                    <td className="px-4 py-2.5 capitalize border-b border-r border-[#DCE3DF]">{e.paymentMethod}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(e.taxAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(e.amount)}</td>
                    <td className="px-3 py-2.5 text-center border-b border-[#DCE3DF]">
                      <button onClick={() => void deleteExpense(e.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Shift Close / Z-Report */}
      {tab === 'shift' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-4 print-area">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE3DF]">
              <div>
                <h3 className="font-display font-bold text-lg text-[#121A16]">End-of-Shift Z-Report</h3>
                <p className="text-xs text-[#6D7D76] font-mono">
                  BS {currentBs.iso} · AD {new Date().toISOString().slice(0, 10)} · FY {settings.fiscalYear || getBsFiscalYear()}
                </p>
              </div>
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer print:hidden">
                <Printer className="w-3.5 h-3.5" />Print
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs text-[#6D7D76] mb-1">Opening Cash Float</label>
                <input type="number" step="100" value={openingFloat} onChange={(e) => setOpeningFloat(Math.max(0, Number(e.target.value) || 0))} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-[#6D7D76] mb-1">Actual Counted Cash</label>
                <input type="number" step="0.01" value={countedCash} onChange={(e) => setCountedCash(e.target.value)} placeholder={metrics.expectedCash.toFixed(2)} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono tabular-nums" />
              </div>
            </div>

            <div className="space-y-1.5 text-xs pt-2 border-t border-[#DCE3DF]">
              <div className="flex justify-between"><span>Cash Sales</span><span className="font-mono tabular-nums">{formatMoney(metrics.cashSales)}</span></div>
              <div className="flex justify-between"><span>Fonepay QR</span><span className="font-mono tabular-nums">{formatMoney(metrics.fonepaySales)}</span></div>
              <div className="flex justify-between"><span>eSewa</span><span className="font-mono tabular-nums">{formatMoney(metrics.esewaSales)}</span></div>
              <div className="flex justify-between"><span>Khalti</span><span className="font-mono tabular-nums">{formatMoney(metrics.khaltiSales)}</span></div>
              <div className="flex justify-between"><span>Card Sales</span><span className="font-mono tabular-nums">{formatMoney(metrics.cardSales)}</span></div>
              <div className="flex justify-between"><span>Bank Transfer</span><span className="font-mono tabular-nums">{formatMoney(metrics.bankSales)}</span></div>
              <div className="flex justify-between text-[#B45309]"><span>Khata Issued (Credit)</span><span className="font-mono tabular-nums">{formatMoney(metrics.khataIssued)}</span></div>
              <div className="flex justify-between text-[#047857]"><span>Khata Collected</span><span className="font-mono tabular-nums">{formatMoney(fKhataCollected)}</span></div>
              <div className="flex justify-between text-[#B45309]"><span>Less: Cash Drawer Expenses</span><span className="font-mono tabular-nums">-{formatMoney(metrics.cashExpenses)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-2 border-t border-[#DCE3DF]">
                <span>Expected Cash in Drawer</span>
                <span className="font-mono tabular-nums">{formatMoney(metrics.expectedCash)}</span>
              </div>
              {countedCash !== '' && (
                <div className={`flex justify-between font-semibold ${varianceLive === 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                  <span>Drawer Variance</span>
                  <span className="font-mono tabular-nums">{varianceLive >= 0 ? '+' : ''}{formatMoney(varianceLive)}</span>
                </div>
              )}
            </div>

            <input type="text" value={shiftNotes} onChange={(e) => setShiftNotes(e.target.value)} placeholder="Shift notes / safe drop ref..." className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-xs" />
            <button onClick={() => void handleCloseShift()} className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer print:hidden">
              Close Shift &amp; Save Z-Report
            </button>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] font-display text-sm font-semibold text-[#121A16]">
              Closed Shift History ({shifts.length})
            </div>
            {shifts.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#6D7D76]">No shifts closed yet.</p>
            ) : (
              <div className="divide-y divide-[#DCE3DF]">
                {shifts.map((s) => (
                  <div key={s.id} className="p-4 flex items-center justify-between text-xs gap-2">
                    <div>
                      <p className="font-mono font-semibold text-[#121A16]">
                        {s.bsDate ? `BS ${s.bsDate}` : s.date} <span className="font-normal text-[#6D7D76]">({s.date})</span>
                      </p>
                      <p className="text-[#6D7D76]">
                        Cash {formatMoney(s.cashSales)} · QR {formatMoney((s.fonepaySales ?? 0) + (s.esewaSales ?? 0) + (s.khaltiSales ?? 0))} · Card {formatMoney(s.cardSales)}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold">Counted {formatMoney(s.countedCash)}</p>
                      <p className={s.variance === 0 ? 'text-[#047857]' : 'text-[#B91C1C]'}>
                        Var {s.variance >= 0 ? '+' : ''}{formatMoney(s.variance)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Daybook */}
      {tab === 'daybook' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#EFF4F1] text-[#4B5B54]">
              <tr>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">BS Date</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Description</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Ref</th>
                <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Method</th>
                <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Debit (In)</th>
                <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Credit (Out)</th>
                <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#F6F8F7] text-[#6D7D76]">
                <td colSpan={6} className="px-4 py-2 border-b border-r border-[#DCE3DF] font-medium">Opening Balance</td>
                <td className="px-4 py-2 text-right font-mono tabular-nums border-b border-[#DCE3DF]">{formatMoney(openingFloat)}</td>
              </tr>
              {daybookEntries.map((row) => (
                <tr key={row.id} className="hover:bg-[#F6F8F7]">
                  <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF] whitespace-nowrap">{row.bsDate}</td>
                  <td className="px-4 py-2.5 border-b border-r border-[#DCE3DF]">{row.label}</td>
                  <td className="px-4 py-2.5 font-mono text-[#6D7D76] border-b border-r border-[#DCE3DF]">{row.ref}</td>
                  <td className="px-4 py-2.5 capitalize border-b border-r border-[#DCE3DF]">{row.method}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#047857] tabular-nums border-b border-r border-[#DCE3DF]">{row.debit > 0 ? formatMoney(row.debit) : '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#B91C1C] tabular-nums border-b border-r border-[#DCE3DF]">{row.credit > 0 ? formatMoney(row.credit) : '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums border-b border-[#DCE3DF]">{formatMoney(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'profitability' && <ProfitabilityPanel />}

      {tab === 'aging' && <AgingReportPanel />}

      {tab === 'reconcile' && <ReconciliationPanel />}
    </div>
  );
}
