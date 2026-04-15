# Order-Nursing-Billing Multi-Version Consistency Verification Engine

## Project Overview

Using patientId + visitId as the anchor point, align records from the inpatient order system, nursing system, and billing system, automatically detect contradictions such as dosage discrepancies, timeline inconsistencies, and billing-order mismatches, and output a contradiction ledger HTML report and CSV details, assisting the IT department/nursing department in proactively discovering multi-system data inconsistencies.

## Core Features

- **Multi-format data loading**: Supports CSV, Excel (.xlsx), and JSON input formats with automatic file format detection
- **Timeline modeling**: Aligns orders, nursing, and billing records within the same visit using visitId as the unit
- **Consistency detection rules engine**:
  - Dosage discrepancy detection (order vs actual administration)
  - Timeline inconsistency detection (reversed execution times, etc.)
  - Billing-order matching detection (over-billing / under-billing)
- **Severity classification**: High-risk / Medium-risk / Low-risk automatic grading
- **Visual reports**: HTML report (with ECharts charts) + CSV detail export
- **CLI interactive tool**: Supports both command-line arguments and interactive menu modes

## Tech Stack

- Node.js / TypeScript
- xlsx (Excel parsing)
- ECharts (chart visualization)
- commander (CLI argument parsing)
- cli-progress (progress bar)

## Directory Structure

```
order-nursing-billing-consistency/
├── src/
│   ├── models/        # Data model definitions
│   ├── timeline/      # Timeline modeling engine
│   ├── rules/         # Consistency detection rules
│   ├── engine/        # Detection engine core
│   ├── loaders/       # Multi-format data loaders
│   ├── reports/       # HTML report generator
│   ├── exports/       # CSV exporter
│   ├── cli/           # CLI interactive tool
│   ├── config/        # Configuration files
│   └── utils/         # Utility functions
├── data/              # Input data directory
├── templates/          # Report templates
├── README.md
└── package.json
```

## Installation

### Requirements

- Node.js >= 18.x
- npm >= 9.x

### Installation Steps

```bash
# After cloning the project, enter the directory
cd order-nursing-billing-consistency

# Install dependencies
npm install

# Compile TypeScript
npm run build
```

## Usage

### CLI Single Command Mode

```bash
# Full detection workflow
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format both

# Generate HTML report only
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format html

# Generate CSV details only
npm start -- --orders data/mock_orders.csv --nursing data/mock_nursing.csv --billing data/mock_billing.csv --output ./output --format csv
```

### Interactive Menu Mode

```bash
npm start
```

### Generate Mock Test Data

```bash
npm run generate-data
```

## Input Data Format

### Order Data (CSV/Excel/JSON)

| Field | Type | Description |
|-------|------|-------------|
| orderId | string | Order ID |
| patientId | string | Patient ID |
| visitId | string | Visit ID |
| medicationName | string | Medication name |
| dosage | number | Dosage |
| unit | string | Unit |
| administrationTime | string | Administration time |
| frequency | string | Frequency |
| route | string | Administration route |
| doctorId | string | Doctor ID |
| orderTime | string | Order creation time |

### Nursing Records (CSV/Excel/JSON)

| Field | Type | Description |
|-------|------|-------------|
| recordId | string | Record ID |
| patientId | string | Patient ID |
| visitId | string | Visit ID |
| orderId | string | Related order ID |
| medicationName | string | Medication name |
| actualDosage | number | Actual dosage |
| actualUnit | string | Actual unit |
| administrationTime | string | Planned execution time |
| actualAdministrationTime | string | Actual execution time |
| nurseId | string | Nurse ID |
| route | string | Administration route |
| status | string | Execution status |

### Billing Records (CSV/Excel/JSON)

| Field | Type | Description |
|-------|------|-------------|
| billingId | string | Billing ID |
| patientId | string | Patient ID |
| visitId | string | Visit ID |
| orderId | string | Related order ID |
| itemName | string | Billing item name |
| quantity | number | Quantity |
| unit | string | Unit |
| price | number | Unit price |
| billingTime | string | Billing time |
| billingType | string | Billing type |

## Output Reports

### HTML Report

- Contradiction summary cards (total count, high/medium/low risk counts)
- Contradiction type distribution pie chart
- Department contradiction distribution bar chart
- Contradiction time trend line chart
- Expandable contradiction detail table

### CSV Detail Table

Contains: patientId, visitId, contradiction type, systems involved, description, suggested handling, severity, timestamp

## Configuration

Default configuration can be modified in `src/config/defaults.json`:

- Dosage tolerance percentage (default 10%)
- Time window tolerance in minutes (default 15 minutes)
- Amount threshold (default 500 yuan, used for severity adjustment)

## Run Tests

```bash
npm test
```

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
