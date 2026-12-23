export type FixedCurrencyCode = 'USD' | 'CNY';
export type ElasticCurrencyCode =
  | 'KRW'
  | 'JPY'
  | 'THB'
  | 'EUR'
  | 'GBP'
  | 'HKD'
  | 'TWD'
  | 'SGD'
  | 'MYR'
  | 'VND'
  | 'AUD'
  | 'CAD';
export type CurrencyCode = FixedCurrencyCode | ElasticCurrencyCode;
export type RateStorageKey = `defaultRate${CurrencyCode}`;

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  defaultRate: string;
  rateKey: RateStorageKey;
  fixed: boolean;
}

export const DEFAULT_ELASTIC_CURRENCY: ElasticCurrencyCode = 'KRW';

const CURRENCY_CONFIGS: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    symbol: '$',
    name: '美元',
    defaultRate: '7.5',
    rateKey: 'defaultRateUSD',
    fixed: true,
  },
  CNY: {
    code: 'CNY',
    symbol: '¥',
    name: '人民币',
    defaultRate: '1',
    rateKey: 'defaultRateCNY',
    fixed: true,
  },
  KRW: {
    code: 'KRW',
    symbol: '₩',
    name: '韩元',
    defaultRate: '0.0052',
    rateKey: 'defaultRateKRW',
    fixed: false,
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: '日元',
    defaultRate: '0.048',
    rateKey: 'defaultRateJPY',
    fixed: false,
  },
  THB: {
    code: 'THB',
    symbol: '฿',
    name: '泰铢',
    defaultRate: '0.22',
    rateKey: 'defaultRateTHB',
    fixed: false,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: '欧元',
    defaultRate: '7.8',
    rateKey: 'defaultRateEUR',
    fixed: false,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: '英镑',
    defaultRate: '9.2',
    rateKey: 'defaultRateGBP',
    fixed: false,
  },
  HKD: {
    code: 'HKD',
    symbol: 'HK$',
    name: '港币',
    defaultRate: '0.92',
    rateKey: 'defaultRateHKD',
    fixed: false,
  },
  TWD: {
    code: 'TWD',
    symbol: 'NT$',
    name: '新台币',
    defaultRate: '0.23',
    rateKey: 'defaultRateTWD',
    fixed: false,
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    name: '新加坡元',
    defaultRate: '5.4',
    rateKey: 'defaultRateSGD',
    fixed: false,
  },
  MYR: {
    code: 'MYR',
    symbol: 'RM',
    name: '马来西亚林吉特',
    defaultRate: '1.65',
    rateKey: 'defaultRateMYR',
    fixed: false,
  },
  VND: {
    code: 'VND',
    symbol: '₫',
    name: '越南盾',
    defaultRate: '0.00028',
    rateKey: 'defaultRateVND',
    fixed: false,
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    name: '澳元',
    defaultRate: '4.7',
    rateKey: 'defaultRateAUD',
    fixed: false,
  },
  CAD: {
    code: 'CAD',
    symbol: 'C$',
    name: '加元',
    defaultRate: '5.2',
    rateKey: 'defaultRateCAD',
    fixed: false,
  },
};

export const ELASTIC_CURRENCIES: ElasticCurrencyCode[] = [
  'KRW',
  'JPY',
  'THB',
  'EUR',
  'GBP',
  'HKD',
  'TWD',
  'SGD',
  'MYR',
  'VND',
  'AUD',
  'CAD',
];

export const ALL_CURRENCY_CODES: CurrencyCode[] = ['USD', 'CNY', ...ELASTIC_CURRENCIES];

export function isCurrencyCode(value: string): value is CurrencyCode {
  return value in CURRENCY_CONFIGS;
}

export function isElasticCurrency(value: string): value is ElasticCurrencyCode {
  return (ELASTIC_CURRENCIES as string[]).includes(value);
}

export function getCurrencyConfig(code: string): CurrencyConfig {
  if (!isCurrencyCode(code)) {
    throw new Error(`未知币种 ${code}`);
  }
  return CURRENCY_CONFIGS[code];
}

export function rateStorageKey(code: CurrencyCode): RateStorageKey {
  return getCurrencyConfig(code).rateKey;
}

export function createDefaultRateMap(): Record<RateStorageKey, string> {
  const rates = {} as Record<RateStorageKey, string>;
  for (const code of ALL_CURRENCY_CODES) {
    const config = CURRENCY_CONFIGS[code];
    rates[config.rateKey] = config.defaultRate;
  }
  rates.defaultRateCNY = '1';
  return rates;
}
