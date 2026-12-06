import type { ChamberClass } from '../../../access/src/membership/records.ts';

export const chamberDescriptions: Record<ChamberClass, string> = {
  employee: 'Employees help shape working practices and how the cooperative delivers and maintains its products.',
  customer: 'Customers help shape decisions about software reliability, support, and the needs of the teams using our products.',
  supplier: 'Suppliers help shape how the cooperative onboards partners and works with the people who provide products and services.',
  investor: 'Investor members take part in governance on decisions such as capital use and reporting when the applicable rules give them a role.',
};
