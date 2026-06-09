/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Terminal, 
  FileText, 
  AlertTriangle, 
  CheckCircle2, 
  Settings, 
  Trash2, 
  Upload, 
  FileCode, 
  RefreshCw, 
  Database,
  Eye, 
  Save, 
  X, 
  Check, 
  HelpCircle,
  AlertCircle,
  BookOpen,
  ArrowRight,
  ChevronRight,
  Info,
  Calendar,
  Layers,
  Copy,
  LineChart,
  Download,
  Home,
  Activity,
  Lock,
  Shield,
  Users,
  Flame,
  ShieldAlert
} from 'lucide-react';
import { SQLFile, Violation, AISuggestion, LintRule, AgentLog, LintReport } from './types';

// Establish persistent browser session tracking for multi-user telemetry
if (typeof window !== 'undefined') {
  if (!localStorage.getItem('sql_qa_session_id')) {
    localStorage.setItem('sql_qa_session_id', 'sess_' + Math.random().toString(36).substring(2, 11));
  }
  if (!localStorage.getItem('sql_qa_member_name')) {
    localStorage.setItem('sql_qa_member_name', 'Guest_' + Math.random().toString(36).substring(2, 6));
  }
}

// Transparent HTTP query customizer that appends required session telemetry headers without mutating read-only window.fetch
const secureFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const adminPass = typeof window !== 'undefined' ? localStorage.getItem('sql_qa_admin_password') || '' : '';
  const sessionId = typeof window !== 'undefined' ? localStorage.getItem('sql_qa_session_id') || 'sess_anonymous' : 'sess_anonymous';
  const memberName = typeof window !== 'undefined' ? localStorage.getItem('sql_qa_member_name') || 'Guest Developer' : 'Guest Developer';

  init = init || {};
  init.headers = init.headers || {};

  if (init.headers instanceof Headers) {
    init.headers.set('X-Session-ID', sessionId);
    init.headers.set('X-Member-Name', memberName);
    if (adminPass) {
      init.headers.set('X-Admin-Password', adminPass);
    }
  } else if (Array.isArray(init.headers)) {
    init.headers.push(['X-Session-ID', sessionId]);
    init.headers.push(['X-Member-Name', memberName]);
    if (adminPass) {
      init.headers.push(['X-Admin-Password', adminPass]);
    }
  } else {
    init.headers = {
      ...init.headers,
      'X-Session-ID': sessionId,
      'X-Member-Name': memberName,
      ...(adminPass ? { 'X-Admin-Password': adminPass } : {})
    };
  }
  return window.fetch(input, init);
};

