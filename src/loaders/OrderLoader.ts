/**
 * 医嘱数据加载器
 * 继承 BaseLoader，支持 CSV、Excel、JSON 三种格式
 */
import { BaseLoader, LoaderOptions } from './BaseLoader';
import { CsvLoader } from './CsvLoader';
import { ExcelLoader } from './ExcelLoader';
import { JsonLoader } from './JsonLoader';
import type { MedicationUnit, Frequency, Route } from '../models/types';
import type { OrderRecord } from '../models/OrderRecord';

// CSV/Excel/JSON 字段名映射（支持多种常见命名）
const FIELD_MAPPINGS: Record<keyof OrderRecord, string[]> = {
  orderId: ['orderId', 'order_id', 'ORDER_ID', '医嘱ID', 'orderid'],
  patientId: ['patientId', 'patient_id', 'PATIENT_ID', '患者ID', 'patientid'],
  visitId: ['visitId', 'visit_id', 'VISIT_ID', '就诊ID', 'visitid'],
  medicationName: ['medicationName', 'medication_name', 'MEDICATION_NAME', '药品名称', 'itemName', 'item_name'],
  dosage: ['dosage', 'DOSAGE', '剂量', 'amount'],
  unit: ['unit', 'UNIT', '单位', 'doseUnit'],
  administrationTime: ['administrationTime', 'administration_time', 'ADMINISTRATION_TIME', '计划执行时间', 'execTime'],
  frequency: ['frequency', 'FREQUENCY', '频次', 'freq'],
  route: ['route', 'ROUTE', '给药途径', 'administrationRoute'],
  doctorId: ['doctorId', 'doctor_id', 'DOCTOR_ID', '医生ID', 'doctorid'],
  orderTime: ['orderTime', 'order_time', 'ORDER_TIME', '医嘱开具时间', 'orderDt'],
  status: ['status', 'STATUS', '医嘱状态', 'orderStatus'],
  remark: ['remark', 'REMARK', '备注', 'note'],
};

// 频次映射表
const FREQUENCY_MAP: Record<string, Frequency> = {
  'qd': 'qd', 'q.d': 'qd', 'once daily': 'qd', '每日一次': 'qd',
  'bid': 'bid', 'b.i.d': 'bid', 'twice daily': 'bid', '每日两次': 'bid',
  'tid': 'tid', 't.i.d': 'tid', 'three times daily': 'tid', '每日三次': 'tid',
  'qid': 'qid', 'q.i.d': 'qid', 'four times daily': 'qid', '每日四次': 'qid',
  'q2h': 'q2h', 'every 2 hours': 'q2h', '每2小时': 'q2h',
  'q4h': 'q4h', 'every 4 hours': 'q4h', '每4小时': 'q4h',
  'q6h': 'q6h', 'every 6 hours': 'q6h', '每6小时': 'q6h',
  'q8h': 'q8h', 'every 8 hours': 'q8h', '每8小时': 'q8h',
  'q12h': 'q12h', 'every 12 hours': 'q12h', '每12小时': 'q12h',
  'prn': 'prn', 'p.r.n': 'prn', 'as needed': 'prn', '必要时': 'prn',
  'stat': 'stat', 's.o.s': 'stat', 'immediately': 'stat', '立即': 'stat',
  'once': 'once', '单次': 'once',
};

// 单位映射表
const UNIT_MAP: Record<string, MedicationUnit> = {
  'mg': 'mg', 'MG': 'mg', '毫克': 'mg',
  'g': 'g', 'G': 'g', '克': 'g',
  'ml': 'ml', 'ML': 'ml', '毫升': 'ml',
  'l': 'L', 'L': 'L', '升': 'L',
  'μg': 'μg', 'mcg': 'μg', '微克': 'μg',
  'iu': 'IU', 'IU': 'IU', 'i.u.': 'IU',
  'u': 'U', 'U': 'U', '单位': 'U',
  'drop': 'drop', 'drops': 'drop', '滴': 'drop',
  'tablet': 'tablet', 'tablets': 'tablet', '片': 'tablet',
  'capsule': 'capsule', 'capsules': 'capsule', '胶囊': 'capsule',
};

export class OrderLoader extends BaseLoader<OrderRecord> {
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
  protected async parseCsv(filePath: string): Promise<OrderRecord[]> {
    const rawData = await this.csvLoader.load(filePath);
    return this.mapToOrderRecords(rawData);
  }

  /**
   * 解析 Excel 文件
   */
  protected async parseExcel(filePath: string): Promise<OrderRecord[]> {
    const rawData = await this.excelLoader.load(filePath);
    return this.mapToOrderRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 解析 JSON 文件
   */
  protected async parseJson(filePath: string): Promise<OrderRecord[]> {
    const rawData = await this.jsonLoader.load(filePath);
    return this.mapToOrderRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 将原始数据映射为 OrderRecord
   */
  private mapToOrderRecords(rawData: Record<string, string | unknown>[]): OrderRecord[] {
    return rawData
      .map(row => this.mapRow(row))
      .filter((record): record is OrderRecord => record !== null);
  }

  /**
   * 映射单行数据
   */
  private mapRow(row: Record<string, string | unknown>): OrderRecord | null {
    try {
      const getValue = (field: keyof OrderRecord): string => {
        const possibleKeys = FIELD_MAPPINGS[field] || [field];
        for (const key of possibleKeys) {
          const value = row[key];
          if (value !== undefined && value !== null && value !== '') {
            return String(value).trim();
          }
        }
        return '';
      };

      const dosageStr = getValue('dosage');
      const dosage = parseFloat(dosageStr);
      if (isNaN(dosage)) {
        return null;
      }

      const unitStr = getValue('unit').toLowerCase();
      const unit = UNIT_MAP[unitStr] || 'mg';

      const frequencyStr = getValue('frequency').toLowerCase();
      const frequency = FREQUENCY_MAP[frequencyStr] || 'qd';

      return {
        orderId: getValue('orderId'),
        patientId: getValue('patientId'),
        visitId: getValue('visitId'),
        medicationName: getValue('medicationName'),
        dosage,
        unit,
        administrationTime: this.normalizeTime(getValue('administrationTime')),
        frequency,
        route: (getValue('route') as Route) || '其他',
        doctorId: getValue('doctorId'),
        orderTime: this.normalizeTime(getValue('orderTime')),
        status: (getValue('status') as OrderRecord['status']) || 'active',
        remark: getValue('remark') || undefined,
      };
    } catch (error) {
      console.warn(`映射医嘱记录失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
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
  async loadMultiple(filePaths: string[]): Promise<OrderRecord[]> {
    const results: OrderRecord[] = [];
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
 * 创建医嘱加载器实例
 */
export function createOrderLoader(options?: LoaderOptions): OrderLoader {
  return new OrderLoader(options);
}
