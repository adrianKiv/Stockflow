import { useState } from 'react';
import type { FormEvent } from 'react';
import { apiClient } from '../api/client';
import { ApiClientError } from '../api/types';
import type { OrderItemInput, Product, SalesOrder } from '../api/types';
import { formatRupiah, validateOrderDraft } from '../utils';

interface OrderPanelProps {
  products: Product[];
  onOrderMutated: () => Promise<void> | void;
}

interface DraftRow {
  id: number;
  sku: string;
  qty: string;
}

const styles = {
  section: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gap: '16px',
    marginTop: '20px',
  },
  panel: {
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    padding: '16px',
    backgroundColor: '#ffffff',
  },
  heading: { margin: '0 0 12px', fontSize: '18px', color: 'black' },
  label: {
    display: 'block',
    fontSize: '13px',
    fontWeight: 600,
    marginBottom: '4px',
  },
  field: {
    width: '100%',
    padding: '8px 1px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
  },
  itemField: {
    padding: '6px 8px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#6f6f6f',
  },
  error: {
    padding: '10px 12px',
    borderRadius: '6px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#991b1b',
    fontSize: '13px',
    marginBottom: '12px',
  },
  alert: {
    padding: '10px 12px',
    borderRadius: '6px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#991b1b',
    fontSize: '13px',
  },
  row: { display: 'flex', gap: '8px', alignItems: 'center' },
  itemList: { display: 'flex', flexDirection: 'column' as const, gap: '8px' },
  orderBox: {
    padding: '12px',
    borderRadius: '6px',
    border: '1px solid #e5e7eb',
    backgroundColor: '#f9fafb',
    fontSize: '14px',
  },
};

const newDraftRow = (id: number): DraftRow => ({ id, sku: '', qty: '1' });

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiClientError ? error.message : fallback;

