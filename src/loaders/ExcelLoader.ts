/**
 * Excel 格式加载器
 * 使用 xlsx 库进行解析
 */
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import { BaseLoader } from './BaseLoader';

export class ExcelLoader<T> extends BaseLoader<T> {
  /**
   * 解析 Excel 文件
   */
  protected async parseExcel(filePath: string): Promise<T[]> {
    try {
      // 读取 Excel 文件
      const workbook = XLSX.readFile(filePath, { cellDates: true });

      // 获取第一个工作表
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new Error(`Excel 文件中没有找到工作表: ${filePath}`);
      }

      const worksheet = workbook.Sheets[sheetName];

      // 转换为 JSON
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: '',  // 默认值为空字符串
        raw: false,  // 转换日期等类型
      });

      // 处理字段名称（将下划线转为驼峰，或保持原样）
      const results: T[] = jsonData.map(row => {
        const processedRow: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          // 保持原始键名
          processedRow[key] = value;
        }
        return processedRow as unknown as T;
      });

      return results;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`解析 Excel 文件失败: ${error.message}`);
      }
      throw new Error(`解析 Excel 文件失败: ${filePath}`);
    }
  }

  /**
   * 从 Excel Buffer 解析
   */
  parseFromBuffer(buffer: Buffer): T[] {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        return [];
      }

      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: '',
        raw: false,
      });

      return jsonData.map(row => {
        const processedRow: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          processedRow[key] = value;
        }
        return processedRow as unknown as T;
      });
    } catch (error) {
      throw new Error(`解析 Excel Buffer 失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * 获取 Excel 文件的所有工作表名称
   */
  getSheetNames(filePath: string): string[] {
    const workbook = XLSX.readFile(filePath, { cellDates: true });
    return workbook.SheetNames;
  }

  /**
   * 从指定工作表解析数据
   */
  parseFromSheet(filePath: string, sheetName: string): T[] {
    try {
      const workbook = XLSX.readFile(filePath, { cellDates: true });

      if (!workbook.Sheets[sheetName]) {
        throw new Error(`未找到工作表: ${sheetName}`);
      }

      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: '',
        raw: false,
      });

      return jsonData.map(row => {
        const processedRow: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          processedRow[key] = value;
        }
        return processedRow as unknown as T;
      });
    } catch (error) {
      throw new Error(`从工作表解析失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

/**
 * 创建 Excel 加载器实例的工厂函数
 */
export function createExcelLoader<T>(): ExcelLoader<T> {
  return new ExcelLoader<T>();
}
