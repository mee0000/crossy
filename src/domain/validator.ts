import Decimal from 'decimal.js';

export interface ProductInput {
  name: string;
  originalPrice: string | number;
  exchangeRate: string | number;
  discountFactor: string | number;
  rebateFactor: string | number;
  adjustmentCny: string | number;
  quantity: string | number;
  customerUnitPrice: string | null;
  placeHolderName: string;
}

export interface ValidatedProductInput {
  name: string;
  originalPrice: string;
  exchangeRate: string;
  discountFactor: string;
  rebateFactor: string;
  adjustmentCny: string;
  quantity: number;
  customerUnitPrice: string | null;
}

export type ProductValidationResult =
  | { ok: true; value: ValidatedProductInput }
  | { ok: false; errors: string[] };

export function resolvePlaceholderName(existingCountToday: number): string {
  return `商品 #${existingCountToday + 1}`;
}

function parseFiniteDecimal(value: string | number): Decimal | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    return new Decimal(value);
  }

  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }

  try {
    const parsed = new Decimal(trimmed);
    return parsed.isFinite() ? parsed : null;
  } catch {
    return null;
  }
}

function decimalToInputString(value: Decimal): string {
  return value.isZero() ? '0' : value.toString();
}

export function validateProductInput(
  input: ProductInput,
): ProductValidationResult {
  const errors: string[] = [];

  const originalPrice = parseFiniteDecimal(input.originalPrice);
  if (originalPrice === null || originalPrice.lt(0)) {
    errors.push('originalPrice 必须是大于等于 0 的合法数字');
  }

  const exchangeRate = parseFiniteDecimal(input.exchangeRate);
  if (exchangeRate === null || exchangeRate.lte(0)) {
    errors.push('exchangeRate 必须是大于 0 的合法数字');
  }

  const discountFactor = parseFiniteDecimal(input.discountFactor);
  if (discountFactor === null || discountFactor.lt(0)) {
    errors.push('discountFactor 必须是大于等于 0 的合法数字');
  }

  const rebateFactor = parseFiniteDecimal(input.rebateFactor);
  if (rebateFactor === null || rebateFactor.lt(0)) {
    errors.push('rebateFactor 必须是大于等于 0 的合法数字');
  }

  const adjustmentCny = parseFiniteDecimal(input.adjustmentCny);
  if (adjustmentCny === null) {
    errors.push('adjustmentCny 必须是有限数字');
  }

  const quantityDecimal = parseFiniteDecimal(input.quantity);
  const quantity =
    quantityDecimal !== null && quantityDecimal.isInteger()
      ? quantityDecimal.toNumber()
      : null;
  if (quantity === null || quantity < 1) {
    errors.push('quantity 必须是大于等于 1 的整数');
  }

  let customerUnitPrice: string | null = null;
  if (input.customerUnitPrice !== null && input.customerUnitPrice !== '') {
    const parsedCustomerPrice = parseFiniteDecimal(input.customerUnitPrice);
    if (parsedCustomerPrice === null || parsedCustomerPrice.lt(0)) {
      errors.push('customerUnitPrice 必须为空，或是大于等于 0 的合法数字');
    } else {
      customerUnitPrice = decimalToInputString(parsedCustomerPrice);
    }
  }

  const trimmedName = input.name.trim();
  const name = trimmedName === '' ? input.placeHolderName.trim() : trimmedName;
  if (trimmedName === '' && name === '') {
    errors.push('name 为空时必须提供 placeHolderName');
  }

  if (
    errors.length > 0 ||
    originalPrice === null ||
    exchangeRate === null ||
    discountFactor === null ||
    rebateFactor === null ||
    adjustmentCny === null ||
    quantity === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      name,
      originalPrice: decimalToInputString(originalPrice),
      exchangeRate: decimalToInputString(exchangeRate),
      discountFactor: decimalToInputString(discountFactor),
      rebateFactor: decimalToInputString(rebateFactor),
      adjustmentCny: decimalToInputString(adjustmentCny),
      quantity,
      customerUnitPrice,
    },
  };
}
