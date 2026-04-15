/**
 * 时间轴数据结构和类型定义
 * 医嘱-护理-计费多版本一致性验证引擎
 */
import type { TimePoint } from '../models/types';

/**
 * 统一时间点接口
 */
export interface UnifiedTimePoint {
  /** 时间点 */
  time: TimePoint;
  /** 时间戳（毫秒，用于计算） */
  timestamp: number;
  /** 关联类型 */
  type: 'order' | 'nursing' | 'billing';
  /** 关联ID */
  recordId: string;
  /** 关联的就诊ID */
  visitId: string;
  /** 关联的患者ID */
  patientId: string;
  /** 原始记录数据 */
  rawRecord: Record<string, unknown>;
}

/**
 * 时间轴数据结构
 * 包含某一就诊的所有时间点事件
 */
export interface TimeAxis {
  /** 患者ID */
  patientId: string;
  /** 就诊ID */
  visitId: string;
  /** 所有时间点事件（按时间排序） */
  events: UnifiedTimePoint[];
  /** 医嘱记录映射（orderId -> OrderRecord） */
  ordersMap: Map<string, UnifiedTimePoint[]>;
  /** 护理记录映射（orderId -> NursingRecord[]） */
  nursingMap: Map<string, UnifiedTimePoint[]>;
  /** 计费记录映射（orderId -> BillingRecord[]） */
  billingMap: Map<string, UnifiedTimePoint[]>;
}

/**
 * 患者时间线（包含多次就诊）
 */
export interface PatientTimeline {
  /** 患者ID */
  patientId: string;
  /** 所有就诊时间轴 */
  visits: TimeAxis[];
}

/**
 * 时间解析工具函数
 */
export function parseTime(time: TimePoint): number {
  return new Date(time).getTime();
}

/**
 * 判断时间点是否在指定范围内
 */
export function isWithinTimeRange(
  time: TimePoint,
  start: TimePoint,
  end: TimePoint
): boolean {
  const t = parseTime(time);
  return t >= parseTime(start) && t <= parseTime(end);
}

/**
 * 计算两个时间点之间的分钟差
 */
export function minutesBetween(start: TimePoint, end: TimePoint): number {
  return Math.abs(parseTime(end) - parseTime(start)) / (1000 * 60);
}

/**
 * 按时间排序事件
 */
export function sortEventsByTime(events: UnifiedTimePoint[]): UnifiedTimePoint[] {
  return [...events].sort((a, b) => a.timestamp - b.timestamp);
}