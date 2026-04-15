/**
 * 核心类型定义
 * 医嘱-护理-计费多版本一致性验证引擎
 */

// 一致性矛盾类型
export type ConsistencyType =
  | 'dosage_mismatch'           // 剂量不一致
  | 'time_before_order'          // 执行时间在医嘱时间之前
  | 'time_before_execution'      // 计费时间在护理执行时间之前
  | 'order_cancelled_executed'   // 医嘱撤销后仍有执行记录
  | 'billing_over_quantity'      // 计费数量超过应计费数量
  | 'billing_without_order'      // 无对应医嘱的计费记录
  | 'missing_execution_record'    // 缺少执行记录
  | 'unknown';                   // 未知矛盾类型

// 严重程度等级
export type Severity = 'high' | 'medium' | 'low';

// 涉及系统
export type InvolvedSystem = 'order' | 'nursing' | 'billing' | 'order+nursing' | 'order+billing' | 'nursing+billing' | 'all';

// 药品单位
export type MedicationUnit = 'mg' | 'g' | 'ml' | 'L' | 'μg' | 'IU' | 'U' | 'drop' | 'tablet' | 'capsule';

// 频次类型
export type Frequency = 'qd' | 'bid' | 'tid' | 'qid' | 'q2h' | 'q4h' | 'q6h' | 'q8h' | 'q12h' | 'prn' | 'stat' | 'once';

// 给药途径
export type Route = '口服' | '静脉注射' | '静脉滴注' | '肌内注射' | '皮下注射' | '皮内注射' | '外用' | '吸入' | '鼻腔' | '直肠' | '其他';

// 计费类型
export type BillingType = '药品' | '检查' | '检验' | '治疗' | '手术' | '床位' | '护理' | '其他';

// 护理执行状态
export type NursingStatus = '已执行' | '未执行' | '取消' | '拒绝' | '补执行';

// 统一时间点格式（ISO 8601）
export type TimePoint = string; // e.g., "2024-01-15T08:30:00"

// 金额（单位：元）
export type Money = number;
