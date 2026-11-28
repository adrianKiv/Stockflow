export type MovementType = 'in' | 'out';

export type OrderStatus = 'CREATED' | 'CANCELLED' | string;

export interface Product {
  id: number;
  sku: string;
  name: string;
  price: number;
  stock: number;
  is_active: boolean;
  created_at: string;
  last_movement_at?: string | null;
}

export interface ProductsListResponse {
  data: Product[];
  page: number;
  limit: number;
  total: number;
}

export interface ProductSummary {
  total_products: number;
  active_products: number;
  total_stock_value: number;
  low_stock_count: number;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  price: number;
  stock: number;
  is_active?: boolean;
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  price?: number;
  stock?: number;
  is_active?: boolean;
}

export interface AdjustStockInput {
  type: MovementType;
  qty: number;
  note?: string;
}

export interface StockMovement {
  id: number;
  product_id: number;
  type: MovementType;
  qty: number;
  note: string | null;
  created_at: string;
}

export interface StockMovementsResponse {
  data: StockMovement[];
}

export interface AdjustStockResponse {
  product: Product;
  movement: StockMovement;
}

export interface OrderItemInput {
  sku: string;
  qty: number;
}

export interface CreateOrderInput {
  customer: string;
  items: OrderItemInput[];
}

export interface OrderItem {
  id?: number;
  order_id?: number;
  sku: string;
  qty: number;
  unit_price: number;
}

export interface SalesOrder {
  id: number;
  customer: string;
  status: OrderStatus;
  total: number;
  created_at: string;
  cancelled_at?: string | null;
  items: OrderItem[];
}

export interface InsufficientStockDetail {
  code: 'INSUFFICIENT_STOCK';
  sku?: string;
  available: number;
}

export type StructuredErrorCode =
  | 'INSUFFICIENT_STOCK'
  | 'ORDER_ALREADY_CANCELLED'
  | 'PRODUCT_HAS_HISTORY'
  | string;

export interface StructuredErrorObject {
  code: StructuredErrorCode;
  sku?: string;
  available?: number;
  message?: string;
}

export interface ApiErrorEnvelope {
  error: string | StructuredErrorObject;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: StructuredErrorCode;
  public readonly sku?: string;
  public readonly available?: number;
  public readonly rawBody: unknown;

  constructor(params: {
    message: string;
    status: number;
    code?: StructuredErrorCode;
    sku?: string;
    available?: number;
    rawBody: unknown;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.sku = params.sku;
    this.available = params.available;
    this.rawBody = params.rawBody;
  }
}