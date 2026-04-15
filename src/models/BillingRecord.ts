/**
 * 计费记录模型
 */
import type { BillingType, TimePoint } from './types';

export interface BillingRecord {
  /** 计费记录ID */
  billingId: string;
  /** 患者ID */
  patientId: string;
  /** 就诊ID */
  visitId: string;
  /** 对应医嘱ID（可选） */
  orderId?: string;
  /** 计费项目名称 */
  itemName: string;
  /** 数量 */
  quantity: number;
  /** 单位 */
  unit: string;
  /** 单价（元） */
  price: number;
  /** 计费时间 */
  billingTime: TimePoint;
  /** 计费类型 */
  billingType: BillingType;
  /** 执行科室 */
  deptName?: string;
  /** 计费人员ID */
  billingUserId?: string;
  /** 备注 */
  remark?: string;
}
