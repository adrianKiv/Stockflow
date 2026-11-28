import { useEffect, useState } from 'react';
import type { OrderItemInput } from './api/types';

/*
format number to Indonesian Rupiah currency format, e.g. 10000 -> "Rp 10.000"
*/
export function formatRupiah(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const formatted = Math.abs(safeAmount).toLocaleString('id-ID');
  return safeAmount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

/*
chance a ISO date string to a "time ago" format, e.g. "2023-06-01T12:00:00Z" -> "2h ago"
*/
export function formatTimeAgo(isoDate: string | null | undefined, nowMs: number = Date.now()): string {
  if (!isoDate) {
    return '-';
  }

  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) {
    return '-';
  }

  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));

  if (diffSeconds < 60) {
    return `${diffSeconds}s ago`;
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

/*
hook debounce for a value, useful for delaying API calls when user is typing
*/
export function useDebounce<T>(value: T, delayMs: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debouncedValue;
}

/*
validate stock quantity input, must be integer > 0
*/
export function validateStockQty(rawQty: string | number): { valid: boolean; qty: number; error?: string } {
  const numeric = typeof rawQty === 'number' ? rawQty : Number(String(rawQty).trim());

  if (!Number.isInteger(numeric) || numeric <= 0) {
    return {
      valid: false,
      qty: numeric,
      error: 'Quantity must be an integer greater than 0',
    };
  }

  return { valid: true, qty: numeric };
}

/*
validate payload before return to backend API, checks:
- customer name not empty
- minimal 1 item in order
- every item has non-empty SKU and qty integer > 0
- no duplicate SKUs in the same order
*/
export function validateOrderDraft(
  customer: string,
  items: OrderItemInput[]
): { valid: boolean; errors: string[]; normalizedItems: OrderItemInput[] } {
  const errors: string[] = [];
  const trimmedCustomer = customer.trim();

  if (!trimmedCustomer) {
    errors.push('Customer name must be filled in');
  }

  if (items.length === 0) {
    errors.push('There must be at least 1 item in the order');
  }

  const seenSku = new Set<string>();
  const normalizedItems: OrderItemInput[] = [];

items.forEach((item, index) => {
    const sku = item.sku.trim();
    const qtyCheck = validateStockQty(item.qty);
    let isDuplicate = false;

    if (!sku) {
      errors.push(`Item #${index + 1}: SKU must be filled in`);
    } else if (seenSku.has(sku.toLowerCase())) {
      isDuplicate = true;
      errors.push(`Item #${index + 1}: SKU "${sku}" duplicate in the same order`);
    } else {
      seenSku.add(sku.toLowerCase());
    }

    if (!qtyCheck.valid) {
      errors.push(`Item #${index + 1}: ${qtyCheck.error ?? 'Qty tidak valid'}`);
    }

    if (sku && !isDuplicate && qtyCheck.valid) {
      normalizedItems.push({ sku, qty: qtyCheck.qty });
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    normalizedItems,
  };
}