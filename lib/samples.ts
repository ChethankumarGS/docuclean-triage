export const SAMPLE_INVOICE_1 = `Acme Industrial Supplies Pvt Ltd
Invoice Number: INV-2026-1042
Date: Nov 12, 2026
Due Date: Dec 12, 2026
Currency: INR

Bill To: Meridian Foods Ltd, Bengaluru

Hydraulic pump assembly | 2 x ₹18,500.00 = ₹37,000.00
Seal kit (NBR) | 10 x ₹450.00 = ₹4,500.00
Freight charges | 1 x ₹1,200.00 = ₹1,200.00

Total due: ₹42,700.00
`;

export const SAMPLE_INVOICE_2 = `Globex Corporation
Invoice #G-33981
Issued: 11/05/2026
Currency: USD

Consulting services (November) | 12 x $140.00 = $1,680.00
Cloud hosting pass-through | 1 x $312.75 = $312.75

Total: $1,992.75
Payment due: 12/05/2026
`;

export const SAMPLE_CSV = `date,employee,category,amount,currency
2026-11-02,Asha Rao,Travel,8450.00,INR
2026-11-03,Asha Rao,Meals,620.50,INR
2026-11-04,Ben Thomas,Software,120.00,USD
2026-11-04,Ben Thomas,Travel,15230.75,INR
2026-11-05,C. D'Souza,Meals,410.00,INR
`;

export const SAMPLES = [
  { id: "invoice-1", label: "Invoice: Acme (INR)", text: SAMPLE_INVOICE_1 },
  { id: "invoice-2", label: "Invoice: Globex (USD)", text: SAMPLE_INVOICE_2 },
  { id: "csv-1", label: "CSV: expense report", text: SAMPLE_CSV },
];
