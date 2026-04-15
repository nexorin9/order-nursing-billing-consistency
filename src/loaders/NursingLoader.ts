/**
 * 护理记录加载器
 * 继承 BaseLoader，支持 CSV、Excel、JSON 三种格式
 */
import { BaseLoader, LoaderOptions } from './BaseLoader';
import { CsvLoader } from './CsvLoader';
import { ExcelLoader } from './ExcelLoader';
import { JsonLoader } from './JsonLoader';
import type { MedicationUnit, Route, NursingStatus } from '../models/types';
import type { NursingRecord } from '../models/NursingRecord';

// CSV/Excel/JSON 字段名映射
const FIELD_MAPPINGS: Record<keyof NursingRecord, string[]> = {
  recordId: ['recordId', 'record_id', 'RECORD_ID', '护理记录ID', 'nursingrecordid'],
  patientId: ['patientId', 'patient_id', 'PATIENT_ID', '患者ID', 'patientid'],
  visitId: ['visitId', 'visit_id', 'VISIT_ID', '就诊ID', 'visitid'],
  orderId: ['orderId', 'order_id', 'ORDER_ID', '对应医嘱ID', 'orderid'],
  medicationName: ['medicationName', 'medication_name', 'MEDICATION_NAME', '药品名称', 'itemName', 'item_name'],
  actualDosage: ['actualDosage', 'actual_dosage', 'ACTUAL_DOSAGE', '实际执行剂量', 'actualDose'],
  actualUnit: ['actualUnit', 'actual_unit', 'ACTUAL_UNIT', '实际剂量单位', 'doseUnit'],
  administrationTime: ['administrationTime', 'administration_time', 'ADMINISTRATION_TIME', '计划执行时间'],
  actualAdministrationTime: ['actualAdministrationTime', 'actual_administration_time', 'ACTUAL_ADMINISTRATION_TIME', '实际执行时间', 'execTime', 'executionTime'],
  nurseId: ['nurseId', 'nurse_id', 'NURSE_ID', '执行护士ID', 'nurseid'],
  route: ['route', 'ROUTE', '给药途径', 'administrationRoute'],
  status: ['status', 'STATUS', '执行状态', 'nursingStatus', 'execStatus'],
  remark: ['remark', 'REMARK', '备注', 'note'],
};

// 护理状态映射表
const STATUS_MAP: Record<string, NursingStatus> = {
  '已执行': '已执行', 'executed': '已执行', 'completed': '已执行', 'done': '已执行',
  '未执行': '未执行', 'not executed': '未执行', 'pending': '未执行', 'notdone': '未执行',
  '取消': '取消', 'cancelled': '取消', 'canceled': '取消',
  '拒绝': '拒绝', 'refused': '拒绝', 'rejected': '拒绝',
  '补执行': '补执行', '补录': '补执行', 'late': '补执行', 'completed late': '补执行',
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

export class NursingLoader extends BaseLoader<NursingRecord> {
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
  protected async parseCsv(filePath: string): Promise<NursingRecord[]> {
    const rawData = await this.csvLoader.load(filePath);
    return this.mapToNursingRecords(rawData);
  }

  /**
   * 解析 Excel 文件
   */
  protected async parseExcel(filePath: string): Promise<NursingRecord[]> {
    const rawData = await this.excelLoader.load(filePath);
    return this.mapToNursingRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 解析 JSON 文件
   */
  protected async parseJson(filePath: string): Promise<NursingRecord[]> {
    const rawData = await this.jsonLoader.load(filePath);
    return this.mapToNursingRecords(rawData as Record<string, unknown>[]);
  }

  /**
   * 将原始数据映射为 NursingRecord
   */
  private mapToNursingRecords(rawData: Record<string, string | unknown>[]): NursingRecord[] {
    return rawData
      .map(row => this.mapRow(row))
      .filter((record): record is NursingRecord => record !== null);
  }

  /**
   * 映射单行数据
   */
  private mapRow(row: Record<string, string | unknown>): NursingRecord | null {
    try {
      const getValue = (field: keyof NursingRecord): string => {
        const possibleKeys = FIELD_MAPPINGS[field] || [field];
        for (const key of possibleKeys) {
          const value = row[key];
          if (value !== undefined && value !== null && value !== '') {
            return String(value).trim();
          }
        }
        return '';
      };

      const actualDosageStr = getValue('actualDosage');
      const actualDosage = parseFloat(actualDosageStr);
      if (isNaN(actualDosage)) {
        return null;
      }

      const actualUnitStr = getValue('actualUnit').toLowerCase();
      const actualUnit = UNIT_MAP[actualUnitStr] || 'mg';

      const statusStr = getValue('status');
      const status = STATUS_MAP[statusStr] || '已执行';

      return {
        recordId: getValue('recordId'),
        patientId: getValue('patientId'),
        visitId: getValue('visitId'),
        orderId: getValue('orderId'),
        medicationName: getValue('medicationName'),
        actualDosage,
        actualUnit,
        administrationTime: this.normalizeTime(getValue('administrationTime')),
        actualAdministrationTime: this.normalizeTime(getValue('actualAdministrationTime')),
        nurseId: getValue('nurseId'),
        route: (getValue('route') as Route) || '其他',
        status,
        remark: getValue('remark') || undefined,
      };
    } catch (error) {
      console.warn(`映射护理记录失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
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
  async loadMultiple(filePaths: string[]): Promise<NursingRecord[]> {
    const results: NursingRecord[] = [];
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
 * 创建护理记录加载器实例
 */
export function createNursingLoader(options?: LoaderOptions): NursingLoader {
  return new NursingLoader(options);
}
