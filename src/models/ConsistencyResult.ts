/**
 * 一致性检测结果模型
 */
import type { ConsistencyType, Severity, InvolvedSystem, TimePoint } from './types';

export interface ConsistencyResult {
  /** 矛盾唯一标识 */
  id: string;
  /** 矛盾类型 */
  type: ConsistencyType;
  /** 严重程度：高危/中危/低危 */
  severity: Severity;
  /** 患者ID */
  patientId: string;
  /** 就诊ID */
  visitId: string;
  /** 涉及医嘱ID */
  orderId?: string;
  /** 矛盾描述 */
  description: string;
  /** 涉及系统 */
  involvedSystems: InvolvedSystem[];
  /** 建议处理方式 */
  suggestedAction: string;
  /** 发现时间 */
  timestamp: TimePoint;
  /** 原始数据（用于详情页展示） */
  rawData?: {
    order?: Record<string, unknown>;
    nursing?: Record<string, unknown>;
    billing?: Record<string, unknown>;
  };
  /** 额外信息（如剂量差异百分比、涉及金额等） */
  extra?: {
    dosageDiffPercent?: number;
    moneyDiff?: number;
    timeDiffMinutes?: number;
    [key: string]: unknown;
  };
}

/**
 * 检测统计摘要
 */
export interface ConsistencySummary {
  /** 总矛盾数 */
  total: number;
  /** 高危矛盾数 */
  high: number;
  /** 中危矛盾数 */
  medium: number;
  /** 低危矛盾数 */
  low: number;
  /** 各类型矛盾统计 */
  byType: Record<ConsistencyType, number>;
  /** 各系统矛盾统计 */
  bySystem: Record<InvolvedSystem, number>;
  /** 涉及总金额（计费差异相关） */
  totalMoneyDiff?: number;
}
