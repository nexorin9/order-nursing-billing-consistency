/**
 * 药品剂量换算规则库
 * 支持单位换算、频次归一化、输液速度换算
 */
import type { MedicationUnit, Frequency } from '../models/types';
import type { OrderRecord } from '../models/OrderRecord';
import type { NursingRecord } from '../models/NursingRecord';

/**
 * 单位换算表（基准单位：mg, ml, g, L）
 */
const UNIT_CONVERSION_MAP: Record<string, Record<string, number>> = {
  // 质量单位（基准：g）
  mg: { g: 0.001, mg: 1, μg: 1000, IU: 0.001, U: 0.001 },
  g: { g: 1, mg: 1000, μg: 1000000, IU: 1, U: 1 },
  μg: { g: 0.000001, mg: 0.001, μg: 1, IU: 0.001, U: 0.001 },
  IU: { g: 1, mg: 1000, μg: 1000000, IU: 1, U: 1 },
  U: { g: 1, mg: 1000, μg: 1000000, IU: 1, U: 1 },
  // 体积单位（基准：L）
  ml: { L: 0.001, ml: 1 },
  L: { L: 1, ml: 1000 },
  // 固体制剂单位（无标准换算，保留原值）
  tablet: { tablet: 1, capsule: 1, drop: 1 },
  capsule: { tablet: 1, capsule: 1, drop: 1 },
  drop: { tablet: 1, capsule: 1, drop: 1 },
};

/**
 * 频次归一化表（转换为每日次数）
 */
const FREQUENCY_CONVERSION_MAP: Record<Frequency, number> = {
  'qd': 1,      // 每日1次
  'bid': 2,     // 每日2次
  'tid': 3,     // 每日3次
  'qid': 4,     // 每日4次
  'q2h': 12,    // 每2小时1次
  'q4h': 6,     // 每4小时1次
  'q6h': 4,     // 每6小时1次
  'q8h': 3,     // 每8小时1次
  'q12h': 2,    // 每12小时1次
  'prn': 0,     // 按需（不固定）
  'stat': 1,    // 立即（单次）
  'once': 1,    // 单次
};

/**
 * 输液速度换算表
 */
const INFUSION_RATE_CONVERSION = {
  // ml/h 转 滴/min（按输液器滴系数20滴/ml计算）
  mlhToDropPerMin: (mlh: number): number => {
    return Math.round((mlh * 20) / 60);
  },
  // 滴/min 转 ml/h
  dropPerMinToMlh: (dropPerMin: number): number => {
    return (dropPerMin * 60) / 20;
  },
};

/**
 * MedicationConverter 类
 * 提供药品剂量相关的换算功能
 */
export class MedicationConverter {
  /**
   * 单位换算
   * @param amount 数值
   * @param fromUnit 原单位
   * @param toUnit 目标单位
   * @returns 换算后的数值，如果无法换算则返回原值
   */
  static unitConversion(amount: number, fromUnit: string, toUnit: string): number {
    if (fromUnit === toUnit) {
      return amount;
    }

    const conversionMap = UNIT_CONVERSION_MAP[fromUnit];
    if (!conversionMap) {
      return amount;
    }

    const factor = conversionMap[toUnit];
    if (factor === undefined) {
      return amount;
    }

    return amount * factor;
  }

  /**
   * 频次归一化
   * @param frequency 频次代码
   * @returns 每日次数（如果是prn则返回0）
   */
  static frequencyConversion(frequency: Frequency): number {
    return FREQUENCY_CONVERSION_MAP[frequency] ?? 0;
  }

  /**
   * 输液速度换算（ml/h -> 滴/min）
   * @param mlh 毫升/小时
   * @returns 滴/分钟
   */
  static infusionRateConversion(mlh: number): number {
    return INFUSION_RATE_CONVERSION.mlhToDropPerMin(mlh);
  }

  /**
   * 输液速度换算（滴/min -> ml/h）
   * @param dropPerMin 滴/分钟
   * @returns 毫升/小时
   */
  static infusionRateReverseConversion(dropPerMin: number): number {
    return INFUSION_RATE_CONVERSION.dropPerMinToMlh(dropPerMin);
  }

  /**
   * 将医嘱或护理记录的剂量归一化为标准单位
   * 质量单位 -> mg，体积单位 -> ml
   * @param dosage 剂量数值
   * @param unit 剂量单位
   * @returns 归一化后的数值和单位
   */
  static normalize(dosage: number, unit: MedicationUnit): { value: number; unit: string } {
    // 质量单位归一化为 mg
    if (['mg', 'g', 'μg', 'IU', 'U'].includes(unit)) {
      const normalized = this.unitConversion(dosage, unit, 'mg');
      return { value: normalized, unit: 'mg' };
    }
    // 体积单位归一化为 ml
    if (['ml', 'L'].includes(unit)) {
      const normalized = this.unitConversion(dosage, unit, 'ml');
      return { value: normalized, unit: 'ml' };
    }
    // 固体制剂单位保持原样
    return { value: dosage, unit };
  }

  /**
   * 归一化医嘱记录中的剂量
   */
  static normalizeOrder(order: OrderRecord): { value: number; unit: string } {
    return this.normalize(order.dosage, order.unit);
  }

  /**
   * 归一化护理记录中的实际剂量
   */
  static normalizeNursing(nursing: NursingRecord): { value: number; unit: string } {
    return this.normalize(nursing.actualDosage, nursing.actualUnit);
  }

  /**
   * 计算两个剂量的差异百分比
   * @param base 基准剂量
   * @param compare 比较剂量
   * @returns 差异百分比（正数表示超过基准，负数表示低于基准）
   */
  static calculateDosageDiffPercent(base: number, compare: number): number {
    if (base === 0) {
      return compare === 0 ? 0 : 100;
    }
    return ((compare - base) / base) * 100;
  }

  /**
   * 判断两个剂量单位是否可比较
   */
  static areUnitsComparable(unit1: MedicationUnit, unit2: MedicationUnit): boolean {
    // 质量单位之间可比较
    const massUnits: MedicationUnit[] = ['mg', 'g', 'μg', 'IU', 'U'];
    if (massUnits.includes(unit1) && massUnits.includes(unit2)) {
      return true;
    }
    // 体积单位之间可比较
    const volumeUnits: MedicationUnit[] = ['ml', 'L'];
    if (volumeUnits.includes(unit1) && volumeUnits.includes(unit2)) {
      return true;
    }
    // 同一种单位
    if (unit1 === unit2) {
      return true;
    }
    return false;
  }
}