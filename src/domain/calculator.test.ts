import { describe, expect, it } from 'vitest';
import type { ProductRecord } from '../types/models';
import {
  calculateProductMetrics,
  calculateUnitCost,
  calculateUnitDifference,
  formatCny,
  prepareProductForSave,
  summarizeSelectedProducts,
} from './calculator';

function createProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
    id: 'product-1',
    createdAt: 1_700_000_000_000,
    recordDate: '2026-12-21',
    imageId: null,
    name: '测试商品',
    currency: 'KRW',
    originalPrice: '10000',
    exchangeRate: '0.0052',
    discountFactor: '1',
    rebateFactor: '1',
    adjustmentCny: '0',
    quantity: 1,
    tag: '自留',
    customerUnitPrice: '80',
    unitCost: '52',
    unitDifference: '28',
    ...overrides,
  };
}

describe('calculateUnitCost', () => {
  it('computes 10000 × 0.0052 × 1 × 1 + 0 as 52', () => {
    expect(calculateUnitCost(createProduct())).toBe('52');
  });

  it('computes 10000 × 0.0052 × 0.9 × 0.95 + 0 as 44.46', () => {
    expect(
      calculateUnitCost(
        createProduct({
          discountFactor: '0.9',
          rebateFactor: '0.95',
        }),
      ),
    ).toBe('44.46');
  });

  it('computes 10000 × 0.0052 × 1 × 1 + (-5) as 47', () => {
    expect(calculateUnitCost(createProduct({ adjustmentCny: '-5' }))).toBe('47');
  });

  it('avoids floating-point drift for 0.1 × 0.2', () => {
    expect(
      calculateUnitCost(
        createProduct({
          originalPrice: '0.1',
          exchangeRate: '0.2',
        }),
      ),
    ).toBe('0.02');
  });
});

describe('calculateUnitDifference', () => {
  it('returns 28 for cost 52 and quote 80', () => {
    expect(calculateUnitDifference('52', '80')).toBe('28');
  });

  it('returns null when customerUnitPrice is null', () => {
    expect(calculateUnitDifference('52', null)).toBeNull();
  });

  it('returns -10 for cost 80 and quote 70', () => {
    expect(calculateUnitDifference('80', '70')).toBe('-10');
  });
});

describe('prepareProductForSave', () => {
  it('fills unitCost and unitDifference after dropping persisted fields', () => {
    const product = createProduct({
      customerUnitPrice: '80',
      unitCost: '999',
      unitDifference: '999',
    });
    const draft = (({
      unitCost,
      unitDifference,
      ...rest
    }: ProductRecord) => {
      expect(unitCost).toBe('999');
      expect(unitDifference).toBe('999');
      return rest;
    })(product);

    const saved = prepareProductForSave(draft);
    expect(saved.unitCost).toBe('52');
    expect(saved.unitDifference).toBe('28');
  });

  it('sets unitDifference to null when unquoted', () => {
    const product = createProduct({
      customerUnitPrice: null,
      unitDifference: null,
    });
    const { unitCost, unitDifference, ...draft } = product;
    expect(unitCost).toBe('52');
    expect(unitDifference).toBeNull();

    const saved = prepareProductForSave(draft);
    expect(saved.unitCost).toBe('52');
    expect(saved.unitDifference).toBeNull();
  });
});

describe('calculateProductMetrics', () => {
  it('derives totals from persisted unitCost when quantity is 3', () => {
    const metrics = calculateProductMetrics(
      createProduct({
        quantity: 3,
        unitCost: '52',
        customerUnitPrice: '80',
      }),
    );

    expect(metrics.totalCost).toBe('156');
    expect(metrics.totalCustomerPrice).toBe('240');
    expect(metrics.totalDifference).toBe('84');
    expect(metrics.unitCost).toBe('52');
  });

  it('keeps customer totals null when unquoted', () => {
    const metrics = calculateProductMetrics(
      createProduct({
        customerUnitPrice: null,
        unitDifference: null,
      }),
    );

    expect(metrics.totalCustomerPrice).toBeNull();
    expect(metrics.totalDifference).toBeNull();
  });
});

describe('summarizeSelectedProducts', () => {
  it('summarizes mixed quoted and unquoted products', () => {
    const quoted = calculateProductMetrics(
      createProduct({
        id: 'quoted',
        unitCost: '50',
        customerUnitPrice: '80',
        quantity: 2,
        unitDifference: '30',
      }),
    );
    const unquoted = calculateProductMetrics(
      createProduct({
        id: 'unquoted',
        unitCost: '100',
        customerUnitPrice: null,
        quantity: 1,
        unitDifference: null,
      }),
    );

    expect(summarizeSelectedProducts([quoted, unquoted])).toEqual({
      selectedCount: 2,
      totalQuantity: 3,
      unquotedCount: 1,
      totalPurchaseCost: '200',
      totalCustomerQuote: '160',
      totalEstimatedDiff: '60',
    });
  });

  it('returns 0 estimated diff when every product is unquoted', () => {
    const unquoted = calculateProductMetrics(
      createProduct({
        customerUnitPrice: null,
        unitDifference: null,
      }),
    );

    expect(summarizeSelectedProducts([unquoted]).totalEstimatedDiff).toBe('0');
  });

  it('returns zeros for an empty list', () => {
    expect(summarizeSelectedProducts([])).toEqual({
      selectedCount: 0,
      totalQuantity: 0,
      unquotedCount: 0,
      totalPurchaseCost: '0',
      totalCustomerQuote: '0',
      totalEstimatedDiff: '0',
    });
  });
});

describe('formatCny', () => {
  it('rounds 12.345 half up to ¥12.35', () => {
    expect(formatCny('12.345')).toBe('¥12.35');
  });

  it('rounds 12.344 to ¥12.34', () => {
    expect(formatCny('12.344')).toBe('¥12.34');
  });

  it('returns -- for null', () => {
    expect(formatCny(null)).toBe('--');
  });
});