export function OrderPanel({ products, onOrderMutated }: OrderPanelProps) {
  const [customer, setCustomer] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([newDraftRow(1)]);
  const [nextRowId, setNextRowId] = useState(2);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [failedSku, setFailedSku] = useState<string | null>(null);
  const [failedAvailable, setFailedAvailable] = useState<number | null>(null);

  const [activeOrder, setActiveOrder] = useState<SalesOrder | null>(null);
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const addRow = () => {
    setRows((current) => [...current, newDraftRow(nextRowId)]);
    setNextRowId((id) => id + 1);
  };

  const removeRow = (id: number) => {
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.id !== id) : current
    );
  };

  const updateRow = (id: number, patch: Partial<Pick<DraftRow, 'sku' | 'qty'>>) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleCreateOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormErrors([]);
    setFailedSku(null);
    setFailedAvailable(null);
    setCancelError(null);

    const items: OrderItemInput[] = rows.map(({ sku, qty }) => ({
      sku: sku.trim(),
      qty: Number(qty),
    }));
    const validation = validateOrderDraft(customer, items);

    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const order = await apiClient.createOrder({
        customer: customer.trim(),
        items: validation.normalizedItems,
      });

      setActiveOrder(order);
      setCustomer('');
      setRows([newDraftRow(nextRowId)]);
      setNextRowId((id) => id + 1);
      await onOrderMutated();
    } catch (error) {
      setFormErrors([getErrorMessage(error, 'Failed to create order')]);

      if (
        error instanceof ApiClientError &&
        error.status === 409 &&
        error.code === 'INSUFFICIENT_STOCK'
      ) {
        setFailedSku(error.sku ?? null);
        setFailedAvailable(
          typeof error.available === 'number' ? error.available : null
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLookupOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLookupError(null);
    setCancelError(null);

    const id = Number(lookupOrderId.trim());
    if (!Number.isInteger(id) || id <= 0) {
      setLookupError('Insert a valid Order ID (integer greater than 0)');
      return;
    }

    setIsLookingUp(true);
    try {
      setActiveOrder(await apiClient.getOrder(id));
    } catch (error) {
      setLookupError(getErrorMessage(error, 'Failed to fetch order details'));
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) return;

    const confirmed = window.confirm(
      `Cancel order #${activeOrder.id} milik "${activeOrder.customer}"? Stock will be returned.`
    );
    if (!confirmed) return;

    setCancelError(null);
    setIsCancelling(true);
    try {
      setActiveOrder(await apiClient.cancelOrder(activeOrder.id));
      await onOrderMutated();
    } catch (error) {
      setCancelError(getErrorMessage(error, 'Failed to cancel order'));
    } finally {
      setIsCancelling(false);
    }
  };

  const isCancelled = activeOrder?.status.toLowerCase() === 'cancelled';

  return (
    <section aria-label="Manajement Order" style={styles.section}>
      {/* Create order */}
      <div style={styles.panel}>
        <h2 style={styles.heading}>Create Order</h2>

        <form onSubmit={handleCreateOrder}>
          <div style={{ marginBottom: '12px' }}>
            <label htmlFor="order-customer" style={styles.label}>
              Customer Name
            </label>
            <input
              id="order-customer"
              value={customer}
              disabled={isSubmitting}
              onChange={(event) => setCustomer(event.target.value)}
              placeholder="Ex: Budi Santoso"
              style={styles.field}
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <div
              style={{
                ...styles.row,
                justifyContent: 'space-between',
                marginBottom: '6px',
              }}
            >
              <span style={{ fontSize: '13px', fontWeight: 600 }}>Items</span>
              <button type="button" onClick={addRow} disabled={isSubmitting}>
                + Add Item
              </button>
            </div>

            <datalist id="stockflow-sku-options">
              {products.map((product) => (
                <option key={product.id} value={product.sku}>
                  {product.name} (Stock: {product.stock})
                </option>
              ))}
            </datalist>

            <div style={styles.itemList}>
              {rows.map((row, index) => {
                const isFailedRow =
                  failedSku !== null &&
                  row.sku.trim().toLowerCase() === failedSku.toLowerCase();

                return (
                  <div
                    key={row.id}
                    style={{
                      padding: '8px',
                      borderRadius: '6px',
                      border: `1px solid ${isFailedRow ? '#dc2626' : '#484848'}`,
                      backgroundColor: isFailedRow ? '#555555' : '#333333',  
                    }}
                  >
                    <div style={styles.row}>
                      <input
                        list="stockflow-sku-options"
                        value={row.sku}
                        disabled={isSubmitting}
                        onChange={(event) =>
                          updateRow(row.id, { sku: event.target.value })
                        }
                        placeholder={`SKU #${index + 1}`}
                        aria-label={`SKU item ${index + 1}`}
                        style={{ ...styles.itemField, flex: 2 }}
                      />
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={row.qty}
                        disabled={isSubmitting}
                        onChange={(event) =>
                          updateRow(row.id, { qty: event.target.value })
                        }
                        aria-label={`Qty item ${index + 1}`}
                        style={{ ...styles.itemField, width: '80px' }}
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        disabled={isSubmitting || rows.length <= 1}
                        aria-label={`Delete item ${index + 1}`}
                      >
                        ✕
                      </button>
                    </div>

                    {isFailedRow && (
                      <div
                        style={{
                          marginTop: '6px',
                          fontSize: '12px',
                          color: '#991b1b',
                          fontWeight: 600,
                        }}
                      >
                        Failed on SKU {failedSku}
                        {failedAvailable !== null
                          ? ` — Stock available: ${failedAvailable}`
                          : ''}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {formErrors.length > 0 && (
            <div role="alert" style={styles.error}>
              {formErrors.map((message, index) => (
                <div key={index}>{message}</div>
              ))}
            </div>
          )}

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting Order...' : 'Create Order'}
          </button>
        </form>
      </div>

      {/* Order lookup and details */}
      <div style={styles.panel}>
        <h2 style={styles.heading}>Order Detail</h2>

        <form
          onSubmit={handleLookupOrder}
          style={{ ...styles.row, marginBottom: '12px' }}
        >
          <input
            type="number"
            min={1}
            step={1}
            value={lookupOrderId}
            disabled={isLookingUp}
            onChange={(event) => setLookupOrderId(event.target.value)}
            placeholder="Search Order ID (Ex: 1)"
            aria-label="Search Order ID"
            style={{ ...styles.field, flex: 1 }}
          />
          <button type="submit" disabled={isLookingUp}>
            {isLookingUp ? 'Loading...' : 'Find Order'}
          </button>
        </form>

        {lookupError && (
          <div role="alert" style={{ ...styles.alert, marginBottom: '12px' }}>
            {lookupError}
          </div>
        )}

        {!activeOrder ? (
          <div
            style={{
              padding: '24px',
              textAlign: 'center',
              color: '#6b7280',
              backgroundColor: '#f9fafb',
              borderRadius: '6px',
              fontSize: '14px',
            }}
          >
            Create a new order or search by Order ID to view details and cancel the order.
          </div>
        ) : (
          <div style={styles.orderBox}>
            <div
              style={{
                ...styles.row,
                justifyContent: 'space-between',
                marginBottom: '8px',
              }}
            >
              <strong>Order #{activeOrder.id}</strong>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: isCancelled ? '#fee2e2' : '#dbeafe',
                  color: isCancelled ? '#991b1b' : '#1e40af',
                }}
              >
                {activeOrder.status}
              </span>
            </div>

            <div style={{ color: '#374151', marginBottom: '10px' }}>
              Customer: <strong>{activeOrder.customer}</strong>
            </div>

            <div style={{ marginBottom: '10px' }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#4b5563',
                  marginBottom: '4px',
                }}
              >
                Items
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                {activeOrder.items.map((item, index) => (
                  <li
                    key={item.id ?? `${item.sku}-${index}`}
                    style={{ marginBottom: '4px' }}
                  >
                    <span style={{ fontFamily: 'monospace' }}>{item.sku}</span> ×{' '}
                    {item.qty} @ {formatRupiah(item.unit_price)} ={' '}
                    <strong>
                      {formatRupiah(item.unit_price * item.qty)}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>

            <div
              style={{
                paddingTop: '8px',
                borderTop: '1px solid #e5e7eb',
                ...styles.row,
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>
                Total
                </div>
                <div style={{ fontSize: '16px', fontWeight: 700 }}>
                  {formatRupiah(activeOrder.total)}
                </div>
              </div>

              {!isCancelled && (
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={handleCancelOrder}
                >
                  {isCancelling ? 'Cancelling...' : 'Cancel Order'}
                </button>
              )}
            </div>

            {cancelError && (
              <div role="alert" style={{ ...styles.alert, marginTop: '10px' }}>
                {cancelError}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
