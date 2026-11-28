import type { ProductSummary } from '../api/types';
import { formatRupiah } from '../utils';

interface SummaryCardsProps {
  summary: ProductSummary | null;
  isLoading?: boolean;
}

const LOW_STOCK_THRESHOLD = 10;

/*
Every number comes from GET /api/products/summary, which aggregates over the
whole products table. That keeps the cards correct on page 2 and while a
filter is active; App refetches them after every mutation.
*/
export function SummaryCards({ summary, isLoading = false }: SummaryCardsProps) {
  const cards = [
    {
      label: 'Total Products',
      value: isLoading ? '...' : summary ? String(summary.total_products) : '—',
      hint: 'All products in the inventory',
    },
    {
      label: 'Active Products',
      value: isLoading ? '...' : summary ? String(summary.active_products) : '—',
      hint: 'Products with is_active = true',
    },
    {
      label: 'Total Stock Value',
      value: isLoading ? '...' : summary ? formatRupiah(summary.total_stock_value) : '—',
      hint: 'Sum of price × stock, all products',
    },
    {
      label: 'Low Stock',
      value: isLoading ? '...' : summary ? String(summary.low_stock_count) : '—',
      hint: `Stock ≤ ${LOW_STOCK_THRESHOLD}, all products`,
    },
  ];

  return (
    <section
      aria-label="Summary Inventory"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '12px',
        marginBottom: '20px',
      }}
    >
      {cards.map((card) => (
        <div
          key={card.label}
          style={{
            border: '1px solid #d1d5db',
            borderRadius: '8px',
            padding: '14px 16px',
            backgroundColor: '#ffffff',
          }}
        >
          <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>
            {card.label}
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#111827', marginBottom: '4px' }}>
            {card.value}
          </div>
          <div style={{ fontSize: '12px', color: '#9ca3af' }}>{card.hint}</div>
        </div>
      ))}
    </section>
  );
}