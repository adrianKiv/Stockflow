import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { ApiClientError } from '../api/types';
import type { Product, StockMovement } from '../api/types';
import { formatTimeAgo } from '../utils';

interface ProductMovementsModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductMovementsModal({ product, onClose }: ProductMovementsModalProps) {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;

    let isCurrent = true;
    apiClient
      .getProductMovements(product.id)
      .then((response) => {
        if (isCurrent) setMovements(response.data);
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setErrorMessage(
            error instanceof ApiClientError
              ? error.message
              : 'Fail to load story movements. Please try again.'
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [product]);

  if (!product) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-movements-title"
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
          maxWidth: '640px',
          maxHeight: '80vh',
          overflowY: 'auto',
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
            marginBottom: '14px',
          }}
        >
          <h2 id="product-movements-title" style={{ margin: 0, fontSize: '18px' }}>
            Stock Movements — {product.sku}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup riwayat stok">
            ✕
          </button>
        </div>

        {isLoading && <p role="status">Load history...</p>}
        {errorMessage && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: '6px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
            }}
          >
            {errorMessage}
          </div>
        )}
        {!isLoading && !errorMessage && movements.length === 0 && (
          <p>theres no movement from this product</p>
        )}
        {!isLoading && !errorMessage && movements.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid #e5e7eb' }}>
                  <th style={{ padding: '8px' }}>Type</th>
                  <th style={{ padding: '8px' }}>Qty</th>
                  <th style={{ padding: '8px' }}>Note</th>
                  <th style={{ padding: '8px' }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '8px' }}>{movement.type}</td>
                    <td style={{ padding: '8px' }}>{movement.qty}</td>
                    <td style={{ padding: '8px' }}>{movement.note || '—'}</td>
                    <td style={{ padding: '8px' }}>
                      <time dateTime={movement.created_at}>
                        {formatTimeAgo(movement.created_at)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
