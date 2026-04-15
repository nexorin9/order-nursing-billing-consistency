/**
 * CSV 格式加载器
 * 使用内置 fs 模块进行解析
 */
import * as fs from 'fs';
import * as path from 'path';
import { BaseLoader } from './BaseLoader';

export class CsvLoader<T> extends BaseLoader<T> {
  /**
   * 解析 CSV 文件
   */
  protected async parseCsv(filePath: string): Promise<T[]> {
    const content = this.readFile(filePath);
    const cleanContent = this.removeBom(content);
    const lines = cleanContent.split(/\r?\n/);

    if (lines.length < 2) {
      return [];
    }

    // 解析表头
    const headers = this.parseHeader(lines[0]);

    // 解析数据行
    const results: T[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();

      // 跳过空行
      if (!line && this.options.skipEmptyRows) {
        continue;
      }

      // 跳过注释行
      if (line.startsWith('#')) {
        continue;
      }

      const values = this.parseCSVLine(line);

      // 构建对象
      const obj: Record<string, string> = {};
      headers.forEach((header, index) => {
        if (header) {
          obj[header] = values[index] || '';
        }
      });

      results.push(obj as unknown as T);
    }

    return results;
  }

  /**
   * 从 CSV 文本内容解析
   */
  parseFromContent(content: string): T[] {
    const cleanContent = this.removeBom(content);
    const lines = cleanContent.split(/\r?\n/);

    if (lines.length < 2) {
      return [];
    }

    const headers = this.parseHeader(lines[0]);
    const results: T[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();

      if (!line && this.options.skipEmptyRows) {
        continue;
      }

      if (line.startsWith('#')) {
        continue;
      }

      const values = this.parseCSVLine(line);
      const obj: Record<string, string> = {};

      headers.forEach((header, index) => {
        if (header) {
          obj[header] = values[index] || '';
        }
      });

      results.push(obj as unknown as T);
    }

    return results;
  }
}

/**
 * 创建 CSV 加载器实例的工厂函数
 */
export function createCsvLoader<T>(): CsvLoader<T> {
  return new CsvLoader<T>();
}
