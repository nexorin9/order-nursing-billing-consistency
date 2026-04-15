/**
 * CSV 导出器基类
 * 将一致性检测结果转换为 CSV 格式
 */
import type { ConsistencyResult } from '../models/ConsistencyResult';

export interface CsvExporterOptions {
  /** CSV 列分隔符 */
  delimiter?: string;
  /** 是否包含表头 */
  includeHeader?: boolean;
  /** 编码格式 */
  encoding?: string;
}

/**
 * CSV 导出器基类
 */
export abstract class CsvExporter {
  protected options: Required<CsvExporterOptions>;

  constructor(options: CsvExporterOptions = {}) {
    this.options = {
      delimiter: options.delimiter ?? ',',
      includeHeader: options.includeHeader ?? true,
      encoding: options.encoding ?? 'utf-8',
    };
  }

  /**
   * 将一致性结果数组转换为 CSV 字符串
   */
  abstract export(results: ConsistencyResult[]): string;

  /**
   * 将 CSV 字符串写入文件
   */
  async writeToFile(results: ConsistencyResult[], filePath: string): Promise<void> {
    const fs = await import('fs');
    const csv = this.export(results);
    fs.writeFileSync(filePath, '\ufeff' + csv, { encoding: 'utf-8' } as { encoding: BufferEncoding }); // \ufeff 为 BOM，用于 Excel 正确识别 UTF-8
  }

  /**
   * 获取 CSV 列名
   */
  protected abstract getHeaders(): string[];

  /**
   * 将单条记录转换为 CSV 行
   */
  protected abstract resultToRow(result: ConsistencyResult): string[];

  /**
   * 转义 CSV 单元格值
   */
  protected escapeCell(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    const str = String(value);
    // 如果包含分隔符、引号或换行符，需要用引号包裹
    if (str.includes(this.options.delimiter) || str.includes('"') || str.includes('\n')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * 将记录数组转换为 CSV 字符串
   */
  protected buildCsv(results: ConsistencyResult[]): string {
    const headers = this.getHeaders();
    const rows: string[] = [];

    if (this.options.includeHeader) {
      rows.push(headers.map(h => this.escapeCell(h)).join(this.options.delimiter));
    }

    for (const result of results) {
      const row = this.resultToRow(result);
      rows.push(row.map(cell => this.escapeCell(cell)).join(this.options.delimiter));
    }

    return rows.join('\n');
  }
}
