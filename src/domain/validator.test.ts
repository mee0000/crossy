import { describe, expect, it } from 'vitest';
import {
  resolvePlaceholderName,
  validateProductInput,
  type ProductInput,
} from './validator';

function createInput(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    name: '测试商品',
    originalPrice: '10000',
    exchangeRate: '0.0052',
    discountFactor: '1',
    rebateFactor: '1',
    adjustmentCny: '0',
    quantity: 1,
    customerUnitPrice: '80',
    placeHolderName: '商品 #1',
    ...overrides,
  };
}

describe('resolvePlaceholderName', () => {
  it('returns 商品 #1 when existingCountToday is 0', () => {
    expect(resolvePlaceholderName(0)).toBe('商品 #1');
  });

  it('returns 商品 #4 when existingCountToday is 3', () => {
    expect(resolvePlaceholderName(3)).toBe('商品 #4');
  });
});

describe('validateProductInput', () => {
  it('accepts a fully valid input', () => {
    const result = validateProductInput(createInput());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('测试商品');
      expect(result.value.quantity).toBe(1);
      expect(result.value.customerUnitPrice).toBe('80');
    }
  });

  it('accepts originalPrice boundary 0 and rejects negatives or invalid numbers', () => {
    expect(validateProductInput(createInput({ originalPrice: '0' })).ok).toBe(true);
    expect(validateProductInput(createInput({ originalPrice: '-0.01' })).ok).toBe(
      false,
    );
    expect(validateProductInput(createInput({ originalPrice: 'abc' })).ok).toBe(
      false,
    );
  });

  it('rejects exchangeRate=0 and accepts values strictly greater than 0', () => {
    expect(validateProductInput(createInput({ exchangeRate: '0' })).ok).toBe(false);
    expect(validateProductInput(createInput({ exchangeRate: '0.0001' })).ok).toBe(
      true,
    );
  });

  it('accepts discountFactor=0 and rejects negatives', () => {
    expect(validateProductInput(createInput({ discountFactor: '0' })).ok).toBe(true);
    expect(validateProductInput(createInput({ discountFactor: '-1' })).ok).toBe(
      false,
    );
  });

  it('accepts rebateFactor=0 and rejects negatives', () => {
    expect(validateProductInput(createInput({ rebateFactor: '0' })).ok).toBe(true);
    expect(validateProductInput(createInput({ rebateFactor: '-0.1' })).ok).toBe(
      false,
    );
  });

  it('accepts adjustmentCny=-5, 0, and positive finite numbers', () => {
    expect(validateProductInput(createInput({ adjustmentCny: '-5' })).ok).toBe(true);
    expect(validateProductInput(createInput({ adjustmentCny: '0' })).ok).toBe(true);
    expect(validateProductInput(createInput({ adjustmentCny: '3.5' })).ok).toBe(true);
    expect(
      validateProductInput(createInput({ adjustmentCny: Number.POSITIVE_INFINITY }))
        .ok,
    ).toBe(false);
  });

  it('rejects quantity=0 and non-integers, and accepts quantity=1', () => {
    expect(validateProductInput(createInput({ quantity: 0 })).ok).toBe(false);
    expect(validateProductInput(createInput({ quantity: 1.5 })).ok).toBe(false);
    expect(validateProductInput(createInput({ quantity: 1 })).ok).toBe(true);
  });

  it('accepts customerUnitPrice null, empty string, and 0, and rejects negatives', () => {
    expect(
      validateProductInput(createInput({ customerUnitPrice: null })).ok,
    ).toBe(true);
    expect(validateProductInput(createInput({ customerUnitPrice: '' })).ok).toBe(
      true,
    );
    expect(validateProductInput(createInput({ customerUnitPrice: '0' })).ok).toBe(
      true,
    );
    expect(validateProductInput(createInput({ customerUnitPrice: '-1' })).ok).toBe(
      false,
    );
  });

  it('uses placeHolderName when name is blank after trim', () => {
    const result = validateProductInput(
      createInput({
        name: '  ',
        placeHolderName: resolvePlaceholderName(0),
      }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('商品 #1');
    }
  });
});
