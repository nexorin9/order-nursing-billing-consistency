/**
 * 计费记录加载器
 * 继承 BaseLoader，支持 CSV、Excel、JSON 三种格式
 */
import { BaseLoader, LoaderOptions } from './BaseLoader';
import { CsvLoader } from './CsvLoader';
import { ExcelLoader } from './ExcelLoader';
import { JsonLoader } from './JsonLoader';
import type { BillingType } from '../models/types';
import type { BillingRecord } from '../models/BillingRecord';

// CSV/Excel/JSON 字段名映射
const FIELD_MAPPINGS: Record<keyof BillingRecord, string[]> = {
  billingId: ['billingId', 'billing_id', 'BILLING_ID', '计费记录ID', 'billingid', 'id'],
  patientId: ['patientId', 'patient_id', 'PATIENT_ID', '患者ID', 'patientid'],
  visitId: ['visitId', 'visit_id', 'VISIT_ID', '就诊ID', 'visitid'],
  orderId: ['orderId', 'order_id', 'ORDER_ID', '对应医嘱ID', 'orderid'],
  itemName: ['itemName', 'item_name', 'ITEM_NAME', '计费项目名称', 'serviceName'],
  quantity: ['quantity', 'QUANTITY', '数量', 'qty', 'amount'],
  unit: ['unit', 'UNIT', '单位'],
  price: ['price', 'PRICE', '单价', 'unitPrice'],
  billingTime: ['billingTime', 'billing_time', 'BILLING_TIME', '计费时间', 'chargeTime'],
  billingType: ['billingType', 'billing_type', 'BILLING_TYPE', '计费类型', 'chargeType'],
  deptName: ['deptName', 'dept_name', 'DEPT_NAME', '执行科室', 'department'],
  billingUserId: ['billingUserId', 'billing_user_id', 'BILLING_USER_ID', '计费人员ID', 'operator'],
  remark: ['remark', 'REMARK', '备注', 'note'],
};

// 计费类型映射表
const BILLING_TYPE_MAP: Record<string, BillingType> = {
  '药品': '药品', 'drug': '药品', 'medication': '药品', 'medicine': '药品',
  '检查': '检查', 'examination': '检查', 'exam': '检查', '检查费': '检查',
  '检验': '检验', 'lab': '检验', 'laboratory': '检验', 'test': '检验', '检验费': '检验',
  '治疗': '治疗', 'treatment': '治疗', 'therapy': '治疗', '治疗费': '治疗',
  '手术': '手术', 'surgery': '手术', 'operation': '手术', '手术费': '手术',
  '床位': '床位', 'bed': '床位', 'room': '床位', '床位费': '床位',
  '护理': '护理', 'nursing': '护理', '护理费': '护理',
  '其他': '其他', 'other': '其他', 'misc': '其他',
};

export class BillingLoader extends BaseLoader<BillingRecord> {
  private csvLoader: CsvLoader<Record<string, string>>;
  private excelLoader: ExcelLoader<Record<string, unknown>>;
  private jsonLoader: JsonLoader<Record<string, unknown>>;

  constructor(options: LoaderOptions = {}) {
    super(options);
    this.csvLoader = new CsvLoader(options);
    this.excelLoader = new ExcelLoader(options);
    this.jsonLoader = new JsonLoader(options);
  }

  /**
   * 解析 CSV 文件
   */
  protected async parseCsv(filePath: string): Promise<BillingRecord[]> {
    const rawData = await this.csvLoader.load(filePath);
    return this.mapToBillingRecords(rawData);
  }

  /**
   * 解析 Excel 文件
   */
  protected async parseExcel(filePath: string): Promise<BillingRecord[]> {
    const rawData = await this.excelLoader.load(filePath);
    return this.mapToBillingRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 解析 JSON 文件
   */
  protected async parseJson(filePath: string): Promise<BillingRecord[]> {
    const rawData = await this.jsonLoader.load(filePath);
    return this.mapToBillingRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 将原始数据映射为 BillingRecord
   */
  private mapToBillingRecords(rawData: Record<string, string | unknown>[]): BillingRecord[] {
    return rawData
      .map(row => this.mapRow(row))
      .filter((record): record is BillingRecord => record !== null);
  }

  /**
   * 映射单行数据
   */
  private mapRow(row: Record<string, string | unknown>): BillingRecord | null {
    try {
      const getValue = (field: keyof BillingRecord): string => {
        const possibleKeys = FIELD_MAPPINGS[field] || [field];
        for (const key of possibleKeys) {
          const value = row[key];
          if (value !== undefined && value !== null && value !== '') {
            return String(value).trim();
          }
        }
        return '';
      };

      const quantityStr = getValue('quantity');
      const quantity = parseFloat(quantityStr);
      if (isNaN(quantity)) {
        return null;
      }

      const priceStr = getValue('price');
      const price = parseFloat(priceStr);
      if (isNaN(price)) {
        return null;
      }

      const billingTypeStr = getValue('billingType');
      const billingType = BILLING_TYPE_MAP[billingTypeStr] || '其他';

      return {
        billingId: getValue('billingId'),
        patientId: getValue('patientId'),
        visitId: getValue('visitId'),
        orderId: getValue('orderId') || undefined,
        itemName: getValue('itemName'),
        quantity,
        unit: getValue('unit') || '次',
        price,
        billingTime: this.normalizeTime(getValue('billingTime')),
        billingType,
        deptName: getValue('deptName') || undefined,
        billingUserId: getValue('billingUserId') || undefined,
        remark: getValue('remark') || undefined,
      };
    } catch (error) {
      console.warn(`映射计费记录失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return null;
    }
  }

  /**
   * 标准化时间格式为 ISO 8601
   */
  private normalizeTime(timeStr: string): string {
    if (!timeStr) {
      return new Date().toISOString();
    }

    try {
      const date = new Date(timeStr);
      if (isNaN(date.getTime())) {
        return new Date().toISOString();
      }
      return date.toISOString();
    } catch {
      return new Date().toISOString();
    }
  }

  /**
   * 批量加载多个文件
   */
  async loadMultiple(filePaths: string[]): Promise<BillingRecord[]> {
    const results: BillingRecord[] = [];
    for (const filePath of filePaths) {
      try {
        const records = await this.load(filePath);
        results.push(...records);
      } catch (error) {
        console.warn(`加载文件失败 ${filePath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
    return results;
  }
}

/**
 * 创建计费记录加载器实例
 */
export function createBillingLoader(options?: LoaderOptions): BillingLoader {
  return new BillingLoader(options);
}
