# 医嘱-护理-计费多版本一致性验证引擎

## 项目简介

以患者ID+就诊ID为锚点，对齐住院医嘱系统、护理系统、计费系统的记录，自动检测剂量差、时间序矛盾、计费与医嘱不符等矛盾，输出矛盾台账HTML报告和CSV明细，辅助信息科/护理部主动发现多系统数据不一致。

## 核心功能

- **多格式数据加载**：支持 CSV、Excel(.xlsx)、JSON 三种格式输入，自动识别文件格式
- **时间轴建模**：以 visitId 为单位对齐同一就诊内的医嘱、护理、计费记录
- **一致性检测规则引擎**：
  - 剂量差异检测（医嘱 vs 实际执行）
  - 时间序矛盾检测（执行时间倒置等）
  - 计费-医嘱匹配检测（多计费/漏计费）
- **严重程度分类**：高危/中危/低危 自动分级
- **可视化报告**：HTML 报告（含 ECharts 图表）+ CSV 明细导出
- **CLI 交互工具**：支持命令行参数和交互式菜单两种模式

## 技术栈

- Node.js / TypeScript
- xlsx (Excel 解析)
- ECharts (图表可视化)
- commander (CLI 参数解析)
- cli-progress (进度条)

## 目录结构

```
order-nursing-billing-consistency/
├── src/
│   ├── models/        # 数据模型定义
│   ├── timeline/      # 时间轴建模引擎
│   ├── rules/         # 一致性检测规则
│   ├── engine/       # 检测引擎核心
│   ├── loaders/      # 多格式数据加载器
│   ├── reports/      # HTML 报告生成器
│   ├── exports/      # CSV 导出器
│   ├── cli/          # CLI 交互工具
│   ├── config/       # 配置文件
│   └── utils/        # 工具函数
├── data/             # 输入数据目录
├── templates/        # 报告模板
├── README.md
└── package.json
```

## 安装说明

### 环境要求

- Node.js >= 18.x
- npm >= 9.x

### 安装步骤

```bash
# 克隆项目后进入目录
cd order-nursing-billing-consistency

# 安装依赖
npm install

# 编译 TypeScript
npm run build
```

## 使用方法

### CLI 单命令模式

```bash
# 完整检测流程
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format both

# 仅生成 HTML 报告
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format html

# 仅生成 CSV 明细
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format csv
```

### 交互式菜单模式

```bash
npm start
```

### 生成模拟测试数据

```bash
npm run generate-data
```

## 输入数据格式

### 医嘱数据 (CSV/Excel/JSON)

| 字段名 | 类型 | 说明 |
|--------|------|------|
| orderId | string | 医嘱ID |
| patientId | string | 患者ID |
| visitId | string | 就诊ID |
| medicationName | string | 药品名称 |
| dosage | number | 剂量 |
| unit | string | 单位 |
| administrationTime | string | 给药时间 |
| frequency | string | 频次 |
| route | string | 给药途径 |
| doctorId | string | 医生ID |
| orderTime | string | 医嘱开立时间 |

### 护理记录 (CSV/Excel/JSON)

| 字段名 | 类型 | 说明 |
|--------|------|------|
| recordId | string | 记录ID |
| patientId | string | 患者ID |
| visitId | string | 就诊ID |
| orderId | string | 关联医嘱ID |
| medicationName | string | 药品名称 |
| actualDosage | number | 实际剂量 |
| actualUnit | string | 实际单位 |
| administrationTime | string | 计划执行时间 |
| actualAdministrationTime | string | 实际执行时间 |
| nurseId | string | 护士ID |
| route | string | 给药途径 |
| status | string | 执行状态 |

### 计费记录 (CSV/Excel/JSON)

| 字段名 | 类型 | 说明 |
|--------|------|------|
| billingId | string | 计费ID |
| patientId | string | 患者ID |
| visitId | string | 就诊ID |
| orderId | string | 关联医嘱ID |
| itemName | string | 计费项目名称 |
| quantity | number | 数量 |
| unit | string | 单位 |
| price | number | 单价 |
| billingTime | string | 计费时间 |
| billingType | string | 计费类型 |

## 输出报告

### HTML 报告

- 矛盾汇总卡片（总矛盾数、高危/中危/低危数量）
- 矛盾类型分布饼图
- 科室矛盾分布柱状图
- 矛盾时间趋势折线图
- 可展开的矛盾明细表格

### CSV 明细表

包含：患者ID、就诊ID、矛盾类型、涉及系统、描述、建议处理方式、严重程度、时间戳

## 配置说明

可在 `src/config/defaults.json` 中修改默认配置：

- 剂量容差百分比（默认 10%）
- 时间窗口容差分钟数（默认 15 分钟）
- 金额阈值（默认 500 元，用于严重程度调整）

## 运行测试

```bash
npm test
```

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
