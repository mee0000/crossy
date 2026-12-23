import { getImageBlob } from '../db/indexedDb';
import { formatCny } from '../domain/calculator';
import type {
  CalculatedProduct,
  CostExportItemDTO,
  CustomerExportItemDTO,
} from '../types/models';

const PAGE_SIZE = 15;
const MAX_CANVAS_HEIGHT = 4096;
const CANVAS_WIDTH = 750;
const JPEG_QUALITY = 0.9;
const HEADER_HEIGHT = 120;
const FOOTER_HEIGHT = 64;
const CUSTOMER_ROW_HEIGHT = 112;
const COST_ROW_HEIGHT = 196;

type ExportCanvas = OffscreenCanvas | HTMLCanvasElement;
type ExportContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function chunkItems<T>(items: T[], size: number): T[][] {
  if (items.length === 0) {
    return [];
  }
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    pages.push(items.slice(index, index + size));
  }
  return pages;
}

function createCanvas(width: number, height: number): ExportCanvas {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function getContext(canvas: ExportCanvas): ExportContext {
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('无法创建画布');
  }
  return context as ExportContext;
}

async function canvasToJpeg(canvas: ExportCanvas): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('导出图片失败'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

function pageHeight(rowHeight: number, rowCount: number): number {
  return Math.min(MAX_CANVAS_HEIGHT, HEADER_HEIGHT + FOOTER_HEIGHT + rowHeight * rowCount);
}

function fittedRowHeight(preferred: number, rowCount: number): number {
  if (rowCount === 0) {
    return preferred;
  }
  const available = MAX_CANVAS_HEIGHT - HEADER_HEIGHT - FOOTER_HEIGHT;
  return Math.min(preferred, Math.floor(available / rowCount));
}

async function loadBitmap(blob: Blob | null): Promise<ImageBitmap | null> {
  if (!blob) {
    return null;
  }
  try {
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

function drawHeader(
  context: ExportContext,
  title: string,
  titleDate: string,
) {
  context.fillStyle = '#1c1917';
  context.font = 'bold 32px sans-serif';
  context.fillText(title, 32, 52);
  context.fillStyle = '#78716c';
  context.font = '20px sans-serif';
  context.fillText(titleDate, 32, 88);
}

function drawFooter(
  context: ExportContext,
  height: number,
  pageIndex: number,
  pageCount: number,
) {
  context.fillStyle = '#a8a29e';
  context.font = '18px sans-serif';
  const label = `${pageIndex}/${pageCount}`;
  context.fillText(label, CANVAS_WIDTH / 2 - 16, height - 24);
}

function drawPlaceholder(context: ExportContext, x: number, y: number, size: number) {
  context.fillStyle = '#f5f5f4';
  context.fillRect(x, y, size, size);
  context.fillStyle = '#a8a29e';
  context.font = '16px sans-serif';
  context.fillText('无图', x + 18, y + size / 2 + 6);
}

function truncate(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

function quoteText(value: string | null): string {
  return value === null || value === '' ? '未报价' : formatCny(value);
}

async function renderCustomerPage(
  items: CustomerExportItemDTO[],
  titleDate: string,
  pageIndex: number,
  pageCount: number,
): Promise<Blob> {
  const rowHeight = fittedRowHeight(CUSTOMER_ROW_HEIGHT, items.length);
  const height = pageHeight(rowHeight, items.length);
  const canvas = createCanvas(CANVAS_WIDTH, height);
  const context = getContext(canvas);

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, CANVAS_WIDTH, height);
  drawHeader(context, '客户报价单', titleDate);

  for (const [index, item] of items.entries()) {
    const top = HEADER_HEIGHT + index * rowHeight;
    const imageSize = Math.min(72, rowHeight - 24);
    const bitmap = await loadBitmap(item.imageBlob);
    if (bitmap) {
      context.drawImage(bitmap, 32, top + 16, imageSize, imageSize);
      bitmap.close();
    } else {
      drawPlaceholder(context, 32, top + 16, imageSize);
    }

    context.fillStyle = '#1c1917';
    context.font = 'bold 24px sans-serif';
    context.fillText(truncate(item.name, 16), 124, top + 40);
    context.fillStyle = '#57534e';
    context.font = '18px sans-serif';
    context.fillText(`数量 ${item.quantity}`, 124, top + 72);
    context.fillText(`单件报价 ${quoteText(item.customerUnitPrice)}`, 320, top + 40);
    context.fillText(`总报价 ${quoteText(item.totalCustomerPrice)}`, 320, top + 72);

    context.strokeStyle = '#e7e5e4';
    context.beginPath();
    context.moveTo(32, top + rowHeight - 1);
    context.lineTo(CANVAS_WIDTH - 32, top + rowHeight - 1);
    context.stroke();
  }

  drawFooter(context, height, pageIndex, pageCount);
  return canvasToJpeg(canvas);
}

async function renderCostPage(
  items: CostExportItemDTO[],
  titleDate: string,
  pageIndex: number,
  pageCount: number,
): Promise<Blob> {
  const rowHeight = fittedRowHeight(COST_ROW_HEIGHT, items.length);
  const height = pageHeight(rowHeight, items.length);
  const canvas = createCanvas(CANVAS_WIDTH, height);
  const context = getContext(canvas);

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, CANVAS_WIDTH, height);
  drawHeader(context, '成本对账单', titleDate);

  for (const [index, item] of items.entries()) {
    const top = HEADER_HEIGHT + index * rowHeight;
    const imageSize = Math.min(72, rowHeight - 24);
    const bitmap = await loadBitmap(item.imageBlob);
    if (bitmap) {
      context.drawImage(bitmap, 32, top + 16, imageSize, imageSize);
      bitmap.close();
    } else {
      drawPlaceholder(context, 32, top + 16, imageSize);
    }

    context.fillStyle = '#1c1917';
    context.font = 'bold 22px sans-serif';
    context.fillText(truncate(item.name, 18), 124, top + 36);
    context.fillStyle = '#57534e';
    context.font = '16px sans-serif';
    context.fillText(
      `${item.currency} ${item.originalPrice} · 汇率 ${item.exchangeRate} · 数量 ${item.quantity}`,
      124,
      top + 64,
    );
    context.fillText(
      `折扣 ${item.discountFactor} · 返点 ${item.rebateFactor} · 调整 ${item.adjustmentCny}`,
      124,
      top + 90,
    );
    context.fillText(
      `单件成本 ${formatCny(item.unitCost)} · 总成本 ${formatCny(item.totalCost)}`,
      124,
      top + 116,
    );
    context.fillText(
      `单件报价 ${quoteText(item.customerUnitPrice)} · 差价 ${
        item.unitDifference === null ? '--' : formatCny(item.unitDifference)
      }`,
      124,
      top + 142,
    );

    context.strokeStyle = '#e7e5e4';
    context.beginPath();
    context.moveTo(32, top + rowHeight - 1);
    context.lineTo(CANVAS_WIDTH - 32, top + rowHeight - 1);
    context.stroke();
  }

  drawFooter(context, height, pageIndex, pageCount);
  return canvasToJpeg(canvas);
}

export async function mapToCustomerDTO(
  items: CalculatedProduct[],
): Promise<CustomerExportItemDTO[]> {
  const mapped: CustomerExportItemDTO[] = [];
  for (const item of items) {
    mapped.push({
      imageBlob: item.imageId ? await getImageBlob(item.imageId) : null,
      name: item.name,
      quantity: item.quantity,
      customerUnitPrice: item.customerUnitPrice,
      totalCustomerPrice: item.totalCustomerPrice,
    });
  }
  return mapped;
}

export async function mapToCostDTO(
  items: CalculatedProduct[],
): Promise<CostExportItemDTO[]> {
  const mapped: CostExportItemDTO[] = [];
  for (const item of items) {
    mapped.push({
      ...item,
      imageBlob: item.imageId ? await getImageBlob(item.imageId) : null,
    });
  }
  return mapped;
}

export async function renderCustomerExport(
  items: CustomerExportItemDTO[],
  titleDate: string,
): Promise<Blob[]> {
  const pages = chunkItems(items, PAGE_SIZE);
  const blobs: Blob[] = [];
  for (const [index, page] of pages.entries()) {
    blobs.push(await renderCustomerPage(page, titleDate, index + 1, pages.length));
  }
  return blobs;
}

export async function renderCostExport(
  items: CostExportItemDTO[],
  titleDate: string,
): Promise<Blob[]> {
  const pages = chunkItems(items, PAGE_SIZE);
  const blobs: Blob[] = [];
  for (const [index, page] of pages.entries()) {
    blobs.push(await renderCostPage(page, titleDate, index + 1, pages.length));
  }
  return blobs;
}
