/**
 * NexaVault Document Intelligence Studio - Template & Field Definitions
 */

export type DocumentTemplateType =
  | 'OFFER_LETTER'
  | 'ACADEMIC_CERTIFICATE'
  | 'INVOICE'
  | 'CONTRACT'
  | 'INSURANCE'
  | 'PASSPORT_ID'
  | 'WARRANTY'
  | 'EMPLOYMENT'
  | 'GENERAL';

export interface TemplateFieldDefinition {
  key: string;
  label: string;
  description: string;
  type: 'text' | 'date' | 'currency' | 'number' | 'email';
}

export interface ExtractedFieldItem {
  key: string;
  label: string;
  value: string | null;
  confidence: number; // 0 - 100
  pageNumber?: number | null;
  sourcePage?: number | null;
  sourceLocation?: string | null;
  status: 'extracted' | 'inferred' | 'manual';
}

export type ExtractedField = ExtractedFieldItem;

export interface ExtractedEntity {
  type: 'DATE' | 'AMOUNT' | 'ORGANIZATION' | 'PERSON' | 'REFERENCE' | 'CONTACT' | 'REFERENCE_NUMBER';
  text: string;
  value?: string;
  pageNumber?: number | null;
  confidence: number;
}

export interface DocumentMetadataInfo {
  title: string | null;
  author?: string | null;
  pageCount: number;
  wordCount: number;
  characterCount: number;
  language: string;
  fileExtension: string;
  fileSizeBytes: number;
  isScanned: boolean;
  orientation?: number; // 0, 90, 180, 270
}

export interface TemplateConfig {
  type: DocumentTemplateType;
  label: string;
  description: string;
  keywords: string[];
  fields: TemplateFieldDefinition[];
}

