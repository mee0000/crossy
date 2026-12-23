import Decimal from 'decimal.js';
import type {
  CalculatedProduct,
  ProductRecord,
  SummaryMetrics,
} from '../types/models';

type UnitCostInput = Pick<
  ProductRecord,
  | 'originalPrice'
  | 'exchangeRate'
  | 'discountFactor'
  | 'rebateFactor'
  | 'adjustmentCny'
>;

function decimalString(value: Decimal): string {
  return value.isZero() ? '0' : value.toString();
}

function isQuoted(customerUnitPrice: string | null): customerUnitPrice is string {
  return customerUnitPrice !== null && customerUnitPrice !== '';
}

export function calculateUnitCost(item: UnitCostInput): string {
  const cost = new Decimal(item.originalPrice)
    .times(item.exchangeRate)
    .times(item.discountFactor)
    .times(item.rebateFactor)
    .plus(item.adjustmentCny);
  return decimalString(cost);
}

export function calculateUnitDifference(
  unitCost: string,
  customerUnitPrice: string | null,
): string | null {
  if (!isQuoted(customerUnitPrice)) {
    return null;
  }
  return decimalString(new Decimal(customerUnitPrice).minus(unitCost));
}

export function prepareProductForSave(
  item: Omit<ProductRecord, 'unitCost' | 'unitDifference'>,
): ProductRecord {
  const unitCost = calculateUnitCost(item);
  const unitDifference = calculateUnitDifference(unitCost, item.customerUnitPrice);
  return {
    ...item,
    unitCost,
    unitDifference,
  };
}

export function calculateProductMetrics(item: ProductRecord): CalculatedProduct {
  const totalCost = decimalString(new Decimal(item.unitCost).times(item.quantity));

  if (!isQuoted(item.customerUnitPrice)) {
    return {
      ...item,
      totalCost,
      totalCustomerPrice: null,
      totalDifference: null,
    };
  }

  const totalCustomerPrice = decimalString(
    new Decimal(item.customerUnitPrice).times(item.quantity),
  );
  const totalDifference = decimalString(
    new Decimal(totalCustomerPrice).minus(totalCost),
  );

  return {
    ...item,
    totalCost,
    totalCustomerPrice,
    totalDifference,
  };
}

export function summarizeSelectedProducts(
  items: CalculatedProduct[],
): SummaryMetrics {
  let totalQuantity = 0;
  let unquotedCount = 0;
  let totalPurchaseCost = new Decimal(0);
  let quotedCustomerTotal = new Decimal(0);
  let quotedCostTotal = new Decimal(0);

  for (const item of items) {
    totalQuantity += item.quantity;
    totalPurchaseCost = totalPurchaseCost.plus(item.totalCost);

    if (item.totalCustomerPrice === null) {
      unquotedCount += 1;
      continue;
    }

    quotedCustomerTotal = quotedCustomerTotal.plus(item.totalCustomerPrice);
    quotedCostTotal = quotedCostTotal.plus(item.totalCost);
  }

  return {
    selectedCount: items.length,
    totalQuantity,
    unquotedCount,
    totalPurchaseCost: decimalString(totalPurchaseCost),
    totalCustomerQuote: decimalString(quotedCustomerTotal),
    totalEstimatedDiff: decimalString(quotedCustomerTotal.minus(quotedCostTotal)),
  };
}

export function formatCny(value: string | null): string {
  if (value === null) {
    return '--';
  }
  const rounded = new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return `¥${rounded.toFixed(2)}`;
}
