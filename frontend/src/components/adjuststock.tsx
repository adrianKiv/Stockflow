import { useState } from 'react';
import type { FormEvent } from 'react';
import { apiClient } from '../api/client';
import { ApiClientError } from '../api/types';
import type { MovementType, Product } from '../api/types';
import { formatRupiah, validateStockQty } from '../utils';

interface AdjustStockModalProps {
  product: Product | null;
  onClose: () => void;
  onSuccess: (updatedProduct: Product) => void;
}

export function AdjustStockModal({
  product,
  onClose,
  onSuccess,
}: AdjustStockModalProps) {
  const [movementType, setMovementType] = useState<MovementType>('in');
  const [qtyInput, setQtyInput] = useState<string>('1');
  const [noteInput, setNoteInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [availableStock, setAvailableStock] = useState<number | null>(null);

  if (!product) {
    return null;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setAvailableStock(null);

    const qtyCheck = validateStockQty(qtyInput);
    if (!qtyCheck.valid) {
      setErrorMessage(qtyCheck.error ?? 'Quantity must be an integer greater than 0');
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await apiClient.adjustStock(product.id, {
        type: movementType,
        qty: qtyCheck.qty,
        note: noteInput.trim() ? noteInput.trim() : undefined,
      });
      onSuccess(updated);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.status === 409 && err.code === 'INSUFFICIENT_STOCK') {
          setAvailableStock(
            typeof err.available === 'number' ? err.available : product.stock
          );
        }
      } else {
        setErrorMessage('error while adjusting stock. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adjust-stock-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        zIndex: 50,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '20px',
          border: '1px solid #d1d5db',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h3 id="adjust-stock-title" style={{ margin: 0, fontSize: '18px' }}>
            Adjust Stock
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: '6px',
            backgroundColor: '#f9fafb',
            border: '1px solid #e5e7eb',
            marginBottom: '14px',
            fontSize: '13px',
          }}
        >
          <div>
            <strong>{product.name}</strong> ({product.sku})
          </div>
          <div style={{ color: '#4b5563', marginTop: '4px' }}>
            Current Stock: <strong>{product.stock}</strong> · Price:{' '}
            {formatRupiah(product.price)}
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '12px' }}>
            <label
              htmlFor="movement-type"
              style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}
            >
              Direction (Type)
            </label>
            <select
              id="movement-type"
              value={movementType}
              disabled={isSubmitting}
              onChange={(e) => setMovementType(e.target.value as MovementType)}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
              }}
            >
              <option value="in">In (Add Stock)</option>
              <option value="out">Out (Subtract Stock)</option>
            </select>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label
              htmlFor="stock-qty"
              style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}
            >
                Quantity (integer {'>'} 0)
            </label>
            <input
              id="stock-qty"
              type="number"
              min={1}
              step={1}
              value={qtyInput}
              disabled={isSubmitting}
              onChange={(e) => setQtyInput(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
              }}
            />
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label
              htmlFor="stock-note"
              style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}
            >
              Note (opsional)
            </label>
            <input
              id="stock-note"
              type="text"
              value={noteInput}
              disabled={isSubmitting}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Ex: Restock supplier / Opname"
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
              }}
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: '6px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                fontSize: '13px',
                marginBottom: '14px',
              }}
            >
              <div>{errorMessage}</div>
              {availableStock !== null && (
                <div style={{ marginTop: '4px', fontWeight: 600 }}>
                  Available stock: {availableStock}
                </div>
              )}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '8px',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving...' : 'Save Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}