import type { CurrencyCode, ElasticCurrencyCode } from '../domain/currencies';

export type Currency = CurrencyCode;
export type ItemTag = '自留' | '帮带' | '已买';

export interface ProductRecord {
  id: string;
  createdAt: number;
  recordDate: string;
  imageId: string | null;
  name: string;
  currency: Currency;
  originalPrice: string;
  exchangeRate: string;
  discountFactor: string;
  rebateFactor: string;
  adjustmentCny: string;
  quantity: number;
  tag: ItemTag;
  customerUnitPrice: string | null;
  unitCost: string;              // 保存时计算并持久化
  unitDifference: string | null; // 保存时计算并持久化
}

export interface ImageRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  size: number;
  createdAt: number;
}

export interface AppSettings {
  id: 'global';
  defaultRateKRW: string;
  defaultRateUSD: string;
  defaultRateCNY: '1';
  defaultRateJPY: string;
  defaultRateTHB: string;
  defaultRateEUR: string;
  defaultRateGBP: string;
  defaultRateHKD: string;
  defaultRateTWD: string;
  defaultRateSGD: string;
  defaultRateMYR: string;
  defaultRateVND: string;
  defaultRateAUD: string;
  defaultRateCAD: string;
  elasticCurrency: ElasticCurrencyCode;
  dataVersion: number;
}

export interface CalculatedProduct extends ProductRecord {
  totalCost: string;
  totalCustomerPrice: string | null;
  totalDifference: string | null;
}

export interface SummaryMetrics {
  selectedCount: number;
  totalQuantity: number;
  unquotedCount: number;
  totalPurchaseCost: string;   // 含未报价商品
  totalCustomerQuote: string;  // 仅已报价商品
  totalEstimatedDiff: string;  // 仅已报价商品对应的成本参与
}

export interface CustomerExportItemDTO {
  imageBlob: Blob | null;
  name: string;
  quantity: number;
  customerUnitPrice: string | null;
  totalCustomerPrice: string | null;
}

export interface CostExportItemDTO extends CalculatedProduct {
  imageBlob: Blob | null;
}

export type RuntimeSelection = Set<string>;

export interface BackupImage {
  id: string;
  mimeType: string;
  size: number;
  createdAt: number;
  dataUrl: string;
}

export interface BackupV1 {
  dataVersion: 1;
  settings: AppSettings;
  products: ProductRecord[];
  images: BackupImage[];
}
