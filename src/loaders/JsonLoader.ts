/**
 * JSON 格式加载器
 */
import * as fs from 'fs';
import { BaseLoader } from './BaseLoader';

export class JsonLoader<T> extends BaseLoader<T> {
  /**
   * 解析 JSON 文件
   */
  protected async parseJson(filePath: string): Promise<T[]> {
    try {
      const content = this.readFile(filePath);
      const cleanContent = this.removeBom(content);
      const data = JSON.parse(cleanContent);

      // 支持数组或对象（如果是对象，尝试获取其中的数组字段）
      if (Array.isArray(data)) {
        return data;
      }

      // 尝试查找常见的数组字段名
      const arrayFields = ['data', 'records', 'items', 'result', 'rows', 'list', 'array'];
      for (const field of arrayFields) {
        if (data[field] && Array.isArray(data[field])) {
          return data[field] as T[];
        }
      }

      // 如果是单个对象，包装成数组
      return [data as T];
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`JSON 解析失败，请检查文件格式: ${filePath}`);
      }
      throw new Error(`解析 JSON 文件失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * 从 JSON 字符串解析
   */
  parseFromString(jsonString: string): T[] {
    try {
      const cleanContent = this.removeBom(jsonString);
      const data = JSON.parse(cleanContent);

      if (Array.isArray(data)) {
        return data;
      }

      const arrayFields = ['data', 'records', 'items', 'result', 'rows', 'list', 'array'];
      for (const field of arrayFields) {
        if (data[field] && Array.isArray(data[field])) {
          return data[field] as T[];
        }
      }

      return [data as T];
    } catch (error) {
      throw new Error(`JSON 解析失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

/**
 * 创建 JSON 加载器实例的工厂函数
 */
export function createJsonLoader<T>(): JsonLoader<T> {
  return new JsonLoader<T>();
}
