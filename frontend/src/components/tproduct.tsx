import { useState } from 'react';
import type { Product } from '../api/types';
import { formatRupiah, formatTimeAgo } from '../utils';

export type ProductFilter = 'all' | 'active' | 'inactive' | 'low_stock';

interface ProductsTableProps {
  products: Product[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeFilter: ProductFilter;
  onFilterChange: (filter: ProductFilter) => void;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onAdjustStock: (product: Product) => void;
  onEditProduct: (product: Product) => void;
  onViewMovements: (product: Product) => void;
  onDeleteProduct: (product: Product) => Promise<void>;
  onOpenCreateProduct: () => void;
}

const LOW_STOCK_LIMIT = 10;

export function ProductsTable({
  products,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  page,
  pageSize,
  total,
  onPageChange,
  isLoading,
  errorMessage,
  onRetry,
  onAdjustStock,
  onEditProduct,
  onViewMovements,
  onDeleteProduct,
  onOpenCreateProduct,
}: ProductsTableProps) {
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const filteredProducts = products.filter((product) => {
    switch (activeFilter) {
      case 'active':
        return product.is_active;
      case 'inactive':
        return !product.is_active;
      case 'low_stock':
        return product.stock <= LOW_STOCK_LIMIT;
      case 'all':
      default:
        return true;
    }
  });

  const handleDeleteClick = async (product: Product) => {
    const confirmed = window.confirm(
      `Delete product "${product.name}" (${product.sku})?`
    );
    if (!confirmed) return;

    setDeletingId(product.id);
    try {
      await onDeleteProduct(product);
    } finally {
      setDeletingId(null);
    }
  };

  const filterButtons: { key: ProductFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'inactive', label: 'Inactive' },
    { key: 'low_stock', label: `Low stock (≤ ${LOW_STOCK_LIMIT})` },
  ];

  return (
    <section
      aria-label="Products Table"
      style={{
        border: '1px solid #d1d5db',
        borderRadius: '8px',
        padding: '16px',
        backgroundColor: '#ffffff',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '14px',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '18px', color: 'black' }}>Product</h2>
        <button type="button" onClick={onOpenCreateProduct}>
          + Add Product
        </button>
      </div>

      <div style={{ fontSize: '13px', color: '#4b5563', marginBottom: '10px' }}>
        Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–
        {Math.min(page * pageSize, total)} from {total} product
      </div>

      {/* Search & Filter Controls */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '10px',
          marginBottom: '14px',
        }}
      >
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Find SKU or product name..."
          aria-label="Find SKU or product name"
          style={{
            minWidth: '240px',
            padding: '8px 10px',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
          }}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {filterButtons.map((btn) => {
            const isActive = activeFilter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => onFilterChange(btn.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontWeight: isActive ? 700 : 400,
                  backgroundColor: isActive ? '#111827' : '#f9fafb',
                  color: isActive ? '#ffffff' : '#111827',
                  cursor: 'pointer',
                }}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          role="status"
          style={{
            padding: '28px',
            textAlign: 'center',
            color: '#4b5563',
            backgroundColor: '#f9fafb',
            borderRadius: '6px',
          }}
        >
          loading products...
        </div>
      )}

      {/* Error State + Retry */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          style={{
            padding: '20px',
            borderRadius: '6px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <strong>Failed to load products:</strong> {errorMessage}
          </div>
          <button
            type="button"
            onClick={onRetry}
            style={{
              padding: '6px 14px',
              borderRadius: '6px',
              border: '1px solid #dc2626',
              backgroundColor: '#ffffff',
              color: '#dc2626',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMessage && filteredProducts.length === 0 && (
        <div
          style={{
            padding: '28px',
            textAlign: 'center',
            color: '#6b7280',
            backgroundColor: '#f9fafb',
            borderRadius: '6px',
          }}
        >
            No products match the current filter or search.
        </div>
      )}

      {/* Data Table */}
      {!isLoading && !errorMessage && filteredProducts.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '14px',
            }}
          >
            <thead>
              <tr style={{ borderBottom: '2px solid #e5e7eb', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>SKU</th>
                <th style={{ padding: '10px 8px' }}>Name</th>
                <th style={{ padding: '10px 8px' }}>Price</th>
                <th style={{ padding: '10px 8px' }}>Stock</th>
                <th style={{ padding: '10px 8px' }}>Status</th>
                <th style={{ padding: '10px 8px' }}>Last Movement</th>
                <th style={{ padding: '10px 8px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const isLowStock = product.stock <= LOW_STOCK_LIMIT;
                const isDeleting = deletingId === product.id;

                return (
                  <tr
                    key={product.id}
                    style={{ borderBottom: '1px solid #f3f4f6' }}
                  >
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace' }}>
                      {product.sku}
                    </td>
                    <td style={{ padding: '10px 8px', fontWeight: 500 }}>
                      {product.name}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      {formatRupiah(product.price)}
                    </td>
                    <td
                      style={{
                        padding: '10px 8px',
                        fontWeight: isLowStock ? 700 : 400,
                        color: isLowStock ? '#b45309' : '#111827',
                      }}
                    >
                      {product.stock}
                      {isLowStock ? ' (Low)' : ''}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '12px',
                          fontWeight: 600,
                          backgroundColor: product.is_active ? '#dcfce7' : '#f3f4f6',
                          color: product.is_active ? '#166534' : '#4b5563',
                        }}
                      >
                        {product.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px', color: '#4b5563' }}>
                      {formatTimeAgo(product.last_movement_at)}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => onAdjustStock(product)}
                        >
                          Adjust Stock
                        </button>
                        <button type="button" onClick={() => onEditProduct(product)}>
                          Edit
                        </button>
                        <button type="button" onClick={() => onViewMovements(product)}>
                          Movements
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteClick(product)}
                        >
                          {isDeleting ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && !errorMessage && total > pageSize && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            Previous
          </button>
          <span>
            Halaman {page} dari {Math.ceil(total / pageSize)}
          </span>
          <button
            type="button"
            disabled={page >= Math.ceil(total / pageSize)}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}