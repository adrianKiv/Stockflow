import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { apiClient } from './api/client';
import { ApiClientError } from './api/types';
import type { Product, ProductSummary } from './api/types';
import { SummaryCards } from './components/sumcard';
import { ProductsTable } from './components/tproduct';
import type { ProductFilter } from './components/tproduct';
import { AdjustStockModal } from './components/adjuststock';
import { OrderPanel } from './components/orderp';
import { ProductMovementsModal } from './components/movements';
import { useDebounce } from './utils';

type ActionNotice = {
  type: 'success' | 'error';
  message: string;
};

type NewProductForm = {
  sku: string;
  name: string;
  price: string;
  stock: string;
  isActive: boolean;
};

const emptyProductForm: NewProductForm = {
  sku: '',
  name: '',
  price: '',
  stock: '0',
  isActive: true,
};
const PRODUCTS_PAGE_SIZE = 10;

const styles: Record<string, CSSProperties> = {
  main: {
    maxWidth: '1120px',
    margin: '0 auto',
    padding: '24px 16px 48px',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#111827',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: '8px',
    marginBottom: '20px',
  },
  notice: {
    padding: '10px 14px',
    borderRadius: '6px',
    marginBottom: '16px',
    fontSize: '14px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    zIndex: 50,
  },
  modal: {
    width: '100%',
    maxWidth: '440px',
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    padding: '20px',
    border: '1px solid #d1d5db',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '14px',
  },
  field: { marginBottom: '10px' },
  label: {
    display: 'block',
    fontSize: '13px',
    fontWeight: 600,
    marginBottom: '4px',
  },
  input: {
    width: '100%',
    padding: '8px 10px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    boxSizing: 'border-box' as const,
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
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiClientError ? error.message : fallback;

export function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<ActionNotice | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ProductFilter>('all');
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [movementsProduct, setMovementsProduct] = useState<Product | null>(null);
  const [page, setPage] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const [summary, setSummary] = useState<ProductSummary | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState<NewProductForm>(emptyProductForm);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const loadProducts = useCallback(async () => {
    try {
      const [response, summaryResponse] = await Promise.all([
        apiClient.getProducts({
          search: debouncedSearch,
          page,
          limit: PRODUCTS_PAGE_SIZE,
        }),
        apiClient.getSummary(),
      ]);
      if (response.data.length === 0 && response.total > 0 && page > 1) {
        setPage(page - 1);
        return;
      }
      setProducts(response.data);
      setTotalProducts(response.total);
      setSummary(summaryResponse);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Failed to load products. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, page]);

  useEffect(() => {
    void Promise.resolve().then(loadProducts);
  }, [loadProducts]);

  const handleDeleteProduct = async (product: Product) => {
    setActionNotice(null);

    try {
      await apiClient.deleteProduct(product.id);
      setActionNotice({
        type: 'success',
        message: `Product "${product.name}" (${product.sku}) successfully deleted.`,
      });
      await loadProducts();
    } catch (error) {
      setActionNotice({
        type: 'error',
        message: getErrorMessage(error, 'Failed to delete product'),
      });
    }
  };

  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setNewProduct({ ...emptyProductForm });
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const handleOpenEditModal = (product: Product) => {
    setEditingProduct(product);
    setNewProduct({
      sku: product.sku,
      name: product.name,
      price: String(product.price),
      stock: String(product.stock),
      isActive: product.is_active,
    });
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const updateNewProduct = (field: keyof NewProductForm, value: string | boolean) => {
    setNewProduct((current) => ({ ...current, [field]: value } as NewProductForm));
  };

  const handleSaveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setActionNotice(null);

    const sku = newProduct.sku.trim();
    const name = newProduct.name.trim();
    const price = Number(newProduct.price);
    const stock = Number(newProduct.stock);

    if (!sku || !name) {
      setCreateError('SKU and name of the product are required');
      return;
    }
    if (!Number.isInteger(price) || price < 0) {
      setCreateError('Price must be an integer greater than or equal to 0');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setCreateError('Initial stock must be an integer greater than or equal to 0');
      return;
    }

    setIsCreating(true);
    try {
      const payload = {
        sku,
        name,
        price,
        stock,
        is_active: newProduct.isActive,
      };
      const saved = editingProduct
        ? await apiClient.updateProduct(editingProduct.id, payload)
        : await apiClient.createProduct(payload);

      setIsCreateOpen(false);
      setActionNotice({
        type: 'success',
        message: editingProduct
          ? `Product "${saved.name}" (${saved.sku}) successfully updated.`
          : `Product "${saved.name}" (${saved.sku}) successfully added.`,
      });
      await loadProducts();
    } catch (error) {
      setCreateError(
        getErrorMessage(error, editingProduct ? 'Failed to update product' : 'Failed to save new product')
      );
    } finally {
      setIsCreating(false);
    }
  };

  const noticeStyle = {
    ...styles.notice,
    backgroundColor: actionNotice?.type === 'error' ? '#fef2f2' : '#ecfdf5',
    border: `1px solid ${actionNotice?.type === 'error' ? '#fecaca' : '#a7f3d0'}`,
    color: actionNotice?.type === 'error' ? '#991b1b' : '#065f46',
  };

  return (
    <main style={styles.main}>
      <header style={styles.header}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px' }}>StockFlow</h1>
          <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#6b7280' }}>
            Inventory &amp; Sales Order Management Dashboard
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsLoading(true);
            void loadProducts();
          }}
          disabled={isLoading}
        >
          {isLoading ? 'Refreshing...' : 'Refresh Data'}
        </button>
      </header>

      {actionNotice && (
        <div style={noticeStyle} role={actionNotice.type === 'error' ? 'alert' : 'status'}>
          <span>{actionNotice.message}</span>
          <button type="button" onClick={() => setActionNotice(null)} aria-label="Close notification">
            ✕
          </button>
        </div>
      )}

      <SummaryCards summary={summary} isLoading={isLoading} />

      <ProductsTable
        products={products}
        searchQuery={searchQuery}
        onSearchChange={(value) => {
          setSearchQuery(value);
          setPage(1);
        }}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        page={page}
        pageSize={PRODUCTS_PAGE_SIZE}
        total={totalProducts}
        onPageChange={setPage}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => {
          setIsLoading(true);
          void loadProducts();
        }}
        onAdjustStock={(product) => setAdjustingProduct(product)}
        onEditProduct={handleOpenEditModal}
        onViewMovements={setMovementsProduct}
        onDeleteProduct={handleDeleteProduct}
        onOpenCreateProduct={handleOpenCreateModal}
      />

      <OrderPanel products={products} onOrderMutated={loadProducts} />
      <ProductMovementsModal
        key={movementsProduct?.id ?? 'closed'}
        product={movementsProduct}
        onClose={() => setMovementsProduct(null)}
      />

      <AdjustStockModal
        key={adjustingProduct?.id ?? 'closed'}
        product={adjustingProduct}
        onClose={() => setAdjustingProduct(null)}
        onSuccess={async (updatedProduct) => {
          setActionNotice({
            type: 'success',
            message: `Stock "${updatedProduct.sku}" updated to ${updatedProduct.stock}.`,
          });
          await loadProducts();
        }}
      />

      {isCreateOpen && (
        <div style={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="create-product-title">
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <h2 id="create-product-title" style={{ margin: 0, fontSize: '18px' }}>
                {editingProduct ? 'Edit Product' : 'Add Product'}
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                disabled={isCreating}
                aria-label={editingProduct ? 'Close modal edit product' : 'Close modal add product'}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct}>
              <div style={styles.field}>
                <label htmlFor="new-sku" style={styles.label}>SKU</label>
                <input
                  id="new-sku"
                  type="text"
                  value={newProduct.sku}
                  disabled={isCreating}
                  onChange={(event) => updateNewProduct('sku', event.target.value)}
                  placeholder="Ex: SKU-001"
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label htmlFor="new-name" style={styles.label}>Product Name</label>
                <input
                  id="new-name"
                  type="text"
                  value={newProduct.name}
                  disabled={isCreating}
                  onChange={(event) => updateNewProduct('name', event.target.value)}
                  placeholder="Ex: Mechanical Keyboard"
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label htmlFor="new-price" style={styles.label}>Price (IDR integer)</label>
                <input
                  id="new-price"
                  type="number"
                  min={0}
                  step={1}
                  value={newProduct.price}
                  disabled={isCreating}
                  onChange={(event) => updateNewProduct('price', event.target.value)}
                  placeholder="Ex: 1234567"
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label htmlFor="new-stock" style={styles.label}>Initial Stock</label>
                <input
                  id="new-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={newProduct.stock}
                  disabled={isCreating}
                  onChange={(event) => updateNewProduct('stock', event.target.value)}
                  style={styles.input}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={newProduct.isActive}
                    disabled={isCreating}
                    onChange={(event) => updateNewProduct('isActive', event.target.checked)}
                  />
                  Active Product
                </label>
              </div>

              {createError && <div style={styles.error} role="alert">{createError}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setIsCreateOpen(false)} disabled={isCreating}>
                  Cancel
                </button>
                <button type="submit" disabled={isCreating}>
                  {isCreating ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
