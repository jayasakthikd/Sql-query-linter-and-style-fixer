/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SQLFile {
  id: number;
  file_name: string;
  file_path: string;
  scan_date: string;
  content: string;
  corrected_content?: string;
  mechanical_fixed_content?: string;
  ai_optimized_content?: string;
  status: 'pending' | 'clean' | 'violated' | 'fixing';
  score: number; // Quality Score from 0 to 100
}

export interface Violation {
  id: number;
  file_id: number;
  rule_name: string;
  severity: 'error' | 'warning';
  description: string;
  line_number?: number;
}

export interface AISuggestion {
  id: number;
  violation_id: number;
  original_sql: string;
  corrected_sql: string;
  explanation?: string;
}

export interface LintRule {
  id: string;
  name: string;
  description: string;
  severity: 'error' | 'warning';
  enabled: boolean;
}

export interface AgentLog {
  id: string;
  timestamp: string;
  type: 'info' | 'agent' | 'tool' | 'success' | 'error';
  message: string;
}

export interface LintReport {
  id: string;
  generatedAt: string;
  totalFiles: number;
  cleanFiles: number;
  violatedFiles: number;
  totalViolations: number;
  criticalErrors: number;
  warnings: number;
  averageScore: number;
  fileReports: {
    fileId: number;
    fileName: string;
    originalScore: number;
    finalScore: number;
    resolved: boolean;
    violationsCount: number;
  }[];
}