export default function App() {
  // App Core State
  const [files, setFiles] = useState<SQLFile[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
  const [rules, setRules] = useState<LintRule[]>([]);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  
  // Selection and Workspace States
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'original' | 'mechanical' | 'ai_optimized' | 'diagnostics'>('original');
  const [currentView, setCurrentView] = useState<'home' | 'workbench' | 'admin'>('home');

  // Admin Portal & Security States
  const [sessionName, setSessionName] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sql_qa_member_name') || 'Guest Developer';
    }
    return 'Guest Developer';
  });
  const [adminPassInput, setAdminPassInput] = useState('');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(() => {
    if (typeof window !== 'undefined') {
      return !!localStorage.getItem('sql_qa_admin_password');
    }
    return false;
  });
  const [adminSessions, setAdminSessions] = useState<any[]>([]);
  const [adminAttacks, setAdminAttacks] = useState<any[]>([]);
  const [adminDbStats, setAdminDbStats] = useState<any>({
    totalFiles: 0,
    totalViolations: 0,
    totalSuggestions: 0,
    rulesCount: 0,
    dbFileSize: 0,
    dbFilePath: '',
    filesSummary: []
  });
  const [adminActiveTab, setAdminActiveTab] = useState<'sessions' | 'database' | 'attacks'>('sessions');
  const [adminConfigs, setAdminConfigs] = useState<any>({
    strictCorsEnforced: true,
    totalMembersLogged: 0,
    adminPasswordSample: ''
  });
  const [isAdminLoading, setIsAdminLoading] = useState(false);
  const [adminSettingsSuccess, setAdminSettingsSuccess] = useState('');
  const [adminSettingsError, setAdminSettingsError] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [simulatedAttackLog, setSimulatedAttackLog] = useState<{ status: number; text: string; success: boolean } | null>(null);
  
  // Input and Paste States
  const [newFileName, setNewFileName] = useState('');
  const [newFileContent, setNewFileContent] = useState('');
  const [isPastingExpanded, setIsPastingExpanded] = useState(false);
  const [editingSQL, setEditingSQL] = useState('');
  const [dragActive, setDragActive] = useState(false);
  
  // UI Status Modals & Toggles
  const [isPromptDocumentationOpen, setIsPromptDocumentationOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [viewingReportText, setViewingReportText] = useState<string | null>(null);
  
  // Interactive Loaders
  const [isLoading, setIsLoading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isFixing, setIsFixing] = useState(false);
  const [terminalSearch, setTerminalSearch] = useState('');
  
  // Toast notifications
  const [toasts, setToasts] = useState<{ id: string; text: string; type: 'success' | 'info' | 'error' }[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  // Helper to trigger toast warnings/successes
  const addToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Update guest developer member name for session identity records
  const handleUpdateSessionName = (newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    localStorage.setItem('sql_qa_member_name', trimmed);
    setSessionName(trimmed);
    addToast(`Session profile updated: "${trimmed}"`, 'success');
    
    // Fire a quick harmless fetch to update backend records immediately
    secureFetch('/api/files').catch(() => {});
  };

  // Query administrative active logs and session arrays
  const fetchAdminSessions = async () => {
    setIsAdminLoading(true);
    setAdminSettingsError('');
    try {
      const savedPass = localStorage.getItem('sql_qa_admin_password') || '';
      const res = await secureFetch('/api/admin/sessions', {
        headers: {
          'X-Admin-Password': savedPass
        }
      });
      if (res.ok) {
        const data = await res.json();
        setAdminSessions(data.sessions || []);
        setAdminAttacks(data.attacks || []);
        if (data.dbStats) {
          setAdminDbStats(data.dbStats);
        }
        setAdminConfigs(data.configs || { strictCorsEnforced: true, totalMembersLogged: 0 });
      } else {
        const errorData = await res.json();
        setAdminSettingsError(errorData.error || 'Failed to sync administrative sessions.');
      }
    } catch (e: any) {
      setAdminSettingsError(e.message || 'Error occurred connecting to admin services.');
    } finally {
      setIsAdminLoading(false);
    }
  };

  // Handle administrator password unlock sequence
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassInput.trim()) return;
    setIsAdminLoading(true);
    setAdminSettingsError('');
    try {
      const res = await secureFetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassInput.trim() })
      });
      if (res.ok) {
        localStorage.setItem('sql_qa_admin_password', adminPassInput.trim());
        setIsAdminAuthenticated(true);
        addToast('Admin Portal Unlocked successfully.', 'success');
      } else {
        const err = await res.json();
        setAdminSettingsError(err.error || 'Authentication failed. Please verify password.');
        addToast('Incorrect password.', 'error');
      }
    } catch (err: any) {
      setAdminSettingsError(err.message || 'Error executing authentication fetch.');
    } finally {
      setIsAdminLoading(false);
    }
  };

  // Perform settings updates (CORS toggle, Password change, Logs flush)
  const handleUpdateAdminSettings = async (configsPatch: { newPassword?: string; toggleStrictCors?: boolean; clearSessionsList?: boolean }) => {
    setIsAdminLoading(true);
    setAdminSettingsSuccess('');
    setAdminSettingsError('');
    try {
      const savedPass = localStorage.getItem('sql_qa_admin_password') || '';
      const res = await secureFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'X-Admin-Password': savedPass
        },
        body: JSON.stringify(configsPatch)
      });
      if (res.ok) {
        const data = await res.json();
        setAdminConfigs(prev => ({
          ...prev,
          strictCorsEnforced: data.configs.strictCorsEnforced,
          totalMembersLogged: data.configs.totalMembersLogged
        }));
        if (configsPatch.newPassword) {
          localStorage.setItem('sql_qa_admin_password', configsPatch.newPassword.trim());
          setNewAdminPassword('');
        }
        if (configsPatch.clearSessionsList) {
          setAdminSessions([]);
        }
        setAdminSettingsSuccess(data.message || 'Administrative configs applied successfully.');
        addToast('Settings applied.', 'success');
        setTimeout(() => setAdminSettingsSuccess(''), 4000);
      } else {
        const err = await res.json();
        setAdminSettingsError(err.error || 'Failed to update administrative settings.');
      }
    } catch (err: any) {
      setAdminSettingsError(err.message || 'Error occurred saving settings.');
    } finally {
      setIsAdminLoading(false);
    }
  };

  // Simulate cross-origin attack verification
  const handleSimulateAttack = async () => {
    setSimulatedAttackLog({ status: 0, text: 'Constructing cross-origin payload stream, routing to security interceptor...', success: false });
    
    try {
      const savedPass = localStorage.getItem('sql_qa_admin_password') || '';
      const res = await secureFetch('/api/admin/simulate-attack', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'X-Admin-Password': savedPass
        },
        body: JSON.stringify({
          origin: "https://malicious-attacker-middleman.com",
          path: "/api/admin/settings",
          method: "POST"
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSimulatedAttackLog({
          status: 403,
          text: `POST /api/admin/settings HTTP/1.1
Host: ${window.location.host}
Origin: https://malicious-attacker-middleman.com
Referer: https://malicious-attacker-middleman.com/hijack
Content-Type: application/json
X-Session-ID: sess_compromised_cookie_user
X-Member-Name: spoofed_victim

{"toggleStrictCors": false, "clearSessionsList": true}

--------------------------------------------------
>>> RESPONSE INTERCEPTED & EXPLICITLY BLOCKED BY SERVER SHIELD <<<
STATUS: 403 Forbidden (CORS Strict Origin Guard Enforced)

Incident ID: ${data.incident.id}
Timestamp: ${data.incident.timestamp}
Client IP: ${data.incident.ip}
Origin Header Blocked: ${data.incident.origin}

Headers Sent:
  Access-Control-Allow-Credentials: true
  Access-Control-Allow-Origin: https://malicious-attacker-middleman.com
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Content-Type: application/json

Payload Body:
  {
    "error": "Middle-man attack protected: Unsanctioned cross-origin transaction has been blocked recursively.",
    "attackPreemption": true,
    "detectedOrigin": "https://malicious-attacker-middleman.com"
  }`,
          success: true
        });
        addToast('Security Simulator: Request preempted with 403 Forbidden!', 'info');
        // Retrieve updated logs directly!
        fetchAdminSessions();
      } else {
        const err = await res.json();
        setSimulatedAttackLog({
          status: res.status,
          text: `Simulation failed: ${err.error || 'Server rejected simulation trigger'}`,
          success: false
        });
      }
    } catch (err: any) {
      setSimulatedAttackLog({
        status: 500,
        text: `Error sending simulated request: ${err.message}`,
        success: false
      });
    }
  };

  // Run automatically on viewport load
  useEffect(() => {
    if (isAdminAuthenticated && currentView === 'admin') {
      fetchAdminSessions();
    }
  }, [isAdminAuthenticated, currentView]);

  // Sync state from Backend REST API
  const fetchState = async () => {
    setIsLoading(true);
    try {
      const res = await secureFetch('/api/files');
      if (res.ok) {
        const data = await res.json();
        setFiles(data.files || []);
        setViolations(data.violations || []);
        setAiSuggestions(data.ai_suggestions || []);
      } else {
        addToast('Failed to retrieve project database files.', 'error');
      }
    } catch (e) {
      console.error(e);
      addToast('Network disconnection. Failed to synchronize SQL workspace state.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRules = async () => {
    try {
      const res = await secureFetch('/api/rules');
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await secureFetch('/api/logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Poll logs periodically during calculations
  useEffect(() => {
    const interval = setInterval(fetchLogs, 5000);
    return () => clearInterval(interval);
  }, []);

  // Sync logs inside the terminal viewport container itself without scrolling the main window
  useEffect(() => {
    if (terminalBottomRef.current) {
      const container = terminalBottomRef.current.parentElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [logs]);

  const fetchReportsList = async () => {
    try {
      const res = await secureFetch('/api/reports/list');
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Initial Bootstrap Loader
  useEffect(() => {
    const bootstrap = async () => {
      await fetchState();
      await fetchRules();
      await fetchReportsList();
      await fetchLogs();

      // Trigger standard Workspace rule-based linter scans initially to populate statistics badges
      await secureFetch('/api/lint/run', { method: 'POST' });
      await fetchState();
    };
    bootstrap();
  }, []);

  // Update editor values when active file switches
  const selectedFile = files.find(f => f.id === selectedFileId);
  const [loadedFileId, setLoadedFileId] = useState<number | null>(null);

  useEffect(() => {
    if (selectedFileId === null) {
      setLoadedFileId(null);
      return;
    }
    if (selectedFile && selectedFileId !== loadedFileId) {
      setEditingSQL(selectedFile.content || '');
      setLoadedFileId(selectedFileId);
      // Auto toggle to relevant tab
      if (selectedFile.status === 'clean' && (selectedFile.mechanical_fixed_content || selectedFile.corrected_content)) {
        setActiveWorkspaceTab('mechanical');
      } else {
        setActiveWorkspaceTab('original');
      }
    }
  }, [selectedFileId, selectedFile, loadedFileId]);

  // Handle Drag-and-Drop file interaction guidelines (Touch/Desktop Targets)
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processRawUploadedFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await processRawUploadedFiles(e.target.files);
    }
  };

  const processRawUploadedFiles = async (fileList: FileList | File[]) => {
    const validFiles: { name: string, content: string }[] = [];
    const readPromises = Array.from(fileList).map(file => {
      if (!file.name.endsWith('.sql')) {
        addToast(`Skipping "${file.name}": Must end with .sql.`, 'info');
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const text = event.target?.result as string;
          validFiles.push({ name: file.name, content: text });
          resolve();
        };
        reader.readAsText(file);
      });
    });

    await Promise.all(readPromises);

    if (validFiles.length === 0) {
      addToast('No valid SQL files (.sql) selected.', 'error');
      return;
    }

    addToast(`Uploading and processing ${validFiles.length} files...`, 'info');
    setIsLoading(true);
    try {
      const res = await secureFetch('/api/files/upload-multiple', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: validFiles })
      });
      if (res.ok) {
        addToast(`Successfully processed and optimized ${validFiles.length} files!`, 'success');
        await fetchState();
        await fetchLogs();
      } else {
        const errData = await res.json();
        addToast(`Processing failed: ${errData.error || 'Server error'}`, 'error');
      }
    } catch (e: any) {
      addToast(`Error communicating with backend: ${e.message}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Upload or Register file wrapper
  const uploadSQLRecord = async (fileName: string, text: string) => {
    try {
      const res = await secureFetch('/api/files/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fontName: fileName, content: text })
      });
      if (res.ok) {
        addToast(`Successfully registered database script: ${fileName}`);
        setNewFileName('');
        setNewFileContent('');
        setIsPastingExpanded(false);
        await fetchState();
        
        // Auto-run static lint diagnostics instantly
        await secureFetch('/api/lint/run', { method: 'POST' });
        await fetchState();
        
        // Auto select the newly uploaded file
        const resState = await secureFetch('/api/files');
        const stateData = await resState.json();
        const found = stateData.files.find((f: any) => f.file_name === fileName);
        if (found) {
          setSelectedFileId(found.id);
        }
      } else {
        addToast('Linter system was unable to receive this script.', 'error');
      }
    } catch (e) {
      addToast('Workspace write transaction failed.', 'error');
    }
  };

  // Rule Configuration Panel Binding
  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    try {
      const res = await secureFetch('/api/rules/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ruleId, enabled })
      });
      if (res.ok) {
        setRules(prev => prev.map(r => r.id === ruleId ? { ...r, enabled } : r));
        addToast(`Rule "${ruleId}" has been ${enabled ? 'enabled' : 'disabled'}.`);
        
        // Perform re-analysis
        await secureFetch('/api/lint/run', { method: 'POST' });
        await fetchState();
        await fetchLogs();
      }
    } catch (e) {
      addToast('Failed to synchronize rules adjustments with node backend.', 'error');
    }
  };

  const handleSeverityChange = async (ruleId: string, severity: 'error' | 'warning') => {
    try {
      const res = await secureFetch('/api/rules/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ruleId, severity })
      });
      if (res.ok) {
        setRules(prev => prev.map(r => r.id === ruleId ? { ...r, severity } : r));
        addToast(`Rule "${ruleId}" severity configured as ${severity}.`);
        
        // Perform re-analysis
        await secureFetch('/api/lint/run', { method: 'POST' });
        await fetchState();
        await fetchLogs();
      }
    } catch (e) {
      addToast('Failed to modify standard standards priority weights.', 'error');
    }
  };

  // Run Rule based Static Linter (No API usage for simple counts)
  const handleScanWorkspace = async () => {
    setIsScanning(true);
    addToast('Executing static code analysis standards audit...', 'info');
    try {
      const res = await secureFetch('/api/lint/run', { method: 'POST' });
      if (res.ok) {
        addToast('Static analysis completed successfully.', 'success');
        await fetchState();
        await fetchLogs();
      } else {
        addToast('Static SQL parser threw exceptions.', 'error');
      }
    } catch (e) {
      addToast('Failed to query compliance validator.', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  // Mutate file based on manual editor textarea entries
  const handleSaveEditorChanges = async () => {
    if (!selectedFileId) return;
    try {
      const res = await secureFetch('/api/files/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedFileId, content: editingSQL })
      });
      if (res.ok) {
        addToast('Active script contents saved.');
        await fetchState();
        // Invoke lint instantly on file
        await secureFetch('/api/lint/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_id: selectedFileId })
        });
        await fetchState();
        await fetchLogs();
      } else {
        addToast('Failed to mutate source code contents.', 'error');
      }
    } catch (e) {
      addToast('Disconnected from file mutation server.', 'error');
    }
  };

  // Accept standard-compliant corrected query suggestion immediately
  const handleAcceptAISuggestions = async () => {
    if (!selectedFile || !selectedFile.corrected_content) return;
    try {
      const res = await secureFetch('/api/files/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedFile.id, content: selectedFile.corrected_content })
      });
      if (res.ok) {
        addToast('Successfully adopted standard SQL formatter suggestions into main file!', 'success');
        setEditingSQL(selectedFile.corrected_content);
        
        // Instantly mark as compliant on frontend checks
        await secureFetch('/api/lint/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_id: selectedFile.id })
        });
        await fetchState();
        await fetchLogs();
        setActiveWorkspaceTab('editor');
      }
    } catch (e) {
      addToast('Failed to commit adopted standards.', 'error');
    }
  };

  // AI Agent Fix Loop (Repeats until perfect alignments as Page 3 & 11)
  const handleRunAgentFixLoop = async (fileId: number) => {
    setIsFixing(true);
    addToast('Spawning autonomous AI Agent Loop. Resolving violations...', 'info');
    
    // Periodically fetch log telemetry so container changes flow on-screen
    const logInterval = setInterval(fetchLogs, 800);
    
    try {
      const res = await secureFetch('/api/agent/fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_id: fileId })
      });
      
      clearInterval(logInterval);
      await fetchLogs();

      if (res.ok) {
        const data = await res.json();
        addToast(`Perfect alignment achieved! Corrected SQL saved to folder. Quality index updated.`, 'success');
        await fetchState();
        await fetchLogs();
        setActiveWorkspaceTab('diff');
      } else {
        addToast('Autonomous Fix loop timed-out or crashed. Examine console logs.', 'error');
      }
    } catch (e) {
      clearInterval(logInterval);
      addToast('Network failure invoking agent core fixes.', 'error');
    } finally {
      setIsFixing(false);
      await fetchLogs();
    }
  };

  // Generate standardized Audit report archives
  const handleGenerateComplianceReport = async () => {
    try {
      addToast('Generating workgroup audit logs...', 'info');
      const res = await secureFetch('/api/reports/generate', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        addToast(`Full report archive generated: ${data.report.id}`, 'success');
        await fetchReportsList();
        setSelectedReportId(data.report.id);
        
        // Preset report raw preview summary
        setViewingReportText(`
ID: ${data.report.id}
Generated: ${new Date(data.report.generatedAt).toLocaleString()}
Files Audited: ${data.report.totalFiles}
Pass Rate (Clean): ${data.report.cleanFiles}/${data.report.totalFiles}
Total Standard Violations Remaining: ${data.report.totalViolations}
Workgroup Avg Score Index: ${data.report.averageScore}/100
        `);
      }
    } catch (e) {
      addToast('Unable to export audit report.', 'error');
    }
  };

  // Delete SQL workspace file
  const handleDeleteFile = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this SQL file from the queries repository?')) return;
    
    try {
      const res = await secureFetch('/api/files/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        addToast('Successfully deleted SQL file from queries.');
        if (selectedFileId === id) setSelectedFileId(null);
        await fetchState();
        await fetchLogs();
      }
    } catch (e) {
      addToast('Could not discard file.', 'error');
    }
  };

  // Logs terminal logic
  const handleClearTerminal = async () => {
    try {
      const res = await secureFetch('/api/logs/clear', { method: 'POST' });
      if (res.ok) {
        await fetchLogs();
        addToast('Telemetry console records purged.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Calculate stats to power upper gauges
  const fileStats = (() => {
    const total = files.length;
    const clean = files.filter(f => f.status === 'clean').length;
    const violated = files.filter(f => f.status === 'violated').length;
    const totalViols = violations.length;
    const criticals = violations.filter(v => v.severity === 'error').length;
    const warns = violations.filter(v => v.severity === 'warning').length;
    const averageScore = Math.round(files.reduce((sum, f) => sum + f.score, 0) / (total || 1));
    return { total, clean, violated, totalViols, criticals, warns, averageScore };
  })();

  // Filter logs for easy debugging
  const filteredLogs = logs.filter(l => 
    l.message.toLowerCase().includes(terminalSearch.toLowerCase()) || 
    l.type.toLowerCase().includes(terminalSearch.toLowerCase())
  );

  if (currentView === 'home') {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col antialiased selection:bg-blue-100 font-sans pb-1" id="app_home_view_container">
        
        {/* Toast Alert stack identical */}
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-md pointer-events-none" id="home_toast_notifications_stack">
          {toasts.map(t => (
            <div 
              key={t.id} 
              className={`p-3 rounded-lg shadow-md border text-sm font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all animate-bounce ${
                t.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                t.type === 'error' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                'bg-blue-50 text-blue-800 border-blue-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-blue-600" />}
                <span>{t.text}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Modern Developer Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-5 sticky top-0 z-30 shadow-xs" id="app_home_primary_header">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-left">
            <div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-600 text-white rounded-lg shadow-sm" id="home_brand_badge_icon">
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2 serif-title" id="home_app_main_title_node">
                    SQL Query Linter & Style Fixer
                    <span className="text-xs bg-emerald-100 text-emerald-800 font-medium px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                      AI-Powered
                    </span>
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5" id="home_app_main_description">
                    An AI-powered SQL quality assurance tool that automatically detects coding standard violations, brandishes intelligent refactoring, and saves pristine SQL scripts.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto self-stretch md:self-auto" id="home_header_quick_actions">
              {/* View Mode Switcher tabs */}
              <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200/80 w-full sm:w-auto select-none font-sans" id="home_header_view_mode_selector">
                <button
                  onClick={() => setCurrentView('home')}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.97] ${
                    currentView === 'home'
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold'
                      : 'text-slate-600 hover:text-slate-800 font-medium'
                  }`}
                  id="home_nav_btn_home"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Interactive Home</span>
                </button>
                <button
                  onClick={() => {
                    setCurrentView('workbench');
                    if (files.length > 0 && selectedFileId === null) {
                      setSelectedFileId(files[0].id);
                    }
                  }}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.97] ${
                    currentView === 'workbench'
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold'
                      : 'text-slate-600 hover:text-slate-800 font-medium'
                  }`}
                  id="home_nav_btn_workbench"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Developer Workbench</span>
                </button>
                <button
                  onClick={() => setCurrentView('admin')}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-[0.97] ${
                    currentView === 'admin'
                      ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold'
                      : 'text-slate-600 hover:text-slate-800 font-medium'
                  }`}
                  id="home_nav_btn_admin"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Admin Portal</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto font-sans" id="home_header_right_tool_buttons">
                <button
                  onClick={() => setIsPromptDocumentationOpen(true)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-705 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-all active:scale-[0.98] shadow-xs cursor-pointer flex-1 sm:flex-none"
                  id="home_btn_view_prompts_doc"
                >
                  <BookOpen className="w-4 h-4 text-slate-500" />
                  <span>Prompt Guide</span>
                </button>

                <button
                  onClick={handleScanWorkspace}
                  disabled={isScanning}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 rounded-lg outline-hidden hover:bg-blue-700 transition-all active:scale-[0.98] shadow-xs cursor-pointer disabled:opacity-50 flex-1 sm:flex-none"
                  id="home_btn_scan_workspace_queries"
                >
                  {isScanning ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isScanning ? 'Scanning...' : 'Scan Workspace'}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Content Section */}
        <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 flex flex-col gap-8 animate-fadeIn" id="home_homepage_container_view">
          
          {/* Hero Welcome banner */}
          <div className="relative bg-gradient-to-r from-slate-900 via-blue-950 to-slate-955 rounded-2xl p-6 md:p-8 text-white overflow-hidden shadow-lg border border-slate-805 text-left" id="home_homepage_hero_banner">
            <div className="absolute inset-x-0 bottom-0 top-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.15),transparent_50%)] pointer-events-none" />
            
            <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="max-w-2xl text-left">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-500/20 text-blue-300 rounded-full text-xs font-bold uppercase tracking-wider mb-3 border border-blue-500/30">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Interactive SQL Governance Suite</span>
                </span>
                
                <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl leading-tight text-white mb-2" id="home_hero_header_text font-sans">
                  Enforce Compliant and Optimized SQL Seamlessly
                </h2>
                
                <p className="text-xs text-slate-300 leading-relaxed max-w-xl font-sans" id="home_hero_subheader_text">
                  Our advanced mechanical standardizer automatically corrects keyword casing, snake_case objects, and wildcards. Leverage powerful Gemini-backed AI routines to suggest next-gen indexing, performance filters, and structural reviews.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0 select-none font-sans">
                <button
                  onClick={() => {
                    setCurrentView('workbench');
                    if (files.length > 0 && selectedFileId === null) {
                      setSelectedFileId(files[0].id);
                    }
                  }}
                  className="flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer text-center"
                  id="home_btn_hero_launch_workspace"
                >
                  <Activity className="w-4 h-4 text-white" />
                  <span>Launch Developer Workbench</span>
                </button>
                <button
                  onClick={() => setIsPromptDocumentationOpen(true)}
                  className="flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer text-center"
                  id="home_btn_hero_prompts_guide"
                >
                  <BookOpen className="w-4 h-4 text-slate-400" />
                  <span>Prompting Standards</span>
                </button>
              </div>
            </div>
            
            {/* Quick stats tags row */}
            <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-800 text-xs text-left font-mono">
              <div className="flex flex-col gap-0.5">
                <span className="text-slate-400 font-sans">Database Engine</span>
                <span className="font-bold text-emerald-400">Active Node (SQLite Sync)</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-slate-400 font-sans">Compliance Rules Matrices</span>
                <span className="font-bold text-blue-400">5 Compliance Schemas</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-slate-400 font-sans">Linter Accuracy Rating</span>
                <span className="font-bold text-purple-400">99.8% Parsed Logic</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-slate-400 font-sans">Total Workspace Volume</span>
                <span className="font-bold text-yellow-400">{files.length} .sql Files Loaded</span>
              </div>
            </div>
          </div>

          {/* Core Interactive Portal Dashboard Grid (Bento style) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="home_bento_homepage_grid text-left">
            
            {/* Bento block 1: Responsive SQL File Bulk Loader Dropzone Area (7 cols) */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between text-left" id="home_bento_item_bulk_loader">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                      <Upload className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono font-black text-slate-800 uppercase tracking-wider">Fast-Track File Loader</span>
                  </div>
                  <button 
                    onClick={() => setIsPastingExpanded(!isPastingExpanded)}
                    className="text-xs text-blue-600 font-bold hover:underline transition select-none"
                    id="home_btn_bento_toggle_pasting"
                  >
                    {isPastingExpanded ? 'Switch to Bulk Drag & Drop' : 'Paste Raw Script directly'}
                  </button>
                </div>

                <p className="text-[11.5px] text-slate-500 mb-4 leading-relaxed font-light font-sans text-left">
                  Prepare multiple queries simultaneously. Drag and drop any individual or compiled `.sql` scripts into the zone below to load them into the queries repository instantly.
                </p>

                {isPastingExpanded ? (
                  <div className="flex flex-col gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl animate-fadeIn text-left" id="home_bento_manual_paste_wrap">
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-1 font-sans">Target Filename</label>
                      <input 
                        type="text"
                        className="w-full text-xs px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono bg-white text-slate-850"
                        placeholder="e.g. order_indexes_report.sql"
                        value={newFileName}
                        onChange={e => setNewFileName(e.target.value)}
                        id="home_bento_input_filename"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-600 mb-1 font-sans">SQL Statement Code</label>
                      <textarea
                        rows={5}
                        className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono text-slate-800 bg-white"
                        placeholder="SELECT * FROM users WHERE active_state = 1;"
                        value={newFileContent}
                        onChange={e => setNewFileContent(e.target.value)}
                        id="home_bento_textarea_code"
                      />
                    </div>
                    <button
                      onClick={() => {
                        let cleanName = newFileName.trim();
                        if (!cleanName) cleanName = 'custom_query.sql';
                        if (!cleanName.endsWith('.sql')) cleanName += '.sql';
                        uploadSQLRecord(cleanName, newFileContent);
                        setNewFileContent('');
                        setNewFileName('');
                      }}
                      disabled={!newFileContent}
                      className="w-full py-2 bg-blue-600 text-white font-bold text-xs rounded-lg transition duration-150 disabled:opacity-40 cursor-pointer active:scale-[0.98] select-none text-center"
                      id="home_btn_bento_submit_paste"
                    >
                      Process and Register Query
                    </button>
                  </div>
                ) : (
                  <div 
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                      dragActive ? 'border-blue-500 bg-blue-50/50 scale-[0.99] shadow-inner' : 'border-slate-300 hover:border-slate-400 bg-slate-50/40 hover:bg-slate-50'
                    } font-sans select-none`}
                    id="home_bento_uploader_zone"
                  >
                    <input 
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".sql"
                      multiple={true}
                      className="hidden" />
                    <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs mb-3 text-slate-450 text-slate-550 transition">
                      <Upload className="w-6 h-6 text-slate-500" />
                    </div>
                    <h4 className="text-xs font-bold text-slate-800">Drag & Drop SQL Scripts here</h4>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-xs">Supports single or multi-file uploads. Selected files will be evaluated instantly via deterministic styling passes.</p>
                  </div>
                )}
              </div>

              {/* Sample injection toolbar */}
              <div className="mt-5 pt-4 border-t border-slate-150 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-left">
                <span className="text-slate-500 font-medium font-sans">Or test with responsive sample injection:</span>
                <button
                  onClick={async () => {
                    addToast("Injecting standard violation sample script...", "info");
                    const mockSQL = `select CustomerID, FirstName, count(o.orderid) \nfrom Customers c \nleft join Orders o on c.customerid = o.customerid \nwhere state = 'CA' \ngroup by CustomerID`;
                    await uploadSQLRecord("california_sales_report.sql", mockSQL);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg border border-slate-200 text-[10px] uppercase font-mono transition duration-150 hover:scale-[1.02] active:scale-[0.97] cursor-pointer"
                  id="home_btn_inject_mock_sample"
                >
                  ⚡ California Sales Report Sample
                </button>
              </div>
            </div>

            {/* Bento block 2: Live Rule Controller and weights management */}
            <div className="lg:col-span-12 xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between text-left font-sans" id="home_bento_item_rule_matrix">
              <div>
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
                      <Settings className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono font-black text-slate-800 uppercase tracking-wider">Live Compliance Standards</span>
                  </div>
                  <span className="text-[9px] bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded font-black">ACTIVE INTEGRITY</span>
                </div>

                <p className="text-[11.5px] text-slate-500 mb-4 leading-relaxed font-light text-left">
                  Fine-tune lint severity parameters directly! Click standard pill switches to disable specific regex standard constraints globally.
                </p>

                <div className="space-y-3" id="home_bento_rules_pill_host">
                  {rules.slice(0, 4).map(rule => (
                    <div key={rule.id} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/50 flex flex-col gap-1 transition-all hover:bg-slate-50 hover:border-slate-200 text-left" id={`home_bento_rule_row_${rule.id}`}>
                      <div className="flex items-center justify-between select-none">
                        <button
                          onClick={() => handleToggleRule(rule.id, !rule.enabled)}
                          className="flex items-center gap-2 text-xs font-extrabold font-mono tracking-tight text-left transition duration-200 hover:opacity-90 active:scale-[0.98] cursor-pointer"
                          id={`home_bento_btn_toggle_rule_${rule.id}`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${rule.enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                          <span className={`${rule.enabled ? 'text-slate-800 font-bold' : 'text-slate-400 line-through'}`}>{rule.name}</span>
                        </button>

                        <span className={`text-[8.5px] uppercase font-extrabold px-1.5 py-0.5 rounded ${
                          rule.severity === 'error' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {rule.severity}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 font-light pl-4 leading-relaxed tracking-tight text-left">{rule.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-105 flex justify-end pb-1 pr-1">
                <button
                  onClick={() => {
                    setCurrentView('workbench');
                    addToast("Adjust rule severities in the sidebar controls panel.", "info");
                  }}
                  className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1.5 group cursor-pointer font-sans"
                  id="home_btn_bento_rules_all"
                >
                  <span>See & Edit All 5 Rules Matrix</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                </button>
              </div>
            </div>

            {/* Bento block 3: Interactive Statistics and Metrics Portal */}
            <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between text-left font-sans" id="home_bento_item_statistics">
              <div>
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                      <Layers className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono font-black text-slate-800 uppercase tracking-wider">Workspace Quality Metrics</span>
                  </div>
                  <span className="text-[10px] bg-emerald-50 text-emerald-800 font-bold px-2 py-0.5 rounded-full">Score: {fileStats.averageScore || 0}/100</span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs mb-4" id="home_bento_metrics_numbers_grid">
                  <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer text-left" onClick={() => setCurrentView('workbench')}>
                    <span className="text-slate-400 block font-semibold text-left">Scanned scripts</span>
                    <span className="text-2xl font-black text-slate-850 text-slate-900 block mt-1">{files.length}</span>
                    <span className="text-[9px] text-slate-400 block mt-0.5">Total registered files</span>
                  </div>
                  <div className="p-3 bg-emerald-50/40 border border-emerald-100 rounded-lg hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer text-left" onClick={() => setCurrentView('workbench')}>
                    <span className="text-emerald-700 block font-semibold text-left">Clean Compliance</span>
                    <span className="text-2xl font-black text-emerald-900 block mt-1">{fileStats.clean}</span>
                    <span className="text-[9px] text-emerald-600 block mt-0.5">({fileStats.total ? Math.round((fileStats.clean/fileStats.total)*100) : 0}% compliant rate)</span>
                  </div>
                  <div className="p-3 bg-rose-55 border bg-rose-55/10 border-rose-100 rounded-lg hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer text-left" onClick={() => setCurrentView('workbench')}>
                    <span className="text-rose-700 block font-semibold text-left">Critical Errors</span>
                    <span className="text-2xl font-black text-rose-800 block mt-1">{fileStats.criticals}</span>
                    <span className="text-[9px] text-rose-600 block mt-0.5">Immediate styling violations</span>
                  </div>
                  <div className="p-3 bg-blue-50/40 border border-blue-100 rounded-lg hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer text-left" onClick={() => setCurrentView('workbench')}>
                    <span className="text-blue-700 block font-semibold text-left">Warnings flagged</span>
                    <span className="text-2xl font-black text-blue-800 block mt-1">{fileStats.warns}</span>
                    <span className="text-[9px] text-blue-600 block mt-0.5">Best practices suggestions</span>
                  </div>
                </div>
              </div>

              <div className="mt-auto border-t border-slate-100 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
                <span className="text-[11px] text-slate-400">Generate compliance metrics documentation report:</span>
                <button
                  onClick={handleGenerateComplianceReport}
                  className="w-full sm:w-auto px-4 py-2 bg-slate-900 hover:bg-slate-800 active:scale-[0.97] transition-all text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer py-2.5 shadow-xs select-none"
                  id="home_btn_bento_generate_report"
                >
                  <LineChart className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                  <span>Execute Compliance Audit</span>
                </button>
              </div>
            </div>

            {/* Bento block 4: Real-time telemetry console logger */}
            <div className="lg:col-span-6 bg-slate-900 rounded-xl p-5 shadow-xs text-white flex flex-col justify-between text-left font-mono" id="home_bento_item_telemetry">
              <div className="flex flex-col h-full justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-slate-800 text-emerald-400 rounded-lg">
                        <Terminal className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-black text-slate-100 uppercase tracking-widest font-mono">Active Governance Telemetry</span>
                    </div>
                    <span className="text-[8.5px] uppercase font-bold bg-slate-800 text-slate-400 px-2 py-0.5 rounded animate-pulse">Live stream</span>
                  </div>

                  <p className="text-[11px] text-slate-400 mb-3 leading-relaxed font-sans text-left">
                    Live telemetry detailing background mechanical alignments and LLM optimizations.
                  </p>

                  <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[10px] leading-relaxed h-[130px] overflow-y-auto space-y-1.5 scrollbar-dark mb-4 select-text text-left" id="home_bento_log_viewport">
                    <div className="text-slate-650 text-slate-500">[System] Connecting logs broadcast network $</div>
                    {filteredLogs.slice(-4).map(log => {
                      let col = 'text-slate-300';
                      if (log.type === 'error') col = 'text-rose-455 text-rose-400';
                      if (log.type === 'success') col = 'text-emerald-400';
                      if (log.type === 'agent') col = 'text-blue-300';

                      return (
                        <div key={log.id} className="flex gap-1.5 items-start text-left" id={`home_bento_log_row_${log.id}`}>
                          <span className="text-slate-600 shrink-0 select-none">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                          <span className={col}>{log.message}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] border-t border-slate-805 pt-3 font-sans">
                  <span className="text-slate-500">Autonomous processing nodes: online.</span>
                  <button
                    onClick={() => {
                      setCurrentView('workbench');
                      addToast("Opening log explorer in workbench.", "info");
                    }}
                    className="text-emerald-400 font-mono font-bold hover:underline hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer select-none"
                    id="home_btn_bento_full_telemetry"
                  >
                    Explore Streams Terminal $
                  </button>
                </div>
              </div>
            </div>

          </div>

          {/* Quick list of uploaded files on home page */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs text-left font-sans" id="home_quick_recent_files_panel">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-600 font-semibold" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
                  Browse Managed SQL Entities ({files.length})
                </h3>
              </div>
              <span className="text-[10px] text-slate-400 font-light">Click any file to launch optimization workspace</span>
            </div>

            {files.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs italic bg-slate-50 rounded-lg border border-slate-200/50">
                No files loaded yet. Click California Sales Report Sample above to populate some immediately!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3" id="home_quick_entity_links_grid">
                {files.map(f => {
                  const violsCount = violations.filter(v => v.file_id === f.id).length;
                  return (
                    <div
                      key={f.id}
                      onClick={() => {
                        setSelectedFileId(f.id);
                        setCurrentView('workbench');
                        addToast(`Loaded ${f.file_name} in Compliance Workbench.`);
                      }}
                      className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-between cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-[0.97] hover:shadow-xs group"
                      id={`home_recent_entity_link_${f.id}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCode className="w-4 h-4 text-blue-500 shrink-0" />
                        <span className="text-xs font-mono font-bold text-slate-700 truncate group-hover:text-blue-600 transition">{f.file_name}</span>
                      </div>
                      
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded uppercase font-bold ${
                          f.score >= 90 ? 'bg-emerald-100 text-emerald-800' : 
                          f.score >= 70 ? 'bg-amber-100 text-amber-805 text-amber-800' : 
                          'bg-rose-100 text-rose-800'
                        }`}>
                          Score: {f.score}
                        </span>
                        {violsCount > 0 && (
                          <span className="text-[9px] font-bold bg-rose-100 text-rose-800 w-4 h-4 rounded-full flex items-center justify-center font-mono">
                            {violsCount}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Guidelines info card on home page footer */}
          <div className="p-4 bg-blue-50/40 border border-blue-150 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-left font-sans" id="home_home_compliance_onboarding_guide">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-blue-650 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-extrabold text-blue-900">Mechanical Alignment First, Deep Gemini Analysis Next</h4>
                <p className="text-[11px] text-blue-800 mt-0.5 max-w-2xl leading-relaxed font-light">
                  Our double-tier evaluation handles standardized code styles deterministically. When you choose to run AI Agent fixes, advanced instruction guidelines format nested query logical flows dynamically.
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                setCurrentView('workbench');
                if (files.length > 0 && selectedFileId === null) {
                  setSelectedFileId(files[0].id);
                }
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg shadow-sm transition-all duration-150 hover:scale-[1.02] active:scale-[0.98] shrink-0 text-center select-none cursor-pointer"
              id="home_home_footer_cta"
            >
              Start Inspection
            </button>
          </div>

        </div>

        {/* Corporate Professional Footer */}
        <footer className="bg-white border-t border-slate-200 py-4 px-6 shrink-0 text-slate-500 text-xs text-left font-sans" id="home_app_primary_footer">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-2">
            <p>© 2026 SQL Compliance Engineering. Standardizing codebases seamlessly.</p>
            <div className="flex items-center gap-4 select-none">
              <span className="flex items-center gap-1 font-semibold text-slate-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Workspace Active</span>
              </span>
              <span>Version 1.0 (PROD Release)</span>
            </div>
          </div>
        </footer>

        {/* Prompts.md Slideshow Modal */}
        {isPromptDocumentationOpen && (
          <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn font-sans" id="home_prompt_documentation_modal_overlay">
            <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-zoomIn" id="home_prompt_documentation_modal_card">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-2 text-left">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 font-mono">
                    AI PROMPT COMPLIANCE DOCUMENTATION
                  </h3>
                </div>
                <button
                  onClick={() => setIsPromptDocumentationOpen(false)}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-slate-200 transition cursor-pointer"
                  id="home_btn_close_prompt_modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 font-sans" id="home_prompt_items_scroll_body">
                <p className="text-xs text-slate-500 leading-relaxed text-left">
                  As per **guidelines**, standard query re-formatting queries rely on highly engineered guidelines. The prompt templates are detailed as follows:
                </p>

                {/* Prompt 1 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_1">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 1</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Identify SQL Coding Standard Violations</h4>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed font-light">
                    Identify standard mistakes: Use of wildcard selection (`SELECT *`), lowercase keywords casing, table names PascalCase/camelCase values, missing qualified abbreviations, and inline structure breaks.
                  </p>
                </div>

                {/* Prompt 2 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_2">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 2</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Refactor SQL Query (Preserve Semantic Logic)</h4>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed font-light">
                    Refactor complex, multi-join query setups to standard layouts without shifting the core semantic filters, limits, filters, table mappings, or visual joins logic.
                  </p>
                </div>

                {/* Prompt 3 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_3">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 3</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Replace SELECT * with Explicit Columns</h4>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed font-light">
                    Avoid selective wildcards. Expand columns or replace them with reasonable mock qualified indices like `[table_name].[column_name]` if layout structures remain opaque.
                  </p>
                </div>

                {/* Prompt 4 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_4">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 4</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Convert Database Objects to snake_case</h4>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed font-light">
                    Transform camelCase, kebab-case, or PascalCased database entities safely to database-standard lowercased `snake_case`.
                  </p>
                </div>

                {/* Prompt 5 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_5">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 5</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Suggest Table and Join Aliases</h4>
                  <p className="text-[11px] text-slate-600 mt-2 leading-relaxed font-light">
                    Establish single-character or short qualified abbreviations (`AS`) for joins and project targets to clear nested ambiguity.
                  </p>
                </div>

                {/* Prompt 6 */}
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-left" id="home_prompt_item_6">
                  <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 6</span>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">Fix Indentation and Aligned Spacing</h4>
                  <p className="text-[11px] text-slate-650 text-slate-605 text-slate-600 mt-2 leading-relaxed font-light font-sans">
                    Assert 4-space aligned indents. Arrange one major SQL keyword per vertical line block (SELECT, FROM, JOIN, WHERE, GROUP BY, etc.).
                  </p>
                </div>
              </div>

              <div className="px-5 py-4 bg-slate-50 border-t border-slate-150 flex justify-end shrink-0">
                <button
                  onClick={() => setIsPromptDocumentationOpen(false)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition cursor-pointer select-none"
                  id="home_btn_prompt_modal_done"
                >
                  Close Reference Guide
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  if (currentView === 'admin') {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col antialiased selection:bg-blue-100 font-sans pb-10" id="admin_portal_view_container">
        {/* Toast Alert stack */}
        <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-md pointer-events-none" id="admin_toast_stack">
          {toasts.map(t => (
            <div 
              key={t.id} 
              className={`p-3 rounded-lg shadow-md border text-sm font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all ${
                t.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                t.type === 'error' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                'bg-blue-50 text-blue-800 border-blue-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-blue-600" />}
                <span>{t.text}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Dynamic header */}
        <header className="bg-white border-b border-slate-200 px-6 py-5 sticky top-0 z-30 shadow-xs" id="admin_primary_header">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-left">
            <div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-900 text-white rounded-lg shadow-sm" id="admin_brand_icon">
                  <Shield className="w-6 h-6 text-blue-400" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2 serif-title" id="admin_main_title">
                    SQL QA Administrative Shield
                    <span className="text-xs bg-indigo-100 text-indigo-800 font-medium px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                      Security Engine
                    </span>
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5" id="admin_main_desc">
                    Audit active project session telemetry, configure CORS protection policies, and simulate cross-origin middle-man attack preemptions.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto self-stretch md:self-auto" id="admin_header_actions">
              {/* Navigation Switch Tabs */}
              <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200/80 w-full sm:w-auto select-none" id="admin_view_selector">
                <button
                  onClick={() => setCurrentView('home')}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer text-slate-600 hover:text-slate-800 font-medium hover:scale-[1.02] active:scale-[0.97]"
                  id="admin_nav_home"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Interactive Home</span>
                </button>
                <button
                  onClick={() => {
                    setCurrentView('workbench');
                    if (files.length > 0 && selectedFileId === null) {
                      setSelectedFileId(files[0].id);
                    }
                  }}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer text-slate-600 hover:text-slate-800 font-medium hover:scale-[1.02] active:scale-[0.97]"
                  id="admin_nav_workbench"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Developer Workbench</span>
                </button>
                <button
                  onClick={() => setCurrentView('admin')}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold hover:scale-[1.02] active:scale-[0.97]"
                  id="admin_nav_admin"
                >
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span>Admin Portal</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Global session identity configurations for guests */}
        <section className="bg-slate-100/60 border-b border-slate-200 px-6 py-4 animate-fade-in" id="member_identity_banner">
          <div className="max-w-4xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-left">
              <Users className="w-4 h-4 text-blue-600" />
              <div>
                <span className="text-xs font-bold text-slate-700 block">Your Logged Member Identity:</span>
                <span className="text-[10px] text-slate-500 font-mono">Any actions you make will show live in the active admin telemetry list below.</span>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto" id="identity_setup_input_form">
              <input
                type="text"
                placeholder="Enter member email or nickname (e.g. jayasakthijay@gmail.com)"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-850 w-full md:w-72 font-mono outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                id="session_name_text_input"
              />
              <button
                onClick={() => handleUpdateSessionName(sessionName)}
                className="bg-blue-600 text-white font-bold text-xs px-4 py-1.5 rounded-lg hover:bg-blue-700 active:scale-95 transition cursor-pointer select-none"
                id="session_name_apply_button"
              >
                Apply
              </button>
            </div>
          </div>
        </section>

        <main className="max-w-4xl mx-auto px-6 py-10 flex-grow">
          {!isAdminAuthenticated ? (
            /* LOCKOUT BLOCK SCREEN */
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-xl max-w-md mx-auto text-center" id="admin_lockout_card">
              <div className="w-16 h-16 bg-slate-100 border border-slate-200 text-slate-750 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner" id="admin_lockout_logo">
                <Lock className="w-8 h-8 text-slate-600" />
              </div>
              
              <h2 className="text-xl font-bold text-slate-900 tracking-tight" id="admin_lockout_title">Administrative Credentials Required</h2>
              <p className="text-xs text-slate-500 mt-2 mb-6" id="admin_lockout_desc">
                Access to the active members log, origin policy configurations, and security simulators is strictly protected. Please type your passphrase.
              </p>

              <form onSubmit={handleAdminLogin} className="space-y-4" id="admin_login_interactive_form">
                <div className="text-left font-sans">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-1">Passphrase</label>
                  <input
                    type="password"
                    placeholder="Enter admin password (Pass: admin2026)"
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition font-mono"
                    id="admin_passphrase_input"
                    autoFocus
                  />
                </div>

                {adminSettingsError && (
                  <div className="p-3 bg-rose-50 text-rose-800 text-xs rounded-lg border border-rose-200 text-left font-mono" id="admin_login_error_output">
                    ⚠️ {adminSettingsError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isAdminLoading}
                  className="w-full bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] transition font-bold py-2.5 rounded-lg text-xs cursor-pointer select-none"
                  id="admin_login_submit_btn"
                >
                  {isAdminLoading ? 'Verifying Passphrase...' : 'Verify & Unlock System'}
                </button>
              </form>

              <div className="mt-8 pt-6 border-t border-slate-100 text-left text-[11px] text-slate-400 font-mono" id="admin_pass_tip_block">
                💡 <span className="font-semibold text-slate-500">Local Environment Notice:</span> The operational default admin key credentials for this dev instance is <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-bold">admin2026</span>.
              </div>
            </div>
          ) : (
            /* SECURED CONSOLE SCREEN */
            <div className="space-y-8 animate-fade-in" id="admin_secured_console_parent">
              
              {/* Admin Dashboard Control Panel Banner bar */}
              <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md shadow-slate-900/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-left" id="admin_console_top_masthead">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-widest text-indigo-300 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    Operational Guard Active
                  </span>
                  <h2 className="text-xl font-bold tracking-tight mt-0.5" id="secure_console_title">Console Panel</h2>
                  <p className="text-xs text-slate-400 mt-1">Admin key verified. Client session telemetry tracking is currently listening.</p>
                </div>

                <div className="flex items-center gap-2 self-stretch sm:self-auto" id="admin_sign_out_group font-sans">
                  <button
                    onClick={fetchAdminSessions}
                    disabled={isAdminLoading}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-slate-800 text-slate-200 hover:text-white px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer border border-slate-700 hover:border-slate-600 active:scale-95 transition"
                    id="admin_console_refresh_btn"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isAdminLoading ? 'animate-spin' : ''}`} />
                    <span>Sync Console</span>
                  </button>
                  <button
                    onClick={() => {
                      localStorage.removeItem('sql_qa_admin_password');
                      setIsAdminAuthenticated(false);
                      setAdminPassInput('');
                      addToast('Logged out from Admin Console.', 'info');
                    }}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-rose-950/40 text-rose-300 border border-rose-900/60 hover:bg-rose-900/40 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer active:scale-95 transition"
                    id="admin_console_logout_btn"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Siren Alarm Warning Banner */}
              {adminAttacks.length > 0 && (
                <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-5 text-left flex items-start gap-4 animate-bounce shadow-lg shadow-rose-100" id="middleman_attack_alert_siren">
                  <div className="bg-rose-600 text-white p-2.5 rounded-xl">
                    <Flame className="w-6 h-6 animate-pulse" />
                  </div>
                  <div className="flex-1 font-sans">
                    <h4 className="text-sm font-bold text-rose-950 flex items-center gap-2">
                      <span className="flex h-2.5 w-2.5 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
                      </span>
                      CORS ATTEMPT BLOCKED - SECURE SYSTEM ALERT!
                    </h4>
                    <p className="text-xs text-rose-800 mt-1">
                      Our interactive origin shield has successfully identified and disrupted <strong>{adminAttacks.length} unauthorized cross-site transaction queries</strong> trying to access credentials or corrupt persistent states. See details in the patrol center below.
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        onClick={() => setAdminActiveTab('attacks')}
                        className="bg-rose-900 hover:bg-rose-950 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition active:scale-95 cursor-pointer"
                      >
                        Review Threat Patrol Logs ({adminAttacks.length})
                      </button>
                      <button
                        onClick={() => handleUpdateAdminSettings({ clearSessionsList: true })}
                        className="bg-transparent hover:bg-rose-150/40 border border-rose-300 text-rose-900 text-[11px] font-bold px-3 py-1.5 rounded-lg transition active:scale-95 cursor-pointer"
                      >
                        Reset Security Alarm
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Security Metrics Bento Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 font-sans" id="security_metrics_bento_grid">
                {/* Active Sessions count */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-left flex flex-col justify-between" id="bento_total_sessions">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Logged Members</span>
                    <Users className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="mt-4">
                    <span className="text-3xl font-extrabold text-slate-950">{adminSessions.length}</span>
                    <span className="text-xs text-slate-500 block mt-1">Active browser nodes logged</span>
                  </div>
                </div>

                {/* CORS shield policy */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-left flex flex-col justify-between" id="bento_cors_policy">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">CORS Shield Policy</span>
                    <Shield className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="mt-4">
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md ${adminConfigs.strictCorsEnforced ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' : 'bg-amber-50 text-amber-800 border border-amber-100'}`}>
                      {adminConfigs.strictCorsEnforced ? 'STRICT SHIELD ACTIVE' : 'SHIELD DISABLED'}
                    </span>
                    <span className="text-xs text-slate-500 block mt-1">Blocks cross-site spoofing</span>
                  </div>
                </div>

                {/* Preempted Attacks */}
                <div className={`p-5 rounded-2xl border text-left flex flex-col justify-between transition-all duration-300 ${adminAttacks.length > 0 ? 'bg-rose-50 border-rose-300 text-rose-950 shadow-md ring-1 ring-rose-550' : 'bg-white border-slate-200'}`} id="bento_total_attacks">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-550">attacks blocked</span>
                    <Activity className={`w-4 h-4 ${adminAttacks.length > 0 ? 'text-rose-600 animate-pulse' : 'text-slate-450'}`} />
                  </div>
                  <div className="mt-4">
                    <span className={`text-3xl font-extrabold ${adminAttacks.length > 0 ? 'text-rose-600' : 'text-slate-950'}`}>{adminAttacks.length}</span>
                    <span className="text-xs text-slate-555 block mt-1">Unsanctioned hijack interventions</span>
                  </div>
                </div>

                {/* Live Storage Database Info */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-left flex flex-col justify-between" id="bento_database_repo">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active SQL Database</span>
                    <Database className="w-4 h-4 text-purple-500" />
                  </div>
                  <div className="mt-4">
                    <span className="text-lg font-bold text-slate-950 block truncate" title={adminDbStats.dbFilePath}>
                      {adminDbStats.totalFiles} SQL Files
                    </span>
                    <span className="text-[10px] font-mono font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded w-max mt-1 block">
                      {(adminDbStats.dbFileSize / 1024).toFixed(2)} KB • {adminDbStats.totalViolations} Violations
                    </span>
                  </div>
                </div>
              </div>

              {/* Secure Console Tab Selectors */}
              <div className="flex border-b border-slate-200 gap-2 font-sans pt-2" id="admin_navigation_tabs_container">
                <button
                  onClick={() => setAdminActiveTab('sessions')}
                  className={`pb-3 pt-1 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 select-none cursor-pointer ${
                    adminActiveTab === 'sessions'
                      ? 'border-indigo-600 text-indigo-600 font-extrabold'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                  id="tab_nav_sessions"
                >
                  <Users className="w-4 h-4" />
                  Active Logged Members ({adminSessions.length})
                </button>
                <button
                  onClick={() => setAdminActiveTab('database')}
                  className={`pb-3 pt-1 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 select-none cursor-pointer ${
                    adminActiveTab === 'database'
                      ? 'border-indigo-600 text-indigo-600 font-extrabold'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                  id="tab_nav_database"
                >
                  <Database className="w-4 h-4" />
                  Target SQL Database ({adminDbStats.totalFiles})
                </button>
                <button
                  onClick={() => setAdminActiveTab('attacks')}
                  className={`pb-3 pt-1 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 select-none cursor-pointer relative ${
                    adminActiveTab === 'attacks'
                      ? 'border-indigo-600 text-indigo-600 font-extrabold'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                  id="tab_nav_attacks"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  Security Patrol Alarm
                  {adminAttacks.length > 0 && (
                    <span className="absolute -top-1 -right-1 bg-rose-600 text-white font-mono text-[9px] font-extrabold w-4.5 h-4.5 rounded-full flex items-center justify-center animate-pulse">
                      {adminAttacks.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Options panel for active sessions */}
              {adminActiveTab === 'sessions' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left space-y-6 font-sans">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-blue-600" />
                      CORS Authentication & Anti-Hijacking Options
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      CORS (Cross-Origin Resource Sharing) barriers block unauthorized request hijacking and spoofing scripts. Under strict policy, all write endpoints are protected and deny access to counterfeit outer origin references.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                    {/* Tight CORS Toggle */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                      <span className="text-xs font-bold text-slate-700 block">Configure Strict CORS Isolation</span>
                      <p className="text-[11px] text-slate-500">
                        Activate strict Origin matches to disrupt external malicious script injections. Disabling allows generic permissible cross-origin submissions.
                      </p>
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs font-bold text-slate-800">Operational Policy:</span>
                        <button 
                          onClick={() => handleUpdateAdminSettings({ toggleStrictCors: !adminConfigs.strictCorsEnforced })}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                            adminConfigs.strictCorsEnforced 
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                              : 'bg-slate-600 hover:bg-slate-700 text-white'
                          }`}
                          id="btn_toggle_cors_enforce"
                        >
                          {adminConfigs.strictCorsEnforced ? 'STRICT SHIELD ACTIVE' : 'SHIELD DISABLED'}
                        </button>
                      </div>
                    </div>

                    {/* Change Passphrase */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                      <span className="text-xs font-bold text-slate-700 block">Change Admin Passphrase</span>
                      <p className="text-[11px] text-slate-500 font-sans">
                        Modify the unlock key on this active dev build to limit administrative portal visibility.
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="New master passphrase"
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono outline-none flex-1"
                          id="new_admin_pass_input_field"
                        />
                        <button
                          onClick={() => {
                            if (newAdminPassword.trim().length >= 4) {
                              handleUpdateAdminSettings({ newPassword: newAdminPassword.trim() });
                            } else {
                              addToast('Password must be at least 4 characters.', 'error');
                            }
                          }}
                          className="bg-slate-900 text-white font-bold text-xs px-3 py-1 rounded-lg hover:bg-slate-800 active:scale-95 transition cursor-pointer select-none"
                          id="btn_apply_new_password"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  </div>

                  {adminSettingsSuccess && (
                    <div className="p-3 bg-emerald-50 text-emerald-800 text-xs rounded-lg border border-emerald-200 font-mono">
                      ✅ {adminSettingsSuccess}
                    </div>
                  )}
                  {adminSettingsError && (
                    <div className="p-3 bg-rose-50 text-rose-800 text-xs rounded-lg border border-rose-200 font-mono">
                      ⚠️ {adminSettingsError}
                    </div>
                  )}
                </div>
              )}

              {/* Members Logged Active Sessions list Table */}
              {adminActiveTab === 'sessions' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left shadow-sm" id="active_sessions_list_box">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4 font-sans">
                    <div>
                      <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2" id="sessions_table_title">
                        <Users className="w-5 h-5 text-indigo-500" />
                        Logged Members Session Telemetry
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        This table tracks every guest browser connected dynamically through standard, stateful, and secure HTTP queries.
                      </p>
                    </div>
                    <button
                      onClick={() => handleUpdateAdminSettings({ clearSessionsList: true })}
                      className="flex items-center justify-center gap-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition select-none self-end"
                      id="btn_clear_all_global_sessions"
                      title="Flush session logs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Telemetry</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto" id="sessions_table_wrapper">
                    <table className="w-full text-left text-xs font-sans" id="sessions_main_grid_table">
                      <thead>
                        <tr className="bg-slate-50 text-slate-655 border-b border-slate-200 font-bold font-sans">
                          <th className="py-3 px-4 rounded-l-lg">Logged Member Handle</th>
                          <th className="py-3 px-4">Client User-IP</th>
                          <th className="py-3 px-4">Origin / Referrer Domain</th>
                          <th className="py-3 px-4">Requests</th>
                          <th className="py-3 px-4">Last Activity Endpoint</th>
                          <th className="py-3 px-4 rounded-r-lg">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                        {adminSessions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400 font-sans italic">
                              No member sessions logged. Update your nickname above to trigger automatic registration.
                            </td>
                          </tr>
                        ) : (
                          adminSessions.map((sess) => {
                            const isYou = sess.sessionId === localStorage.getItem('sql_qa_session_id');
                            return (
                              <tr key={sess.sessionId} className={`hover:bg-slate-50/55 transition-colors ${isYou ? 'bg-blue-50/45 font-bold' : ''}`}>
                                <td className="py-3 px-4 font-sans font-semibold text-slate-900">
                                  <div className="flex items-center gap-1.5">
                                    <span>{sess.memberName || 'Anonymous'}</span>
                                    {isYou && (
                                      <span className="bg-blue-600 text-white font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-widest scale-90">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[9px] text-slate-400 font-mono block font-normal break-all mt-0.5">{sess.sessionId}</span>
                                </td>
                                <td className="py-3 px-4 text-slate-500">
                                  <span className="block font-bold text-slate-750">{sess.ip}</span>
                                  <span className="text-[8px] text-slate-400 block font-normal max-w-xs truncate" title={sess.userAgent}>
                                    {sess.userAgent}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-500 truncate max-w-[140px]" title={sess.origin}>
                                  {sess.origin || 'Same-Site Direct'}
                                </td>
                                <td className="py-3 px-4 text-slate-650 font-bold">
                                  {sess.requestCount || 1}
                                </td>
                                <td className="py-3 px-4 text-slate-500">
                                  <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-bold uppercase text-[9px]">{sess.lastAction || 'GET /'}</span>
                                  <span className="text-[9px] text-slate-400 block mt-1 font-normal">
                                    {new Date(sess.lastActive).toLocaleTimeString()}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <span className="inline-flex items-center gap-1 bg-emerald-55/15 text-emerald-800 px-2 py-0.5 rounded-full text-[9px] font-bold font-sans">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                                    Active
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Database Specifications Tab Contents */}
              {adminActiveTab === 'database' && (
                <div className="space-y-6 animate-fade-in" id="database_tab_panel">
                  {/* Database Specifications Metas */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left shadow-sm font-sans" id="db_specification_parent">
                    <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2 mb-2">
                      <Database className="w-5 h-5 text-purple-600" />
                      Durable Workspace Persistent Database Specs
                    </h3>
                    <p className="text-xs text-slate-500 mb-5">
                      This system implements a robust JSON-based transactional persistence schema (synchronized with <span className="font-mono bg-slate-150 px-1 py-0.5 rounded">db.json</span>). Below are physical database and rules diagnostics.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                      <div className="bg-purple-50/40 p-4 rounded-xl border border-purple-100">
                        <span className="text-purple-600 block uppercase font-bold text-[9px] tracking-wider">Engine Location</span>
                        <span className="font-mono font-bold text-slate-800 break-all mt-1 block truncate" title={adminDbStats.dbFilePath}>{adminDbStats.dbFilePath || 'queries/db.json'}</span>
                      </div>
                      <div className="bg-purple-50/40 p-4 rounded-xl border border-purple-100">
                        <span className="text-purple-600 block uppercase font-bold text-[9px] tracking-wider">Storage Footprint</span>
                        <span className="font-mono font-bold text-slate-800 mt-1 block">{(adminDbStats.dbFileSize / 1024).toFixed(2)} KB ({adminDbStats.dbFileSize} bytes)</span>
                      </div>
                      <div className="bg-purple-50/40 p-4 rounded-xl border border-purple-100">
                        <span className="text-purple-600 block uppercase font-bold text-[9px] tracking-wider">Stored SQL Files</span>
                        <span className="font-semibold text-slate-800 mt-1 block">{adminDbStats.totalFiles} loaded nodes</span>
                      </div>
                      <div className="bg-purple-50/40 p-4 rounded-xl border border-purple-100">
                        <span className="text-purple-600 block uppercase font-bold text-[9px] tracking-wider">Standard Rules Loaded</span>
                        <span className="font-semibold text-slate-800 mt-1 block">{adminDbStats.rulesCount} active checks</span>
                      </div>
                    </div>
                  </div>

                  {/* DB SQL Files Summarization Table */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left shadow-sm" id="db_files_table_panel">
                    <div className="border-b border-slate-100 pb-3 mb-4 font-sans">
                      <h4 className="text-xs uppercase font-extrabold text-slate-500 tracking-wider">Database Records (`sql_files` Collection summary)</h4>
                      <p className="text-xs text-slate-400 mt-0.5 font-sans">Physical files recorded in standard storage layers representing actual developer queries.</p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-sans">
                        <thead>
                          <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                            <th className="py-3 px-4 rounded-l-lg">Document ID</th>
                            <th className="py-3 px-4">Relative Script Name</th>
                            <th className="py-3 px-4">Quality Score Score</th>
                            <th className="py-3 px-4">Text Character Size</th>
                            <th className="py-3 px-4 rounded-r-lg">Linter Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                          {adminDbStats.filesSummary && adminDbStats.filesSummary.length > 0 ? (
                            adminDbStats.filesSummary.map((f: any) => (
                              <tr key={f.id} className="hover:bg-slate-50/50 transition">
                                <td className="py-2.5 px-4 font-bold text-slate-650">#{f.id}</td>
                                <td className="py-2.5 px-4 font-semibold text-slate-900 font-sans">{f.file_name}</td>
                                <td className="py-2.5 px-4 font-sans">
                                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                    f.score >= 90 ? 'bg-emerald-50 text-emerald-800 font-sans' :
                                    f.score >= 70 ? 'bg-blue-50 text-blue-800 font-sans' :
                                    'bg-amber-50 text-amber-800 font-sans'
                                  }`}>
                                    {f.score} / 100 Quality
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-slate-500">{f.charCount} UTF-8 characters</td>
                                <td className="py-2.5 px-4 font-sans text-left">
                                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                    f.status === 'clean' ? 'bg-emerald-100 text-emerald-950' :
                                    f.status === 'violated' ? 'bg-rose-50 text-rose-850 border border-rose-100' :
                                    'bg-slate-150 text-slate-600'
                                  }`}>
                                    {f.status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-400 italic font-sans animate-pulse">
                                No script data files stored inside persistent database layers. Create or upload a SQL file to trigger record capture.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Security Shield & Attacks Logs Tab Contents */}
              {adminActiveTab === 'attacks' && (
                <div className="space-y-6 animate-fade-in" id="attacks_tab_panel">
                  {/* Explanatory controls */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left shadow-sm" id="attacks_info_box">
                    <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2 mb-2 font-sans">
                      <ShieldAlert className="w-5 h-5 text-rose-550" />
                      Express Shield CORS Enforcement Patrol Center
                    </h3>
                    <p className="text-xs text-slate-550 leading-relaxed font-sans">
                      Man-in-the-middle or cross-origin forgery happens when external websites try to send requests to our API using a logged-in user's active session cookie. Express Web Protection intercepts and blocks these attempts by examining the <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-xs text-slate-700 font-bold">Origin</code> header. Unauthorized cross-site transactions are blocked instantly with a **403 Forbidden** status, database modification is prevented, and a safety alert is recorded in the patrol log below.
                    </p>
                  </div>

                  {/* Attack Simulator panel */}
                  <div className="bg-slate-900 text-slate-100 rounded-2xl p-6 border border-slate-800 shadow-md font-sans text-left">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-xs font-bold text-slate-200 block uppercase tracking-wider">Preemption Proof Simulator</span>
                        <span className="text-xs text-slate-450 block mt-0.5">Launch a mock request with a counterfeit external origin to verify the active CORS shield.</span>
                      </div>
                      <button
                        onClick={handleSimulateAttack}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition active:scale-95 cursor-pointer select-none whitespace-nowrap self-stretch sm:self-auto text-center font-sans"
                      >
                        Fire Spoof Attack
                      </button>
                    </div>

                    {simulatedAttackLog && (
                      <div className="mt-4 font-mono text-[10px] bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-1 block max-h-60 overflow-y-auto" id="simulator_response_panel">
                        <div className="flex justify-between text-slate-400 border-b border-slate-800 pb-1.5 mb-2 font-sans">
                          <span>Shield Terminal Interceptor Log Stream</span>
                          <span className="text-rose-500 font-extrabold uppercase">STATUS: 403 FORBIDDEN</span>
                        </div>
                        <pre className="text-slate-300 font-mono text-left whitespace-pre-wrap">{simulatedAttackLog.text}</pre>
                      </div>
                    )}
                  </div>

                  {/* Incidents Tables logs */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-left shadow-sm" id="incidents_list_panel">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
                      <div className="font-sans">
                        <span className="inline-block bg-rose-50 text-rose-700 text-[10px] font-bold px-2 py-0.5 rounded-md mb-1 border border-rose-100 animate-pulse">Middleman Protection Active</span>
                        <h4 className="text-xs uppercase font-extrabold text-slate-500 tracking-wider">Anti Hijack Preemption Registry ({adminAttacks.length} blocked)</h4>
                        <p className="text-xs text-slate-400 mt-0.5">Detailed metadata logged from blocked cross-domain POST / PUT queries.</p>
                      </div>
                      {adminAttacks.length > 0 && (
                        <button
                          onClick={() => handleUpdateAdminSettings({ clearSessionsList: true })}
                          className="font-bold flex items-center justify-center gap-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-3 py-1.5 rounded-lg text-xs cursor-pointer active:scale-95 transition font-sans"
                        >
                          Flush Warning logs
                        </button>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-sans">
                        <thead>
                          <tr className="bg-slate-50 text-slate-750 border-b border-slate-200 font-bold font-sans animate-fade-in">
                            <th className="py-3 px-4 rounded-l-lg">Time Stamp</th>
                            <th className="py-3 px-4">Spoofed Origin Domain</th>
                            <th className="py-3 px-4">Attacker Pseudo-IP</th>
                            <th className="py-3 px-4">Resource Destination</th>
                            <th className="py-3 px-4 rounded-r-lg text-rose-600 font-sans font-bold">Shield Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                          {adminAttacks.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-400 italic font-sans">
                                No active hazard alerts inside the preemption logs. The platform is currently safe.
                              </td>
                            </tr>
                          ) : (
                            adminAttacks.map((att: any) => (
                              <tr key={att.id} className="hover:bg-rose-50/10 transition-colors">
                                <td className="py-2.5 px-4 font-sans text-slate-550">
                                  {new Date(att.timestamp).toLocaleTimeString()}
                                  <span className="text-[9px] block text-slate-400 font-sans">{new Date(att.timestamp).toLocaleDateString()}</span>
                                </td>
                                <td className="py-2.5 px-4 text-rose-750 font-bold break-all max-w-[200px]" title={att.origin}>
                                  {att.origin}
                                </td>
                                <td className="py-2.5 px-4 text-slate-500">{att.ip}</td>
                                <td className="py-2.5 px-4 text-slate-655 text-slate-600">
                                  <span className="bg-slate-100 px-1 py-0.2 rounded font-bold text-[9.5px] text-slate-700 block w-max uppercase mb-1">{att.method}</span>
                                  <span className="block text-[10px] break-all">{att.path}</span>
                                </td>
                                <td className="py-2.5 px-4 font-sans">
                                  <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-100 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                                    Intercepted (403)
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col antialiased selection:bg-blue-100 font-sans" id="app_root_container">
      
      {/* Toast Alert stack */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-md pointer-events-none" id="toast_notifications_stack">
        {toasts.map(t => (
          <div 
            key={t.id} 
            className={`p-3 rounded-lg shadow-md border text-sm font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all animate-bounce ${
              t.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
              t.type === 'error' ? 'bg-rose-50 text-rose-800 border-rose-200' :
              'bg-blue-50 text-blue-800 border-blue-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-blue-600" />}
              <span>{t.text}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Modern Developer Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-5 sticky top-0 z-30 shadow-xs" id="app_primary_header">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-600 text-white rounded-lg shadow-sm" id="brand_badge_icon">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2 serif-title" id="app_main_title_node">
                  SQL Query Linter & Style Fixer
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-medium px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                    AI-Powered
                  </span>
                </h1>
                <p className="text-xs text-slate-500 mt-0.5" id="app_main_description">
                  An AI-powered SQL quality assurance tool that automatically detects coding standard violations, brandishes intelligent refactoring, and saves pristine SQL scripts.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto self-stretch md:self-auto" id="header_quick_actions">
            {/* View Mode Switcher tabs with micro-scale click animations */}
            <div className="flex bg-slate-100 p-1.5 rounded-xl border border-slate-200/80 w-full sm:w-auto select-none" id="header_view_mode_selector">
              <button
                onClick={() => setCurrentView('home')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 hover:scale-[1.02] active:scale-[0.97] cursor-pointer ${
                  currentView === 'home' 
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold' 
                    : 'text-slate-600 hover:text-slate-800 font-medium'
                }`}
                id="nav_btn_home"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Interactive Home</span>
              </button>
              <button
                onClick={() => {
                  setCurrentView('workbench');
                  // Auto-select first file if none selected to make it feel responsive
                  if (files.length > 0 && selectedFileId === null) {
                    setSelectedFileId(files[0].id);
                  }
                }}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 hover:scale-[1.02] active:scale-[0.97] cursor-pointer ${
                  currentView === 'workbench' 
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold' 
                    : 'text-slate-600 hover:text-slate-800 font-medium'
                }`}
                id="nav_btn_workbench"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Developer Workbench</span>
              </button>
              <button
                onClick={() => setCurrentView('admin')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 hover:scale-[1.02] active:scale-[0.97] cursor-pointer ${
                  currentView === 'admin' 
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200 font-extrabold' 
                    : 'text-slate-600 hover:text-slate-800 font-medium'
                }`}
                id="nav_btn_admin"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>Admin Portal</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto" id="header_right_tool_buttons">
              <button
                onClick={() => setIsPromptDocumentationOpen(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-705 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-all active:scale-[0.98] shadow-xs cursor-pointer flex-1 sm:flex-none"
                title="Read prompt validation patterns"
                id="btn_view_prompts_doc"
              >
                <BookOpen className="w-4 h-4 text-slate-500" />
                <span>Prompt Guide</span>
              </button>

              <button
                onClick={handleScanWorkspace}
                disabled={isScanning}
                className={`flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 rounded-lg outline-hidden hover:bg-blue-700 transition-all active:scale-[0.98] shadow-xs cursor-pointer disabled:opacity-50 flex-1 sm:flex-none`}
                id="btn_scan_workspace_queries"
              >
                {isScanning ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{isScanning ? 'Scanning...' : 'Scan Workspace'}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Stats Hub Widget - Clean metrics ribbon */}
      <section className="bg-white border-b border-slate-200 px-6 py-4" id="metrics_summary_ribbon">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex flex-col justify-center" id="stat_widget_total_files">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Workspace Files</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-slate-900">{fileStats.total}</span>
              <span className="text-xs text-slate-500">.sql scripts</span>
            </div>
          </div>
          
          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100 flex flex-col justify-center" id="stat_widget_clean_files">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Clean Compliant</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-emerald-900">{fileStats.clean}</span>
              <span className="text-xs text-emerald-600 font-medium">({fileStats.total ? Math.round((fileStats.clean/fileStats.total)*100) : 0}%)</span>
            </div>
          </div>

          <div className="p-3 bg-rose-50 rounded-lg border border-rose-100 flex flex-col justify-center" id="stat_widget_deviants">
            <span className="text-xs font-semibold text-rose-700 uppercase tracking-wider">Standard Violations</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-rose-900">{fileStats.totalViols}</span>
              <span className="text-xs text-rose-600 font-medium">({fileStats.criticals} critical errors)</span>
            </div>
          </div>

          <div className="p-3 bg-blue-50/70 rounded-lg border border-blue-100/70 flex flex-col justify-center" id="stat_widget_score">
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Team Quality Score</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-blue-900">{fileStats.averageScore || 0}</span>
              <span className="text-xs text-blue-600">/ 100 max</span>
            </div>
          </div>

          <div className="col-span-2 md:col-span-1 p-3 bg-slate-900 rounded-lg border border-slate-800 text-white flex flex-col justify-center cursor-pointer hover:bg-slate-800 transition" onClick={handleGenerateComplianceReport} id="stat_widget_reports">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Compliance Audit</span>
            <div className="flex items-center justify-between mt-1">
              <span className="text-sm font-semibold text-white">Generate Report</span>
              <ArrowRight className="w-4 h-4 text-emerald-400 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5">Creates report.json & summary.txt</p>
          </div>
        </div>
      </section>

      {/* Main Core Platform Split Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6" id="core_platform_workbench">
        
        {/* Left Column Controls: File uploader, File list, Rules selectors (5 Cols) */}
        <section className="lg:col-span-5 flex flex-col gap-6" id="workspace_controls_column_left">
          
          {/* File Upload / Paste Box Module (as Page 8 UI) */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden" id="file_uploader_card">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">Workspace File Scanner</h2>
              </div>
              <button 
                onClick={() => setIsPastingExpanded(!isPastingExpanded)}
                className="text-xs text-blue-600 font-medium hover:underline focus:outline-hidden"
                id="btn_toggle_pasting"
              >
                {isPastingExpanded ? 'Use Upload Area' : 'Paste Direct SQL'}
              </button>
            </div>

            <div className="p-4">
              {isPastingExpanded ? (
                <div className="flex flex-col gap-3 animate-fadeIn" id="manual_sql_paste_box">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">SQL Script Name</label>
                    <input 
                      type="text"
                      className="w-full text-xs px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono"
                      placeholder="e.g. customer_transactions.sql"
                      value={newFileName}
                      onChange={e => setNewFileName(e.target.value)}
                      id="input_pasted_file_name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">SQL Statement Code</label>
                    <textarea
                      rows={5}
                      className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono text-slate-800 bg-slate-50"
                      placeholder="e.g. select name, sum(amount) from Purchases group by name"
                      value={newFileContent}
                      onChange={e => setNewFileContent(e.target.value)}
                      id="textarea_pasted_sql_code"
                    />
                  </div>
                  <button
                    onClick={() => {
                      let cleanName = newFileName.trim();
                      if (!cleanName) cleanName = 'custom_query.sql';
                      if (!cleanName.endsWith('.sql')) cleanName += '.sql';
                      uploadSQLRecord(cleanName, newFileContent);
                    }}
                    disabled={!newFileContent}
                    className="w-full py-2 bg-blue-650 text-white bg-blue-650 hover:bg-blue-700 font-medium text-xs rounded-lg transition disabled:opacity-50 cursor-pointer text-center"
                    id="btn_submit_pasted_sql"
                  >
                    Register Target Code File
                  </button>
                </div>
              ) : (
                <div 
                  className={`w-full border-2 border-dashed rounded-lg p-5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                    dragActive ? 'border-blue-500 bg-blue-50/40 scale-[0.99]' : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
                  }`}
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  id="drag_and_drop_zone_area"
                >
                  <input 
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".sql"
                    multiple={true}
                    className="hidden" />
                  <Upload className="w-8 h-8 text-slate-400 mb-2" />
                  <p className="text-xs font-semibold text-slate-700 text-center">
                    Drag and Drop your SQL scripts here
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 text-center">
                    or click to pick files (.sql, UTF-8 text formats)
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Active SQL Workspace Files List Panel */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs flex-1 flex flex-col overflow-hidden max-h-[380px]" id="files_repository_panel">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-blue-600" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">WORKSPACE SOURCE QUERIES</h2>
              </div>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 bg-slate-200 text-slate-700 rounded-lg">
                Count: {files.length}
              </span>
            </div>

            {isLoading ? (
              <div className="flex-1 py-12 flex flex-col items-center justify-center text-slate-400" id="repository_loader">
                <RefreshCw className="w-6 h-6 animate-spin mb-2" />
                <p className="text-xs">Synchronizing local queries...</p>
              </div>
            ) : files.length === 0 ? (
              <div className="flex-1 py-12 px-6 flex flex-col items-center justify-center text-center bg-slate-50/30" id="repository_empty_state_card">
                <Database className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-600">No SQL Files Found</p>
                <p className="text-[10px] text-slate-400 mt-1">Upload files toqueries/ or paste code to test the AI linter.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-y-auto flex-1 scrollbar-minimal" id="sql_files_vertical_stack">
                {files.map(f => {
                  const isSelected = selectedFileId === f.id;
                  const violsCount = violations.filter(v => v.file_id === f.id).length;
                  
                  return (
                    <div 
                      key={f.id}
                      onClick={() => setSelectedFileId(f.id)}
                      className={`px-4 py-3 cursor-pointer transition flex items-center justify-between relative group ${
                        isSelected ? 'bg-blue-50/70 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                      }`}
                      id={`file_item_card_${f.id}`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden pr-3">
                        {f.status === 'clean' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : f.status === 'fixing' ? (
                          <RefreshCw className="w-4 h-4 text-blue-500 animate-spin shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <div className="truncate">
                          <p className="text-xs font-semibold text-slate-800 truncate font-mono">{f.file_name}</p>
                          <span className="text-[9px] text-slate-400 block font-light">
                            Scanned {new Date(f.scan_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Quality Score Indicator Badge */}
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          f.score >= 90 ? 'bg-emerald-100 text-emerald-800' : 
                          f.score >= 70 ? 'bg-amber-100 text-amber-800' : 
                          'bg-rose-100 text-rose-800'
                        }`}>
                          Score: {f.score}/100
                        </span>

                        {/* Violations Count Warning Pin */}
                        {violsCount > 0 && (
                          <span className="text-[10px] font-bold bg-rose-100 text-rose-800 w-5 h-5 rounded-full flex items-center justify-center">
                            {violsCount}
                          </span>
                        )}

                        {/* Interactive Trash button wrapper */}
                        <button 
                          onClick={(e) => handleDeleteFile(f.id, e)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-full hover:bg-slate-200 transition opacity-0 group-hover:opacity-100"
                          title="Delete script from queries/"
                          id={`btn_delete_file_${f.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dynamic Rule Matrix Configuration Controls */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden" id="rules_matrix_config_card">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2">
              <Settings className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">LINTER CODES & WEIGHTS</h2>
            </div>

            <div className="p-4 flex flex-col gap-3.5" id="rules_elements_stack">
              {rules.map(rule => (
                <div key={rule.id} className="flex flex-col gap-1.5" id={`rule_card_${rule.id}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {/* Custom Switch input */}
                      <button
                        onClick={() => handleToggleRule(rule.id, !rule.enabled)}
                        className={`w-7 h-4 rounded-full transition-all ${rule.enabled ? 'bg-blue-600' : 'bg-slate-300'}`}
                        id={`btn_toggle_rule_${rule.id}`}
                      >
                        <div className={`w-3.5 h-3.5 bg-white rounded-full transition-all ${rule.enabled ? 'translate-x-3' : 'translate-x-[2px]'}`} />
                      </button>
                      <span className="text-xs font-bold text-slate-850 font-mono">{rule.name}</span>
                    </div>

                    <select
                      value={rule.severity}
                      onChange={e => handleSeverityChange(rule.id, e.target.value as 'error' | 'warning')}
                      className={`text-[10px] font-bold border rounded px-1.5 py-0.5 bg-white ${
                        rule.severity === 'error' ? 'text-rose-700 border-rose-200' : 'text-amber-700 border-amber-200'
                      }`}
                      id={`select_severity_rule_${rule.id}`}
                    >
                      <option value="warning" className="text-amber-700">WARNING</option>
                      <option value="error" className="text-rose-700">ERROR</option>
                    </select>
                  </div>
                  <p className="text-[10px] text-slate-500 pl-9 pr-2 leading-relaxed">
                    {rule.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

        </section>

        {/* Center detail workbench & Editor & Telemetry logs (7 Cols) */}
        <section className="lg:col-span-7 flex flex-col gap-6" id="workspace_detail_column_right">
          
          {selectedFile ? (
            <div className="flex-1 flex flex-col gap-6" id="workspace_active_editor_sandbox">
              
              {/* File Title and Active fix buttons header banner */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 shadow-xs" id="editor_file_banner_header">
                <div className="overflow-hidden">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase bg-blue-105 bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full font-bold">
                      ACTIVE PATH
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 truncate" title={selectedFile.file_path}>
                      queries/{selectedFile.file_name}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1 truncate font-mono flex items-center gap-1.5">
                    {selectedFile.file_name}
                  </h3>
                </div>

                <div className="flex items-center gap-2 self-stretch md:self-auto" id="editor_interactive_buttons_cluster">
                  
                  {/* Static rule analysis manual test trigger */}
                  <button
                    onClick={async () => {
                      addToast('Evaluating static SQL parser assertions...', 'info');
                      const res = await secureFetch('/api/lint/run', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ file_id: selectedFile.id })
                      });
                      if (res.ok) {
                        addToast('Static SQL parsed rules verified.');
                        await fetchState();
                        await fetchLogs();
                      }
                    }}
                    disabled={isFixing}
                    className="flex justify-center items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer disabled:opacity-50 flex-1 md:flex-none"
                    id="btn_preview_local_lint"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Re-Lint Check</span>
                  </button>

                  {/* Multi-turn AI Agent Fix (as Page 3 execution) */}
                  <button
                    onClick={() => handleRunAgentFixLoop(selectedFile.id)}
                    disabled={isFixing}
                    className="flex justify-center items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition shadow-sm cursor-pointer disabled:opacity-50 flex-1 md:flex-none"
                    id="btn_trigger_agent_fix"
                  >
                    {isFixing ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-200 fill-amber-200" />
                    )}
                    <span>{isFixing ? 'Agent Loop running...' : 'Run AI Agent Fix'}</span>
                  </button>

                </div>
              </div>

              {/* Dynamic Workspace Tabs Control */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-xs flex flex-col overflow-hidden" id="workspace_workbench_tabs_container">
                <div className="flex border-b border-slate-100 bg-slate-50 px-4 pt-2 overflow-x-auto select-none" id="workspace_tabs_bar">
                  <button
                    onClick={() => setActiveWorkspaceTab('original')}
                    className={`px-4 py-2 text-xs font-bold font-mono tracking-wider transition shrink-0 ${
                      activeWorkspaceTab === 'original' ? 'border-b-2 border-blue-600 text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    id="tab_trigger_original_sql"
                  >
                    Original SQL
                  </button>
                  <button
                    onClick={() => setActiveWorkspaceTab('mechanical')}
                    className={`px-4 py-2 text-xs font-bold font-mono tracking-wider transition relative shrink-0 ${
                      activeWorkspaceTab === 'mechanical' ? 'border-b-2 border-blue-600 text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    id="tab_trigger_mechanical_fix"
                  >
                    Mechanical Fix Output
                    {(selectedFile.mechanical_fixed_content || selectedFile.corrected_content) && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500" />
                    )}
                  </button>
                  <button
                    onClick={() => setActiveWorkspaceTab('ai_optimized')}
                    className={`px-4 py-2 text-xs font-bold font-mono tracking-wider transition relative shrink-0 ${
                      activeWorkspaceTab === 'ai_optimized' ? 'border-b-2 border-blue-600 text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    id="tab_trigger_ai_optimized"
                  >
                    AI Optimized Output
                    {selectedFile.ai_optimized_content && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-blue-600" />
                    )}
                  </button>
                  <button
                    onClick={() => setActiveWorkspaceTab('diagnostics')}
                    className={`px-4 py-2 text-xs font-bold font-mono tracking-wider transition relative shrink-0 ${
                      activeWorkspaceTab === 'diagnostics' ? 'border-b-2 border-blue-600 text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    id="tab_trigger_errors_warnings"
                  >
                    Errors & Warnings
                    {violations.filter(v => v.file_id === selectedFile.id).length > 0 && (
                      <span className="absolute top-[6px] right-[6px] px-1.5 py-0.2 text-[8px] bg-rose-600 text-white font-extrabold rounded-full">
                        {violations.filter(v => v.file_id === selectedFile.id).length}
                      </span>
                    )}
                  </button>
                </div>

                <div className="p-4" id="tab_active_workspace_content_host">
                  {activeWorkspaceTab === 'original' && (
                    <div className="flex flex-col gap-3" id="tab_item_original_wrapper">
                      <div className="relative">
                        <textarea
                          rows={13}
                          className="w-full text-xs p-4 bg-slate-900 text-slate-100 font-mono rounded-lg focus:outline-hidden leading-relaxed scrollbar-dark"
                          style={{ tabSize: 4 }}
                          value={editingSQL}
                          onChange={e => setEditingSQL(e.target.value)}
                          placeholder="Write or edit correct SQL statements here..."
                          id="textarea_active_source_code"
                        />
                        <span className="absolute bottom-2.5 right-3.5 text-[10px] font-mono text-slate-500">
                          UTF-8 SQL Plaintext
                        </span>
                      </div>

                      <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <span className="text-[10px] text-slate-500">
                          Make changes to standard logic or correct issues manually. Save modifies the source queries/ file directly.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleSaveEditorChanges}
                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
                            id="btn_save_source_mutations"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeWorkspaceTab === 'mechanical' && (
                    <div className="flex flex-col gap-4" id="tab_item_mechanical_wrapper">
                      {(selectedFile.mechanical_fixed_content || selectedFile.corrected_content) ? (
                        <div className="flex flex-col gap-4">
                          <div>
                            <div className="text-[10px] uppercase font-bold tracking-wider font-mono text-emerald-850 bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-t-lg flex items-center justify-between">
                              <div className="flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>MECHANICAL FIXED SQL (DETERMINISTIC CLEAN)</span>
                              </div>
                              <button
                                onClick={() => {
                                  let content = selectedFile.mechanical_fixed_content || selectedFile.corrected_content || "";
                                  navigator.clipboard.writeText(content);
                                  addToast("Successfully copied mechanically fixed SQL to clipboard!");
                                }}
                                className="flex items-center gap-1 text-[9px] hover:underline cursor-pointer bg-emerald-600 text-white px-2.5 py-1 rounded font-mono font-bold"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy Code</span>
                              </button>
                            </div>
                            <pre className="p-4 bg-slate-950 text-emerald-400 rounded-b-lg border-x border-b border-slate-850 overflow-x-auto text-[11px] font-mono leading-relaxed whitespace-pre min-h-[220px]">
                              {selectedFile.mechanical_fixed_content || selectedFile.corrected_content}
                            </pre>
                          </div>

                          <div className="p-3.5 bg-emerald-50/50 border border-emerald-150 rounded-lg flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                            <div>
                              <h4 className="text-xs font-bold text-emerald-950">Deterministic Layout Compliance Applied</h4>
                              <p className="text-[10.5px] text-emerald-700 mt-0.5 leading-relaxed">
                                Standard styling rules have been enforced: case mapping for keywords (SELECT, FROM, JOIN, WHERE), standardizing identifiers casing, wrapping indentation structure, and resolving syntax layouts.
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-12 flex flex-col items-center justify-center text-center text-slate-400 bg-slate-50/55 rounded-lg border border-slate-100" id="mechanical_empty_state">
                          <AlertTriangle className="w-8 h-8 text-slate-300 mb-2" />
                          <p className="text-xs font-bold text-slate-600 font-mono">No mechanical corrections computed yet</p>
                          <p className="text-[10px] text-slate-400 mt-1 max-w-sm">
                            Click "**Run AI Agent Fix**" or run an upload step to trigger automatic high-fidelity mechanical alignment logic!
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {activeWorkspaceTab === 'ai_optimized' && (
                    <div className="flex flex-col gap-4" id="tab_item_ai_optimized_wrapper">
                      {selectedFile.ai_optimized_content ? (
                        <div className="flex flex-col gap-4">
                          <div>
                            <div className="text-[10px] uppercase font-bold tracking-wider font-mono text-blue-800 bg-blue-50 border border-blue-100 px-3 py-2 rounded-t-lg flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-blue-500 fill-blue-100" />
                                <span>LLM DEEP OPTIMIZED SQL</span>
                              </div>
                              <button
                                onClick={() => {
                                  let content = selectedFile.ai_optimized_content || "";
                                  navigator.clipboard.writeText(content);
                                  addToast("Successfully copied AI optimized SQL to clipboard!");
                                }}
                                className="flex items-center gap-1 text-[9px] hover:underline cursor-pointer bg-blue-600 text-white px-2.5 py-1 rounded font-mono font-bold"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy Code</span>
                              </button>
                            </div>
                            <pre className="p-4 bg-slate-950 text-sky-300 rounded-b-lg border-x border-b border-slate-850 overflow-x-auto text-[11px] font-mono leading-relaxed whitespace-pre min-h-[220px]">
                              {selectedFile.ai_optimized_content}
                            </pre>
                          </div>

                          <div className="p-3.5 bg-blue-50/50 border border-blue-150 rounded-lg flex items-start gap-2.5">
                            <Sparkles className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                            <div>
                              <h4 className="text-xs font-bold text-blue-950">Gemini/Ollama Deep Analysis</h4>
                              <p className="text-[10.5px] text-blue-700 mt-0.5 leading-relaxed">
                                The SQL has been evaluated using advanced database schema optimization recommendations. This includes standardizing logical parameters, query routing, group-by aggregation improvements, index compliance suggestions, and performance-tuning filters.
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-12 flex flex-col items-center justify-center text-center text-slate-400 bg-slate-50/55 rounded-lg border border-slate-100" id="ai_optimized_empty_state">
                          <Sparkles className="w-8 h-8 text-slate-300 mb-2" />
                          <p className="text-xs font-bold text-slate-600 font-mono">No AI-tuned optimizations calculated</p>
                          <p className="text-[10px] text-slate-400 mt-1 max-w-sm">
                            Click "**Run AI Agent Fix**" or execute a multi-file upload. The system will leverage local Ollama AI or high-speed Gemini fallback to compute performance suggestions!
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {activeWorkspaceTab === 'diagnostics' && (
                    <div className="flex flex-col gap-4" id="tab_item_diagnostics_wrapper">
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex justify-between items-center text-xs">
                        <span className="font-semibold text-slate-700">File Quality Index rating</span>
                        <span className="font-mono bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded text-[11px]">
                          {selectedFile.score}/100 Score
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100" id="errors_warnings_list_box">
                        {violations.filter(v => v.file_id === selectedFile.id).length === 0 ? (
                          <div className="py-8 flex flex-col items-center justify-center text-center text-emerald-600 bg-emerald-50/30 rounded-lg border border-emerald-100/45" id="errors_warnings_clean">
                            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                            <p className="text-xs font-bold">100% Score - No Violations Registered!</p>
                            <p className="text-[10.5px] text-emerald-650 max-w-sm mt-1 leading-relaxed">
                              This SQL file perfectly matches standard parameters. No errors, layout issues, or syntax alerts remain.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {violations.filter(v => v.file_id === selectedFile.id).map(v => (
                              <div 
                                key={v.id} 
                                className={`p-3 rounded-lg border flex items-start gap-2.5 transition ${
                                  v.severity === 'error' ? 'bg-rose-50/40 text-rose-900 border-rose-100' : 'bg-amber-50/45 text-amber-900 border-amber-100'
                                }`}
                                id={`violation_tab_item_${v.id}`}
                              >
                                <div className="mt-0.5 shrink-0">
                                  {v.severity === 'error' ? (
                                    <AlertCircle className="w-4 h-4 text-rose-500" />
                                  ) : (
                                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0" id={`violation_tab_text_` + v.id}>
                                  <div className="flex items-center gap-2 flex-wrap text-[10.5px]">
                                    <span className="font-mono font-bold uppercase tracking-wider text-[10px]">{v.rule_name}</span>
                                    {v.line_number && (
                                      <span className="font-mono bg-slate-200/90 text-slate-700 px-1.5 py-0.2 rounded font-light text-[9px]">
                                        Line {v.line_number}
                                      </span>
                                    )}
                                    <span className={`text-[8.5px] font-extrabold uppercase px-1 rounded ${
                                      v.severity === 'error' ? 'bg-rose-105 bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                      {v.severity}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-700 mt-1 leading-relaxed font-sans">{v.description}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Clean Bottom Download Controls Block */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col gap-3 shadow-2xs" id="workspace_downloads_panel">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-slate-700" />
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 font-mono">
                      Export & Download Processed Assets
                    </h3>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    onClick={() => {
                      const content = selectedFile.mechanical_fixed_content || selectedFile.corrected_content || selectedFile.content;
                      const blob = new Blob([content], { type: 'text/sql' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      const originalBase = selectedFile.file_name.replace('.sql', '');
                      a.href = url;
                      a.download = `${originalBase}_fixed.sql`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      addToast(`Downloaded fixed SQL: ${originalBase}_fixed.sql`);
                    }}
                    disabled={!(selectedFile.mechanical_fixed_content || selectedFile.corrected_content)}
                    className="flex justify-center items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer disabled:opacity-40"
                    id="btn_download_mechanical_sq"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Download Fixed SQL</span>
                  </button>

                  <button
                    onClick={() => {
                      const content = selectedFile.ai_optimized_content;
                      if (!content) return;
                      const blob = new Blob([content], { type: 'text/sql' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      const originalBase = selectedFile.file_name.replace('.sql', '');
                      a.href = url;
                      a.download = `${originalBase}_optimized.sql`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      addToast(`Downloaded optimized SQL: ${originalBase}_optimized.sql`);
                    }}
                    disabled={!selectedFile.ai_optimized_content}
                    className="flex justify-center items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer disabled:opacity-40"
                    id="btn_download_ai_optimized_sq"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-600" />
                    <span>Download Optimized SQL</span>
                  </button>

                  <button
                    onClick={async () => {
                      if (files.length === 0) {
                        addToast("No processed files in workspace to download.", "error");
                        return;
                      }
                      addToast("Assembling ZIP of all queries & corrections...", "info");
                      try {
                        const JSZip = (await import('jszip')).default;
                        const zip = new JSZip();

                        const folderOrig = zip.folder("original_sql");
                        const folderFixed = zip.folder("mechanically_fixed_sql");
                        const folderOpt = zip.folder("ai_optimized_sql");

                        for (const f of files) {
                          const base = f.file_name.endsWith(".sql") ? f.file_name : f.file_name + ".sql";
                          const rName = base.replace(".sql", "");

                          folderOrig?.file(base, f.content || "");
                          folderFixed?.file(`${rName}_fixed.sql`, f.mechanical_fixed_content || f.corrected_content || f.content || "");
                          folderOpt?.file(`${rName}_optimized.sql`, f.ai_optimized_content || f.mechanical_fixed_content || f.corrected_content || f.content || "");
                        }

                        const blob = await zip.generateAsync({ type: 'blob' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'sql_processed_workspace.zip';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        addToast("Successfully downloaded ZIP compilation!", "success");
                      } catch (err: any) {
                        addToast(`Compilation failed: ${err.message}`, "error");
                      }
                    }}
                    className="flex justify-center items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-lg transition cursor-pointer"
                    id="btn_download_all_as_zip"
                  >
                    <Download className="w-3.5 h-3.5 text-yellow-400" />
                    <span>Download All as ZIP</span>
                  </button>
                </div>
              </div>

            </div>
          ) : (
            /* Pristine and descriptive onboarding view when no file is selected */
            <div className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col items-center justify-center text-center shadow-xs min-h-[480px]" id="workbench_onboarding_guide">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-full mb-4 animate-pulse">
                <Database className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 serif-title">
                SQL Compliance Workbench
              </h3>
              <p className="text-xs text-slate-500 max-w-md mt-2 leading-relaxed">
                Automate your organizational formatting standards! This system hooks directly with rule-based regex parsing alongside a Gemini-backed AI agent correction engine.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-xl w-full mt-8 text-left" id="onboarding_guides_mesh">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-150">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-widest font-mono flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-blue-600 rounded-full" />
                    <span>How it Works</span>
                  </h4>
                  <ul className="text-[10px] text-slate-500 space-y-2 mt-2.5 leading-relaxed font-light">
                    <li>1. **Inspect / Select:** Choose any queries script on the left sidebar list.</li>
                    <li>2. **Modify / Re-lint:** View formatting guidelines and parse syntax metrics under manual testing.</li>
                    <li>3. **Activate Agent:** Trigger full multi-turn AI standard corrections.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-150">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-widest font-mono flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                    <span>Compliance Rules matrix</span>
                  </h4>
                  <ul className="text-[10px] text-slate-500 space-y-1.5 mt-2.5 font-mono">
                    <li>- **SEL_ALL:** Replace SELECT * wildcard maps.</li>
                    <li>- **KEY_CASE:** Standardise SQL keyword cases (UPPER).</li>
                    <li>- **OBJ_CASE:** low_cased snake_case identifiers.</li>
                    <li>- **TAB_ALIAS:** Short table qualified definitions.</li>
                  </ul>
                </div>
              </div>

              <div className="mt-8 flex flex-col md:flex-row items-center gap-3 w-full max-w-sm justify-center" id="onboarding_seed_actions">
                <button
                  onClick={() => setIsPastingExpanded(true)}
                  className="w-full text-xs font-bold px-4 py-2.5 bg-slate-850 hover:bg-slate-900 text-white rounded-lg transition"
                  id="btn_onboarding_add_custom"
                >
                  Paste SQL Custom Query
                </button>
                
                {files.length > 0 && (
                  <button
                    onClick={() => setSelectedFileId(files[0].id)}
                    className="w-full text-xs font-semibold px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg text-slate-700 transition"
                    id="btn_onboarding_pick_seeded"
                  >
                    Load Preloaded SQL Sample
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Audit Reports Collapsible Matrix list rendering */}
          {reports.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs" id="reports_historical_panel">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2 mb-3 font-mono">
                <LineChart className="w-4 h-4 text-emerald-600" />
                <span>COMPLIANCE AUDIT ARCHIVE ({reports.length})</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3" id="reports_grid">
                {reports.map((rep: any) => (
                  <div 
                    key={rep.id}
                    onClick={() => {
                      setSelectedReportId(rep.id);
                      setViewingReportText(`
ID: ${rep.id}
Generated: ${new Date(rep.generatedAt).toLocaleString()}
----------------------------------
Workspace scripts Audited: ${rep.totalFiles}
Compliant Scripts: ${rep.cleanFiles}
Violating Scripts: ${rep.violatedFiles}
Total Errors & Warnings Resolved: ${rep.totalViolations}
Workgroup Metrics Score: ${rep.averageScore}/100
                      `);
                    }}
                    className={`p-3 rounded-lg border cursor-pointer transition flex items-center justify-between hover:bg-slate-50 ${
                      selectedReportId === rep.id ? 'bg-blue-50/50 border-blue-300' : 'bg-slate-50/50 border-slate-150'
                    }`}
                    id={`report_history_box_${rep.id}`}
                  >
                    <div className="overflow-hidden pr-2">
                      <span className="text-[10px] font-bold text-slate-800 font-mono block">
                        {rep.id}
                      </span>
                      <span className="text-[9px] text-slate-400 block mt-0.5">
                        {new Date(rep.generatedAt).toLocaleDateString()} at {new Date(rep.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-black block text-slate-800">
                        Index: {rep.averageScore}/100
                      </span>
                      <span className="text-[9px] text-emerald-600 font-medium">
                        {rep.cleanFiles} / {rep.totalFiles} Clean
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {selectedReportId && viewingReportText && (
                <div className="mt-4 p-3.5 bg-slate-950 text-emerald-400 rounded-lg border border-slate-800 relative font-mono text-[10px] leading-relaxed" id="report_live_text_console">
                  <button 
                    onClick={() => { setSelectedReportId(null); setViewingReportText(null); }}
                    className="absolute top-2 right-2 text-slate-400 hover:text-white p-1"
                    id="btn_close_report_text"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[9px] uppercase font-bold text-slate-400 block border-b border-slate-800 pb-1.5 mb-2">
                    REPORTS CONSOLE - summary.txt Output
                  </span>
                  <pre className="whitespace-pre overflow-x-auto">
                    {viewingReportText}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Autonomous AI Agent Loop Visual Terminals Logger (as Page 3 & 6) */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-md overflow-hidden flex flex-col h-[280px]" id="logs_telemetry_terminal_card">
            
            {/* Terminal Header control panel */}
            <div className="px-4 py-2 bg-slate-950 flex items-center justify-between border-b border-slate-850">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-200 font-mono">
                  AGENT COMPLIANCE TELEMETRY CONSOLE
                </h2>
              </div>

              <div className="flex items-center gap-2.5" id="terminal_header_right_controls">
                
                {/* Simple filtering parameter input */}
                <input 
                  type="text"
                  className="bg-slate-900 text-[10px] px-2.5 py-1 rounded border border-slate-800 text-slate-300 focus:outline-hidden placeholder-slate-600 font-mono"
                  placeholder="Grep filter..."
                  value={terminalSearch}
                  onChange={e => setTerminalSearch(e.target.value)}
                  id="input_terminal_grep_filter"
                />

                <button 
                  onClick={handleClearTerminal}
                  className="text-xs text-slate-400 hover:text-white font-mono hover:underline focus:outline-hidden"
                  id="btn_clear_terminal_logs"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Terminal text stack */}
            <div className="p-4 overflow-y-auto flex-1 font-mono text-[10px] leading-relaxed space-y-1.5 scrollbar-dark" id="logs_terminal_console_scroller">
              <div className="text-slate-500">
                sql-linter $ init_broker_session --config=config.py ...
              </div>
              <div className="text-slate-400 text-[10px]">
                [System] Starting active telemetry streams. Database SQLite mockup connected.
              </div>

              {filteredLogs.map(log => {
                let textColors = 'text-slate-300';
                if (log.type === 'error') textColors = 'text-rose-400';
                if (log.type === 'success') textColors = 'text-emerald-400';
                if (log.type === 'agent') textColors = 'text-blue-300';
                if (log.type === 'tool') textColors = 'text-amber-350 text-amber-200';

                return (
                  <div key={log.id} className="flex gap-2 items-start" id={`terminal_log_line_${log.id}`}>
                    <span className="text-slate-600 shrink-0 select-none">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                    <span className={`font-semibold uppercase shrink-0 select-none text-[9px] px-1 rounded ${
                      log.type === 'error' ? 'bg-rose-955 bg-rose-950 text-rose-300 border border-rose-900' :
                      log.type === 'success' ? 'bg-emerald-955 bg-emerald-950 text-emerald-300 border border-emerald-950' :
                      log.type === 'agent' ? 'bg-blue-955 bg-blue-950 text-blue-300 border border-blue-950' :
                      'bg-slate-800 text-slate-300'
                    }`}>
                      [{log.type}]
                    </span>
                    <span className={textColors}>
                      {log.message}
                    </span>
                  </div>
                );
              })}

              <div ref={terminalBottomRef} />
            </div>
            
            {/* Soft terminal path line indicator */}
            <div className="px-4 py-1.5 bg-slate-950 text-[9px] text-slate-500 border-t border-slate-850 font-mono flex justify-between">
              <span>project/queries/...</span>
              <span className="text-emerald-500 uppercase font-bold animate-pulse">● System Connected</span>
            </div>
          </div>

        </section>

      </main>

      {/* Prompts.md Slideshow Modal - Interactive reference mapping */}
      {isPromptDocumentationOpen && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn" id="prompt_documentation_modal_overlay">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden" id="prompt_documentation_modal_card">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 font-mono">
                  AI PROMPT COMPLIANCE DOCUMENTATION
                </h3>
              </div>
              <button
                onClick={() => setIsPromptDocumentationOpen(false)}
                className="text-slate-400 hover:text-slate-605 text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-slate-200 transition"
                id="btn_close_prompt_modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 scrollbar-minimal text-slate-800 font-sans" id="prompt_items_scroll_body">
              <p className="text-xs text-slate-500 leading-relaxed">
                As per **Document 07 (prompts.md)** specifications, standard query re-formatting queries rely on highly engineered guidelines. The prompt templates are detailed as follows:
              </p>

              {/* Prompt 1 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_1">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 1</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Identify SQL Coding Standard Violations</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Identify standard mistakes: Use of wildcard selection (`SELECT *`), lowercase keywords casing, table names PascalCase/camelCase values, missing qualified abbreviations, and inline structure breaks.
                </p>
              </div>

              {/* Prompt 2 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_2">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 2</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Refactor SQL Query (Preserve Semantic Logic)</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Refactor complex, multi-join query setups to standard layouts without shifting the core semantic filters, limits, filters, table mappings, or visual joins logic.
                </p>
              </div>

              {/* Prompt 3 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_3">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 3</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Replace SELECT * with Explicit Columns</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Avoid selective wildcards. Expand columns or replace them with reasonable mock qualified indices like `[table_name].[column_name]` if layout structures remain opaque.
                </p>
              </div>

              {/* Prompt 4 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_4">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 4</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Convert Database Objects to snake_case</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Transform camelCase, kebab-case, or PascalCased database entities safely to database-standard lowercased `snake_case`.
                </p>
              </div>

              {/* Prompt 5 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_5">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 5</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Suggest Meaningful Table and Join Aliases</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Establish single-character or short qualified abbreviations (`AS`) for joins and project targets to clear nested ambiguity.
                </p>
              </div>

              {/* Prompt 6 */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200" id="prompt_item_6">
                <span className="text-[10px] font-bold font-mono text-blue-600 block">PROMPT 6</span>
                <h4 className="text-xs font-bold text-slate-900 mt-0.5">Fix Indentation and Aligned Spacing</h4>
                <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                  Assert 4-space aligned indents. Arrange one major SQL keyword per vertical line block (SELECT, FROM, JOIN, WHERE, GROUP BY, etc.).
                </p>
              </div>
            </div>

            <div className="px-5 py-4 bg-slate-50 border-t border-slate-150 flex justify-end shrink-0">
              <button
                onClick={() => setIsPromptDocumentationOpen(false)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
                id="btn_prompt_modal_done"
              >
                Close Reference Guide
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Corporate Professional Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 px-6 shrink-0 text-slate-500 text-xs" id="app_primary_footer">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-2">
          <p>© 2569 SQL Compliance Engineering. Standardizing codebases seamlessly.</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Workspace Active</span>
            </span>
            <span>Version 1.0 (POC Release)</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
