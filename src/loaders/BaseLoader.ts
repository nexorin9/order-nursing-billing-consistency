/**
 * 数据加载器基类
 * 定义统一的加载接口
 */
import * as fs from 'fs';
import * as path from 'path';

export interface LoaderOptions {
  encoding?: BufferEncoding;
  skipEmptyRows?: boolean;
}

export class BaseLoader<T> {
  protected options: LoaderOptions;

  constructor(options: LoaderOptions = {}) {
    this.options = {
      encoding: 'utf-8',
      skipEmptyRows: true,
      ...options,
    };
  }

  /**
   * 加载数据文件
   * @param filePath 文件路径
   * @returns 解析后的数据数组
   */
  async load(filePath: string): Promise<T[]> {
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    // 获取文件扩展名
    const ext = path.extname(filePath).toLowerCase();

    // 根据扩展名选择解析方法
    switch (ext) {
      case '.csv':
        return this.parseCsv(filePath);
      case '.xlsx':
      case '.xls':
        return this.parseExcel(filePath);
      case '.json':
        return this.parseJson(filePath);
      default:
        throw new Error(`不支持的文件格式: ${ext}，支持的格式：.csv, .xlsx, .xls, .json`);
    }
  }

  /**
   * 解析 CSV 文件（子类应覆盖此方法）
   */
  protected async parseCsv(_filePath: string): Promise<T[]> {
    throw new Error('CSV 解析不支持，请使用专门的 CsvLoader');
  }

  /**
   * 解析 Excel 文件（子类应覆盖此方法）
   */
  protected async parseExcel(_filePath: string): Promise<T[]> {
    throw new Error('Excel 解析不支持，请使用专门的 ExcelLoader');
  }

  /**
   * 解析 JSON 文件（子类应覆盖此方法）
   */
  protected async parseJson(_filePath: string): Promise<T[]> {
    throw new Error('JSON 解析不支持，请使用专门的 JsonLoader');
  }

  /**
   * 读取文件内容
   */
  protected readFile(filePath: string): string {
    return fs.readFileSync(filePath, this.options.encoding || 'utf-8');
  }

  /**
   * 解析 CSV 行
   */
  protected parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          // 转义的引号
          current += '"';
          i++;
        } else {
          // 开始或结束引号
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current.trim());
    return result;
  }

  /**
   * 解析表头行
   */
  protected parseHeader(headerLine: string): string[] {
    return this.parseCSVLine(headerLine);
  }

  /**
   * 跳过Bom头
   */
  protected removeBom(content: string): string {
    if (content.charCodeAt(0) === 0xFEFF) {
      return content.substring(1);
    }
    return content;
  }
}