export const SMART_DOCUMENT_TEMPLATES: Record<DocumentTemplateType, TemplateConfig> = {
  OFFER_LETTER: {
    type: 'OFFER_LETTER',
    label: 'University Offer Letter',
    description: 'Admissions and enrollment offers from colleges and universities',
    keywords: [
      'offer of admission',
      'university',
      'college',
      'academic program',
      'tuition fees',
      'acceptance deadline',
      'student id',
      'faculty',
      'enrollment',
      'semester',
      'campus',
    ],
    fields: [
      { key: 'institutionName', label: 'Institution / University', description: 'Name of the issuing university or college', type: 'text' },
      { key: 'studentName', label: 'Student Full Name', description: 'Name of admitted student', type: 'text' },
      { key: 'studentId', label: 'Student ID / Application Ref', description: 'Unique applicant or student identification number', type: 'text' },
      { key: 'programName', label: 'Program / Degree', description: 'Academic program or course admitted to', type: 'text' },
      { key: 'startDate', label: 'Commencement / Start Date', description: 'Start date of program or semester', type: 'date' },
      { key: 'tuitionAmount', label: 'Tuition / Fees', description: 'Tuition fee amount stated in the offer', type: 'currency' },
      { key: 'acceptanceDeadline', label: 'Acceptance Deadline', description: 'Deadline to accept the offer', type: 'date' },
    ],
  },
  ACADEMIC_CERTIFICATE: {
    type: 'ACADEMIC_CERTIFICATE',
    label: 'Academic Marksheet & Certificate',
    description: 'Degrees, transcripts, diplomas, and grade marksheets',
    keywords: [
      'degree',
      'certificate',
      'marksheet',
      'transcript',
      'grade point',
      'gpa',
      'cgpa',
      'passed',
      'bachelor',
      'master',
      'examination',
      'roll number',
    ],
    fields: [
      { key: 'studentName', label: 'Candidate Name', description: 'Name of candidate / student', type: 'text' },
      { key: 'institutionName', label: 'Awarding Body / University', description: 'University, board, or institution name', type: 'text' },
      { key: 'degreeTitle', label: 'Degree / Certificate Title', description: 'e.g. Bachelor of Technology, High School Diploma', type: 'text' },
      { key: 'rollNumber', label: 'Roll / Registration Number', description: 'Examination roll or certificate number', type: 'text' },
      { key: 'graduationDate', label: 'Issue / Graduation Date', description: 'Date of award or graduation', type: 'date' },
      { key: 'gradeScore', label: 'Grade / CGPA / Percentage', description: 'Final grade, marks, or GPA', type: 'text' },
    ],
  },
  INVOICE: {
    type: 'INVOICE',
    label: 'Invoice & Receipt',
    description: 'Commercial bills, tax invoices, purchase receipts, and statements',
    keywords: [
      'invoice',
      'bill to',
      'ship to',
      'tax invoice',
      'subtotal',
      'total amount',
      'due date',
      'invoice date',
      'receipt',
      'payment terms',
      'gstin',
      'vat',
    ],
    fields: [
      { key: 'vendorName', label: 'Vendor / Supplier', description: 'Issuing company or merchant name', type: 'text' },
      { key: 'invoiceNumber', label: 'Invoice / Receipt Number', description: 'Unique invoice identifier', type: 'text' },
      { key: 'invoiceDate', label: 'Invoice Date', description: 'Date invoice was generated', type: 'date' },
      { key: 'dueDate', label: 'Payment Due Date', description: 'Date payment is due', type: 'date' },
      { key: 'totalAmount', label: 'Total Amount Due', description: 'Total gross payable amount', type: 'currency' },
      { key: 'taxAmount', label: 'Tax / VAT / GST', description: 'Tax breakdown amount', type: 'currency' },
      { key: 'recipientName', label: 'Billed To (Client)', description: 'Customer or recipient entity', type: 'text' },
    ],
  },
  CONTRACT: {
    type: 'CONTRACT',
    label: 'Contract & Agreement',
    description: 'Legal agreements, NDAs, Master Service Agreements, and terms',
    keywords: [
      'agreement',
      'contract',
      'parties',
      'effective date',
      'terms and conditions',
      'governing law',
      'jurisdiction',
      'confidentiality',
      'indemnification',
      'termination',
    ],
    fields: [
      { key: 'contractTitle', label: 'Agreement Title', description: 'Title or subject of agreement', type: 'text' },
      { key: 'partyA', label: 'Party A (First Party)', description: 'First contracting entity', type: 'text' },
      { key: 'partyB', label: 'Party B (Second Party)', description: 'Second contracting entity', type: 'text' },
      { key: 'effectiveDate', label: 'Effective Date', description: 'Commencement date of contract', type: 'date' },
      { key: 'expirationDate', label: 'Expiration / Term Date', description: 'End date or renewal term', type: 'date' },
      { key: 'contractValue', label: 'Contract Value', description: 'Total monetary value or consideration', type: 'currency' },
      { key: 'governingLaw', label: 'Jurisdiction / Governing Law', description: 'Applicable state or country laws', type: 'text' },
    ],
  },
  INSURANCE: {
    type: 'INSURANCE',
    label: 'Insurance Document',
    description: 'Health, motor, life, and property insurance policy schedules',
    keywords: [
      'insurance',
      'policy number',
      'sum insured',
      'premium',
      'coverage',
      'insurer',
      'policyholder',
      'deductible',
      'beneficiary',
      'claim',
    ],
    fields: [
      { key: 'insurerName', label: 'Insurance Provider', description: 'Name of the insurance company', type: 'text' },
      { key: 'policyNumber', label: 'Policy Number', description: 'Unique insurance policy reference', type: 'text' },
      { key: 'policyholderName', label: 'Policyholder Full Name', description: 'Insured person or entity', type: 'text' },
      { key: 'coverageType', label: 'Plan / Coverage Type', description: 'Health, Auto, Life, Home, Travel', type: 'text' },
      { key: 'sumInsured', label: 'Sum Insured / Limit', description: 'Total coverage amount', type: 'currency' },
      { key: 'premiumAmount', label: 'Premium Amount', description: 'Periodic or annual premium payable', type: 'currency' },
      { key: 'expiryDate', label: 'Policy Expiry Date', description: 'Coverage validity end date', type: 'date' },
    ],
  },
  PASSPORT_ID: {
    type: 'PASSPORT_ID',
    label: 'Passport & Identity Licence',
    description: 'Passports, driver licences, national IDs, and voter cards',
    keywords: [
      'passport',
      'driving licence',
      'driver license',
      'identity card',
      'date of birth',
      'place of birth',
      'nationality',
      'republic of',
      'issuing authority',
      'expiration date',
    ],
    fields: [
      { key: 'documentType', label: 'ID Type', description: 'Passport, Driver Licence, National ID', type: 'text' },
      { key: 'fullName', label: 'Full Legal Name', description: 'Name as printed on credential', type: 'text' },
      { key: 'documentNumber', label: 'Document / ID Number', description: 'Passport or licence reference number', type: 'text' },
      { key: 'dateOfBirth', label: 'Date of Birth', description: 'DOB of cardholder', type: 'date' },
      { key: 'nationality', label: 'Country / Nationality', description: 'Issuing country or state', type: 'text' },
      { key: 'expiryDate', label: 'Document Expiration Date', description: 'Validity expiry date', type: 'date' },
    ],
  },
  WARRANTY: {
    type: 'WARRANTY',
    label: 'Warranty Document',
    description: 'Product warranties, guarantees, and service contracts',
    keywords: [
      'warranty',
      'guarantee',
      'serial number',
      'manufacturer',
      'product model',
      'purchase date',
      'limited warranty',
      'service period',
    ],
    fields: [
      { key: 'productName', label: 'Product Name / Model', description: 'Equipment or device description', type: 'text' },
      { key: 'manufacturer', label: 'Manufacturer / Brand', description: 'Brand issuing warranty', type: 'text' },
      { key: 'serialNumber', label: 'Serial Number', description: 'Device serial or IMEI number', type: 'text' },
      { key: 'purchaseDate', label: 'Purchase Date', description: 'Original date of purchase', type: 'date' },
      { key: 'warrantyPeriod', label: 'Warranty Period / Expiry', description: 'Duration or expiration date', type: 'text' },
    ],
  },
  EMPLOYMENT: {
    type: 'EMPLOYMENT',
    label: 'Employment Document',
    description: 'Job appointment letters, salary slips, and employment agreements',
    keywords: [
      'employment',
      'appointment letter',
      'salary',
      'compensation',
      'job title',
      'employee',
      'employer',
      'gross pay',
      'annual compensation',
      'designation',
    ],
    fields: [
      { key: 'employerName', label: 'Employer / Company Name', description: 'Company name', type: 'text' },
      { key: 'employeeName', label: 'Employee Name', description: 'Name of the employee', type: 'text' },
      { key: 'jobTitle', label: 'Job Title / Designation', description: 'Role or position', type: 'text' },
      { key: 'annualSalary', label: 'Compensation / Salary', description: 'Gross salary or hourly compensation', type: 'currency' },
      { key: 'startDate', label: 'Joining Date', description: 'Effective start date of employment', type: 'date' },
    ],
  },
  GENERAL: {
    type: 'GENERAL',
    label: 'General Document / PDF',
    description: 'Standard document, report, presentation, or scanned image',
    keywords: ['report', 'document', 'annual report', 'presentation', 'overview', 'summary'],
    fields: [
      { key: 'documentTitle', label: 'Title / Subject', description: 'Primary heading or subject', type: 'text' },
      { key: 'organization', label: 'Issuing Organization', description: 'Company, agency, or publisher', type: 'text' },
      { key: 'primaryDate', label: 'Document Date', description: 'Primary date mentioned', type: 'date' },
      { key: 'referenceNumber', label: 'Reference / Code', description: 'Any scrip, filing, or file code', type: 'text' },
    ],
  },
};
