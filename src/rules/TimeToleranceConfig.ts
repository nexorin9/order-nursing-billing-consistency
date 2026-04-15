/**
 * 时间窗口容差配置
 * 定义各系统间时间比较的允许偏差
 */

/**
 * 护理执行时间与医嘱计划时间的容差（分钟）
 * 医嘱 08:00 开具，护理执行时间在 07:45-08:15 之间都视为正常
 */
export const ADMIN_TIME_TOLERANCE_MINUTES = 15;

/**
 * 计费时间与护理执行时间的容差（分钟）
 * 护理执行后30分钟内计费视为正常
 */
export const BILLING_TIME_TOLERANCE_MINUTES = 30;

/**
 * 医嘱撤销后继续执行的可疑时间窗口（分钟）
 * 医嘱撤销后超过此时间仍有执行记录，视为异常
 */
export const ORDER_CANCELLED_GRACE_MINUTES = 5;

/**
 * 计费时间早于医嘱开具时间的最大容差（分钟）
 * 用于检测"先计费后补医嘱"等异常情况
 */
export const BILLING_BEFORE_ORDER_MAX_TOLERANCE_MINUTES = 5;

/**
 * 严重程度阈值配置
 */
export const SEVERITY_THRESHOLDS = {
  /** 剂量差异超过此百分比视为高危 */
  DOSAGE_DIFF_HIGH_PERCENT: 30,
  /** 剂量差异超过此百分比视为中危 */
  DOSAGE_DIFF_MEDIUM_PERCENT: 15,
  /** 计费差异超过此金额（元）升一级严重程度 */
  MONEY_DIFF_THRESHOLD: 500,
  /** 时间差异超过此小时数升一级严重程度 */
  TIME_DIFF_THRESHOLD_HOURS: 2,
};

/**
 * 时间容差配置类
 */
export class TimeToleranceConfig {
  private adminToleranceMinutes: number;
  private billingToleranceMinutes: number;
  private cancelledGraceMinutes: number;
  private billingBeforeOrderToleranceMinutes: number;

  constructor(config?: Partial<{
    adminToleranceMinutes: number;
    billingToleranceMinutes: number;
    cancelledGraceMinutes: number;
    billingBeforeOrderToleranceMinutes: number;
  }>) {
    this.adminToleranceMinutes = config?.adminToleranceMinutes ?? ADMIN_TIME_TOLERANCE_MINUTES;
    this.billingToleranceMinutes = config?.billingToleranceMinutes ?? BILLING_TIME_TOLERANCE_MINUTES;
    this.cancelledGraceMinutes = config?.cancelledGraceMinutes ?? ORDER_CANCELLED_GRACE_MINUTES;
    this.billingBeforeOrderToleranceMinutes = config?.billingBeforeOrderToleranceMinutes ?? BILLING_BEFORE_ORDER_MAX_TOLERANCE_MINUTES;
  }

  /**
   * 获取护理执行时间容差（分钟）
   */
  getAdminToleranceMinutes(): number {
    return this.adminToleranceMinutes;
  }

  /**
   * 获取计费时间容差（分钟）
   */
  getBillingToleranceMinutes(): number {
    return this.billingToleranceMinutes;
  }

  /**
   * 获取医嘱撤销宽限时间（分钟）
   */
  getCancelledGraceMinutes(): number {
    return this.cancelledGraceMinutes;
  }

  /**
   * 获取计费早于医嘱的最大容差（分钟）
   */
  getBillingBeforeOrderToleranceMinutes(): number {
    return this.billingBeforeOrderToleranceMinutes;
  }

  /**
   * 验证执行时间是否在容差范围内
   * @param scheduledTime 计划时间
   * @param actualTime 实际执行时间
   * @returns 是否在容差范围内
   */
  isAdminTimeWithinTolerance(scheduledTime: Date, actualTime: Date): boolean {
    const diffMinutes = Math.abs((actualTime.getTime() - scheduledTime.getTime()) / (1000 * 60));
    return diffMinutes <= this.adminToleranceMinutes;
  }

  /**
   * 验证计费时间是否在容差范围内
   * @param executionTime 执行时间
   * @param billingTime 计费时间
   * @returns 是否在容差范围内
   */
  isBillingTimeWithinTolerance(executionTime: Date, billingTime: Date): boolean {
    const diffMinutes = Math.abs((billingTime.getTime() - executionTime.getTime()) / (1000 * 60));
    return diffMinutes <= this.billingToleranceMinutes;
  }
}

/**
 * 默认时间容差配置实例
 */
export const defaultTimeToleranceConfig = new TimeToleranceConfig();