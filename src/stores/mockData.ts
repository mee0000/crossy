import {
  calculateProductMetrics,
  prepareProductForSave,
} from '../domain/calculator';
import type { CalculatedProduct, ProductRecord } from '../types/models';

function createMockProduct(
  draft: Omit<ProductRecord, 'unitCost' | 'unitDifference'>,
): CalculatedProduct {
  return calculateProductMetrics(prepareProductForSave(draft));
}

export const mockTodayProducts: CalculatedProduct[] = [
  createMockProduct({
    id: 'mock-1',
    createdAt: 1_766_300_000_000,
    recordDate: '2026-12-21',
    imageId: null,
    name: '济州柑橘巧克力',
    currency: 'KRW',
    originalPrice: '18000',
    exchangeRate: '0.0052',
    discountFactor: '1',
    rebateFactor: '1',
    adjustmentCny: '0',
    quantity: 2,
    tag: '自留',
    customerUnitPrice: '120',
  }),
  createMockProduct({
    id: 'mock-2',
    createdAt: 1_766_300_100_000,
    recordDate: '2026-12-21',
    imageId: null,
    name: '维生素软糖',
    currency: 'USD',
    originalPrice: '24.9',
    exchangeRate: '7.25',
    discountFactor: '0.95',
    rebateFactor: '1',
    adjustmentCny: '0',
    quantity: 1,
    tag: '帮带',
    customerUnitPrice: '200',
  }),
  createMockProduct({
    id: 'mock-3',
    createdAt: 1_766_300_200_000,
    recordDate: '2026-12-21',
    imageId: null,
    name: '保湿面膜套装',
    currency: 'KRW',
    originalPrice: '32000',
    exchangeRate: '0.0052',
    discountFactor: '0.9',
    rebateFactor: '1',
    adjustmentCny: '-5',
    quantity: 3,
    tag: '已买',
    customerUnitPrice: null,
  }),
];

export const mockDefaultRates = {
  KRW: '0.0052',
  USD: '7.25',
} as const;
