import { ApiClientError } from './types';
import type {
  AdjustStockInput,
  AdjustStockResponse,
  CreateOrderInput,
  CreateProductInput,
  Product,
  ProductsListResponse,
  ProductSummary,
  SalesOrder,
  StockMovementsResponse,
  UpdateProductInput,
} from './types';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

function buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseErrorPayload(status: number, body: unknown): ApiClientError {
  if (isRecord(body) && 'error' in body) {
    const errVal = body.error;

    if (typeof errVal === 'string') {
      return new ApiClientError({
        message: errVal || `Request failed with status ${status}`,
        status,
        rawBody: body,
      });
    }

    if (isRecord(errVal)) {
      const code = typeof errVal.code === 'string' ? errVal.code : undefined;
      const sku = typeof errVal.sku === 'string' ? errVal.sku : undefined;
      const available = typeof errVal.available === 'number' ? errVal.available : undefined;
      const explicitMsg = typeof errVal.message === 'string' ? errVal.message : undefined;

      let message = explicitMsg ?? code ?? `Request failed with status ${status}`;
      if (!explicitMsg && code === 'INSUFFICIENT_STOCK') {
        message = sku
          ? `Insufficient stock for SKU ${sku} (available: ${available ?? 0})`
          : `Insufficient stock (available: ${available ?? 0})`;
      } else if (!explicitMsg && code === 'ORDER_ALREADY_CANCELLED') {
        message = 'Order has already been cancelled and cannot be cancelled again';
      } else if (!explicitMsg && code === 'PRODUCT_HAS_HISTORY') {
        message = 'Product has a history of stock movements and cannot be deleted';
      }

      return new ApiClientError({
        message,
        status,
        code,
        sku,
        available,
        rawBody: body,
      });
    }
  }

  if (typeof body === 'string' && body.trim() !== '') {
    return new ApiClientError({
      message: body,
      status,
      rawBody: body,
    });
  }

  return new ApiClientError({
    message: `Request failed with status ${status}`,
    status,
    rawBody: body,
  });
}

function unwrapData<T>(raw: T | { data: T }): T {
  if (typeof raw === 'object' && raw !== null && 'data' in raw) {
    const wrapped = raw as { data?: T };
    if (wrapped.data !== undefined && wrapped.data !== null) {
      return wrapped.data;
    }
  }
  return raw as T;
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    query?: Record<string, string | number | undefined>;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const url = buildUrl(path, options.query);
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers ?? {}),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkError) {
    throw new ApiClientError({
      message:
        networkError instanceof Error
          ? `Failed connect to server: ${networkError.message}`
          : 'Failed connect to server',
      status: 0,
      rawBody: null,
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  let parsedBody: unknown;

  if (contentType.includes('application/json')) {
    try {
      parsedBody = await response.json();
    } catch (parseError) {
      throw new ApiClientError({
        message:
          parseError instanceof Error
            ? `Invalid JSON response: ${parseError.message}`
            : 'Invalid JSON response',
        status: response.status,
        rawBody: null,
      });
    }
  } else {
    const text = await response.text();
    parsedBody = text || null;
  }

  if (!response.ok) {
    throw parseErrorPayload(response.status, parsedBody);
  }

  return parsedBody as T;
}

export const apiClient = {
  async getProducts(params?: { search?: string; page?: number; limit?: number }) {
    return request<ProductsListResponse>('/api/products', {
      query: {
        search: params?.search,
        page: params?.page,
        limit: params?.limit,
      },
    });
  },

  async getSummary(): Promise<ProductSummary> {
    return request<ProductSummary>('/api/products/summary');
  },

  async createProduct(payload: CreateProductInput): Promise<Product> {
    const res = await request<Product | { data: Product }>('/api/products', {
      method: 'POST',
      body: payload,
    });
    return unwrapData(res);
  },

  async updateProduct(id: number, payload: UpdateProductInput): Promise<Product> {
    const res = await request<Product | { data: Product }>(`/api/products/${id}`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapData(res);
  },

  async deleteProduct(id: number) {
    const res = await request<void | { data: void }>(`/api/products/${id}`, {
      method: 'DELETE',
    });
    return unwrapData(res);
  },

  async adjustStock(id: number, payload: AdjustStockInput): Promise<Product> {
    const res = await request<AdjustStockResponse>(`/api/products/${id}/stock`, {
      method: 'POST',
      body: payload,
    });
    return res.product;
  },

  async getProductMovements(id: number) {
    return request<StockMovementsResponse>(`/api/products/${id}/movements`);
  },

  async createOrder(payload: CreateOrderInput, options?: { idempotencyKey?: string }): Promise<SalesOrder> {
    const res = await request<SalesOrder | { data: SalesOrder }>('/api/orders', {
      method: 'POST',
      body: payload,
      headers: options?.idempotencyKey
        ? { 'Idempotency-Key': options.idempotencyKey }
        : undefined,
    });
    return unwrapData(res);
  },

  async getOrder(id: number): Promise<SalesOrder> {
    const res = await request<SalesOrder | { data: SalesOrder }>(`/api/orders/${id}`);
    return unwrapData(res);
  },

  async cancelOrder(id: number) {
    const res = await request<SalesOrder | { data: SalesOrder }>(`/api/orders/${id}/cancel`, {
      method: 'POST',
    });
    return unwrapData(res);
  },
};