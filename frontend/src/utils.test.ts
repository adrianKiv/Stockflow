// @vitest-environment jsdom
import React, { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatRupiah,
  formatTimeAgo,
  useDebounce,
  validateOrderDraft,
  validateStockQty,
} from './utils';

describe('formatRupiah', () => {
    it('formatting positive numbers, zero, and negative numbers into Rupiah format', () => {
        expect(formatRupiah(0)).toBe('Rp 0');
        expect(formatRupiah(10000)).toBe('Rp 10.000');
        expect(formatRupiah(1250000)).toBe('Rp 1.250.000');
        expect(formatRupiah(-25000)).toBe('-Rp 25.000');
    });

    it('truncating decimal numbers and handling non-finite values safely', () => {
        expect(formatRupiah(1250.9)).toBe('Rp 1.250');
        expect(formatRupiah(Number.NaN)).toBe('Rp 0');
        expect(formatRupiah(Number.POSITIVE_INFINITY)).toBe('Rp 0');
    });
});

describe('formatTimeAgo', () => {
  const baseNow = Date.parse('2026-11-28T12:00:00Z');

    it('returns "-" if the input is empty, null, undefined, or an invalid date', () => {
        expect(formatTimeAgo(null, baseNow)).toBe('-');
        expect(formatTimeAgo(undefined, baseNow)).toBe('-');
        expect(formatTimeAgo('', baseNow)).toBe('-');
        expect(formatTimeAgo('bukan-tanggal', baseNow)).toBe('-');
    });

    it('calculating the difference in seconds, minutes, hours, and days accurately', () => {
        expect(formatTimeAgo('2026-11-28T11:59:35Z', baseNow)).toBe('25s ago');
        expect(formatTimeAgo('2026-11-28T11:50:00Z', baseNow)).toBe('10m ago');
        expect(formatTimeAgo('2026-11-28T09:00:00Z', baseNow)).toBe('3h ago');
        expect(formatTimeAgo('2026-11-25T12:00:00Z', baseNow)).toBe('3d ago');
    });

    it('cap the value at a minimum of 0s ago if the timestamp is in the future', () => {
        expect(formatTimeAgo('2026-11-28T12:05:00Z', baseNow)).toBe('0s ago');
    });
});

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

    it('debouncing value updates until the delay is complete and resetting when the value changes again', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const observed: string[] = [];

    function Probe({ value, delay }: { value: string; delay: number }) {
        const debounced = useDebounce(value, delay);
        useEffect(() => {
        observed.push(debounced);
        }, [debounced]);
        return null;
    }

    await act(async () => {
        root.render(React.createElement(Probe, { value: 'a', delay: 300 }));
    });
    expect(observed).toEqual(['a']);

    // Ketikan 'ab' lalu majukan 150ms (belum 300ms)
    await act(async () => {
        root.render(React.createElement(Probe, { value: 'ab', delay: 300 }));
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
    });
    expect(observed).toEqual(['a']);

    // Ketikan 'abc' -> timer reset jadi 300ms dari titik ini; majukan 200ms
    await act(async () => {
        root.render(React.createElement(Probe, { value: 'abc', delay: 300 }));
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
    });
    expect(observed).toEqual(['a']);

    // Majukan sisa 100ms -> total 300ms sejak 'abc'
    await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
    });
    expect(observed).toEqual(['a', 'abc']);

    await act(async () => {
        root.unmount();
    });
    container.remove();
    });
});

describe('validateStockQty', () => {
    it('passing a positive integer, whether as a number or a string', () => {
        expect(validateStockQty(10)).toEqual({ valid: true, qty: 10 });
        expect(validateStockQty(' 25 ')).toEqual({ valid: true, qty: 25 });
    });

    it('rejecting 0, negative numbers, decimals, or non-numeric strings', () => {
        expect(validateStockQty(0).valid).toBe(false);
        expect(validateStockQty(-5).valid).toBe(false);
        expect(validateStockQty(2.5).valid).toBe(false);
        expect(validateStockQty('1.5').valid).toBe(false);
        expect(validateStockQty('abc').valid).toBe(false);
        expect(validateStockQty('').valid).toBe(false);
    });
    });

describe('validateOrderDraft', () => {
    it('reject if the customer name is empty or the item is empty', () => {
        const noCustomer = validateOrderDraft('   ', [{ sku: 'SKU-01', qty: 1 }]);
        expect(noCustomer.valid).toBe(false);
        expect(noCustomer.errors).toContain('Customer name must be filled in');

        const noItems = validateOrderDraft('Budi', []);
        expect(noItems.valid).toBe(false);
        expect(noItems.errors).toContain('There must be at least 1 item in the order');
    });

    it('rejects empty SKUs, invalid quantities, and duplicate SKUs (case-insensitive)', () => {
    const res = validateOrderDraft('Budi', [
        { sku: 'SKU-100', qty: 2 },
        { sku: 'sku-100', qty: 1 }, // duplikat
        { sku: '   ', qty: 0 },     // SKU kosong & qty 0
    ]);

    expect(res.valid).toBe(false);
    expect(res.errors.some((err) => err.toLowerCase().includes('duplicate'))).toBe(true);
    expect(res.errors.some((err) => err.toLowerCase().includes('sku must be filled in'))).toBe(true);
    expect(res.errors.some((err) => err.toLowerCase().includes('integer'))).toBe(true);
    expect(res.normalizedItems).toEqual([{ sku: 'SKU-100', qty: 2 }]);
    });

    it('returns a normalized payload when all items are valid', () => {
        const res = validateOrderDraft('  Siti Rahma  ', [
        { sku: '  SKU-201 ', qty: 3 },
        { sku: 'SKU-202', qty: 1 },
        ]);

        expect(res.valid).toBe(true);
        expect(res.errors).toEqual([]);
        expect(res.normalizedItems).toEqual([
        { sku: 'SKU-201', qty: 3 },
        { sku: 'SKU-202', qty: 1 },
        ]);
    });
});