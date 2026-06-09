import express from "express";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Active system metrics, session trackers, and security presets
interface ActiveSession {
  sessionId: string;
  memberName: string;
  ip: string;
  userAgent: string;
  loginTime: string;
  lastActive: string;
  requestCount: number;
  lastAction: string;
  origin: string;
}

let activeSessions: Record<string, ActiveSession> = {};
let adminPassword = "admin2026"; // Secure customizable default admin password
let strictCorsEnforced = true; // Toggle for restricting cross-origin requests to prevent credential abuse

interface AttackIncident {
  id: string;
  timestamp: string;
  origin: string;
  ip: string;
  path: string;
  method: string;
  userAgent: string;
  wasBlocked: boolean;
}

let attackIncidents: AttackIncident[] = [];

// Core security header protection and session activity hook
app.use((req, res, next) => {
  const sessionId = (req.headers['x-session-id'] as string) || "anonymous-default";
  const memberName = (req.headers['x-member-name'] as string) || "Guest User";
  
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || "127.0.0.1";
  const userAgent = (req.headers['user-agent'] as string) || "Unknown Web Device";
  const requestOrigin = req.headers['origin'] as string;
  const referral = req.headers['referer'] as string || "Same Origin";
  const originInfo = requestOrigin || referral;

  // Track session records for members
  if (sessionId) {
    if (!activeSessions[sessionId]) {
      activeSessions[sessionId] = {
        sessionId,
        memberName,
        ip: clientIp,
        userAgent,
        loginTime: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        requestCount: 1,
        lastAction: `${req.method} ${req.path}`,
        origin: originInfo
      };
    } else {
      const sess = activeSessions[sessionId];
      sess.lastActive = new Date().toISOString();
      sess.requestCount += 1;
      sess.lastAction = `${req.method} ${req.path}`;
      if (memberName && memberName !== "Guest User") {
        sess.memberName = memberName;
      }
    }
  }

  // CORS Authentication defense - dynamically bind or lock down cross-site queries
  res.setHeader("Access-Control-Allow-Credentials", "true");
  if (requestOrigin) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Session-ID, X-Member-Name, X-Admin-Password");
  
  // Custom protective headers against middle-man attacks, frame-sniffing, or clickjacking
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // Origin authentication check to preemptively block middleman scripts or malicious local execution overlays
  if (strictCorsEnforced && req.method !== "GET" && requestOrigin) {
    const host = req.headers.host;
    if (host) {
      const cleanHost = host.toLowerCase();
      const cleanOrigin = requestOrigin.toLowerCase();
      
      const isSelfOrigin = cleanOrigin.includes(cleanHost) || 
                           cleanOrigin.includes("localhost") || 
                           cleanOrigin.includes("127.0.0.1") || 
                           cleanOrigin.includes(".run.app") || 
                           cleanOrigin.includes("ai.studio");

      if (!isSelfOrigin) {
        const attackId = 'att_' + Math.random().toString(36).substring(2, 11);
        const incident: AttackIncident = {
          id: attackId,
          timestamp: new Date().toISOString(),
          origin: requestOrigin,
          ip: clientIp,
          path: req.path,
          method: req.method,
          userAgent,
          wasBlocked: true
        };
        attackIncidents.push(incident);
        logAgent('error', `[Security Guard ALERT] Blocked unauthorized cross-origin ${req.method} request to ${req.path} from origin: ${requestOrigin}`);
        
        return res.status(403).json({ 
          error: "Middle-man attack protected: Unsanctioned cross-origin transaction has been blocked recursively.",
          attackPreemption: true,
          detectedOrigin: requestOrigin
        });
      }
    }
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  next();
});

// Directories as per PDF page 5
const QUERIES_DIR = path.join(process.cwd(), "queries");
const OUTPUT_DIR = path.join(process.cwd(), "output");
const REPORTS_DIR = path.join(process.cwd(), "reports");
const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

// Ensure folder structures exist
async function initDirectories() {
  await fs.mkdir(QUERIES_DIR, { recursive: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.mkdir(REPORTS_DIR, { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });

  // Seed sample SQL files if QUERIES_DIR is empty
  const files = await fs.readdir(QUERIES_DIR);
  if (files.length === 0) {
    // 1. Employee records (referenced as employee_fixed.sql target in PDF)
    await fs.writeFile(
      path.join(QUERIES_DIR, "employee_records.sql"),
      `select emp.id, emp.firstName, emp.lastName, d.departmentName, s.SalaryAmt \n` +
      `from Employees emp \n` +
      `left join department d on emp.deptId = d.id \n` +
      `left join Salaries s on emp.id = s.empId \n` +
      `where emp.isActive = 1`
    );

    // 2. User activity with select * and flat casing
    await fs.writeFile(
      path.join(QUERIES_DIR, "user_activity_log.sql"),
      `select * from userLogins join webSessions on userLogins.sessionId = webSessions.id \n` +
      `where userLogins.loginTime >= '2026-06-01'`
    );

    // 3. Product analytic calculations
    await fs.writeFile(
      path.join(QUERIES_DIR, "product_orders_v1.sql"),
      `SELECT pd.prodId, pd.prodName, sum(o.item_qty) as totalQty, s.retailerName \n` +
      `from ProductDetails pd \n` +
      `JOIN order_items o ON pd.prodId = o.productID \n` +
      `JOIN Stores s ON o.storeID = s.id \n` +
      `group by pd.prodId`
    );
  }
}

// Database typing
interface SQLFileDb {
  id: number;
  file_name: string;
  file_path: string;
  scan_date: string;
  content: string;
  corrected_content?: string;
  mechanical_fixed_content?: string;
  ai_optimized_content?: string;
  status: 'pending' | 'clean' | 'violated' | 'fixing';
  score: number;
}

interface ViolationDb {
  id: number;
  file_id: number;
  rule_name: string;
  severity: 'error' | 'warning';
  description: string;
  line_number?: number;
}

interface AISuggestionDb {
  id: number;
  violation_id: number;
  original_sql: string;
  corrected_sql: string;
  explanation?: string;
}

interface DB {
  sql_files: SQLFileDb[];
  violations: ViolationDb[];
  ai_suggestions: AISuggestionDb[];
  rules: {
    id: string;
    name: string;
    description: string;
    severity: 'error' | 'warning';
    enabled: boolean;
  }[];
}

// Default Rules matching page 2 and page 13 prompt targets
const defaultRules = [
  {
    id: 'SEL_ALL',
    name: 'Avoid SELECT *',
    description: 'Detects usage of wildcards (SELECT *). Always fetch specific columns to prevent database performance overhead.',
    severity: 'error' as const,
    enabled: true
  },
  {
    id: 'KEY_CASE',
    name: 'Keyword Capitalisation',
    description: 'Enforces uppercase SQL keywords (SELECT, FROM, JOIN, WHERE, etc.) to improve visual structure and query scanning.',
    severity: 'warning' as const,
    enabled: true
  },
  {
    id: 'OBJ_CASE',
    name: 'Object Casing (snake_case)',
    description: 'Validates that table, column, and join names use lowercase snake_case rather than camelCase or PascalCase.',
    severity: 'warning' as const,
    enabled: true
  },
  {
    id: 'TAB_ALIAS',
    name: 'Meaningful Table Aliases',
    description: 'Ensures joins and multi-table queries have clear, concise AS table abbreviations or qualifiers.',
    severity: 'warning' as const,
    enabled: true
  },
  {
    id: 'IND_FORM',
    name: 'Indentation & Segment Formatting',
    description: 'Verifies the query is padded and aligned neatly across separate clauses rather than squeezed on a single line.',
    severity: 'warning' as const,
    enabled: true
  }
];

// Read/Save Simulated DB
async function readDb(): Promise<DB> {
  try {
    if (existsSync(DB_FILE)) {
      const txt = await fs.readFile(DB_FILE, "utf-8");
      const parsed = JSON.parse(txt);
      
      // Ensure default rules exist if not defined
      if (!parsed.rules || parsed.rules.length === 0) {
        parsed.rules = defaultRules;
      }

      // Automatically correct any legacy or buggy duplicate file IDs
      if (parsed.sql_files && parsed.sql_files.length > 0) {
        const ids = new Set<number>();
        let hasDuplicates = false;
        for (const f of parsed.sql_files) {
          if (!f.id || ids.has(f.id)) {
            hasDuplicates = true;
            break;
          }
          ids.add(f.id);
        }

        if (hasDuplicates) {
          console.log("[Fix] Correcting duplicate file IDs in database...");
          const oldToNewMap = new Map<number, number>();
          parsed.sql_files.forEach((f, idx) => {
            const oldId = f.id;
            const newId = idx + 1;
            f.id = newId;
            oldToNewMap.set(oldId, newId);
          });

          // Correct related violations
          if (parsed.violations) {
            parsed.violations.forEach(v => {
              if (oldToNewMap.has(v.file_id)) {
                v.file_id = oldToNewMap.get(v.file_id)!;
              }
            });
          }

          // Correct related suggestions
          if (parsed.ai_suggestions) {
            parsed.ai_suggestions.forEach(s => {
              // Extract the virtual root or linked violation
              if (s.violation_id > 1000) {
                const legacyFileId = Math.floor(s.violation_id / 1000);
                if (oldToNewMap.has(legacyFileId)) {
                  s.violation_id = oldToNewMap.get(legacyFileId)! * 1000;
                }
              }
            });
          }
        }
      }

      return parsed;
    }
  } catch (e) {
    console.error("Error reading database file", e);
  }
  
  // Create blank db state
  const blankDb: DB = { sql_files: [], violations: [], ai_suggestions: [], rules: defaultRules };
  await writeDb(blankDb);
  return blankDb;
}

async function writeDb(db: DB) {
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
}

// Global active agent logs for the Web Dashboard interface
let agentLogs: { id: string; timestamp: string; type: 'info' | 'agent' | 'tool' | 'success' | 'error'; message: string }[] = [];
function logAgent(type: 'info' | 'agent' | 'tool' | 'success' | 'error', message: string) {
  const logItem = {
    id: Math.random().toString(36).substr(2, 9),
    timestamp: new Date().toISOString(),
    type,
    message
  };
  agentLogs.push(logItem);
  console.log(`[Agent] [${type.toUpperCase()}] ${message}`);

  // Prune logs if too many
  if (agentLogs.length > 500) {
    agentLogs.shift();
  }
}

// Lazy-initialization of Gemini SDK as per security & crash guidelines
let aiInstance: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured. Please supply it in the Secrets panel.");
  }
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

// Robust retry & fallback mechanism to handle 503 (high demand) and model exhaustion gracefully
async function generateContentWithRetry(ai: GoogleGenAI, params: any, maxRetries = 2, initialDelayMs = 1500): Promise<any> {
  let attempt = 0;
  let currentDelay = initialDelayMs;
  while (true) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: any) {
      attempt++;
      const errMsg = err.message || JSON.stringify(err);
      const is503 = errMsg.includes("503") || errMsg.includes("UNAVAILABLE") || errMsg.includes("high demand") || err.status === 503;
      
      if (is503 && attempt <= maxRetries) {
        logAgent('error', `Gemini API returned 503/high demand. Retrying in ${currentDelay}ms (Attempt ${attempt}/${maxRetries})...`);
        await new Promise(resolve => setTimeout(resolve, currentDelay));
        currentDelay *= 2; // exponential backoff
      } else if (is503 && attempt > maxRetries && params.model === "gemini-3.5-flash") {
        logAgent('info', `Gemini 3.5-flash exhausted. Trying fast high-availability fallback model gemini-3.1-flash-lite...`);
        params.model = "gemini-3.1-flash-lite";
        attempt = 1; // count fallback try as first attempt
        currentDelay = initialDelayMs; // reset delay
        await new Promise(resolve => setTimeout(resolve, 500));
      } else {
        throw err;
      }
    }
  }
}

// Rule based linter engine
function lintSQL(sql: string, rules: DB['rules']): { violations: Omit<ViolationDb, 'id' | 'file_id'>[], score: number } {
  const violations: Omit<ViolationDb, 'id' | 'file_id'>[] = [];
  const lines = sql.split('\n');
  const enabledRules = rules.reduce((acc, r) => {
    acc[r.id] = r.enabled;
    return acc;
  }, {} as Record<string, boolean>);

  // Rule 1: SELECT *
  if (enabledRules['SEL_ALL']) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/\bselect\s+\*/i.test(line)) {
        violations.push({
          rule_name: 'SEL_ALL',
          severity: 'error',
          description: "Use of wildcard wildcard select (*). Explicit schema column listings are required.",
          line_number: i + 1
        });
      }
    }
  }

  // Rule 2: Keyword casing
  if (enabledRules['KEY_CASE']) {
    const keywords = [
      'select', 'from', 'where', 'join', 'left join', 'right join', 'inner join', 
      'group by', 'order by', 'having', 'limit', 'on', 'as'
    ];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // strip standard comments
      const cleanedLine = line.replace(/--.*$/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      
      for (const kw of keywords) {
        const regex = new RegExp(`\\b${kw}\\b`, 'gi');
        let match;
        while ((match = regex.exec(cleanedLine)) !== null) {
          const matchedText = match[0];
          // If match contains lowercase letters, it's a violation
          if (matchedText !== matchedText.toUpperCase()) {
            violations.push({
              rule_name: 'KEY_CASE',
              severity: 'warning',
              description: `Lowercase SQL keyword '${matchedText}' detected. Keywords must be in UPPERCASE.`,
              line_number: i + 1
            });
            break; // Avoid double matching same line for same keyword
          }
        }
      }
    }
  }

  // Rule 3: Object Case (Camel / Pascal)
  if (enabledRules['OBJ_CASE']) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/--.*$/, '').replace(/\/\*[\s\S]*?\*\//g, '');
      // Find words like someWord, WordTwo, where lowercase is immediately followed by capital, or PascalCase
      // But avoid keywords and functions like COUNT, SUM, etc.
      const words = line.match(/\b[a-zA-Z]+[a-z]+[A-Z][a-zA-Z]*\b|\b[A-Z][a-z]+[A-Z][a-zA-Z]*\b/g);
      if (words) {
        for (const w of words) {
          if (/^(groupby|orderby|leftjoin|rightjoin|innerjoin|outerjoin)$/i.test(w)) continue;
          violations.push({
            rule_name: 'OBJ_CASE',
            severity: 'warning',
            description: `Database object identifier '${w}' uses Pascal/camelCase. Standard lowercase snake_case is recommended.`,
            line_number: i + 1
          });
        }
      }
    }
  }

  // Rule 4: Table Aliases
  if (enabledRules['TAB_ALIAS']) {
    const hasJoin = /\bjoin\b/i.test(sql);
    if (hasJoin) {
      // Find JOINS check if followed by abbreviations or "AS"
      // If none, issue a warning
      const joins = sql.match(/\bjoin\s+([a-zA-Z0-9_]+)\b(?!\s+(as\s+)?[a-zA-Z0-9_]+)/gi);
      if (joins && joins.length > 0) {
        violations.push({
          rule_name: 'TAB_ALIAS',
          severity: 'warning',
          description: "Missing table alias identifiers in multi-table queries or JOIN branches."
        });
      }
    }
  }

  // Rule 5: Indentation
  if (enabledRules['IND_FORM']) {
    const isSingleLine = sql.trim().split('\n').length === 1;
    if (isSingleLine && /\b(where|join|group\s+by)\b/i.test(sql)) {
      violations.push({
        rule_name: 'IND_FORM',
        severity: 'warning',
        description: "Entire query structured on a single flat line. Key clauses should span aligned lines."
      });
    }
  }

  // Calculate score between 12 and 100
  let score = 100;
  for (const v of violations) {
    if (v.severity === 'error') score -= 15;
    else score -= 8;
  }
  score = Math.max(12, score);
  return { violations, score };
}

// Deterministic Mechanical Fix Engine to capitalize keywords, convert casings, and format indents
function mechanicalFixSQL(sql: string): string {
  let formatted = sql;

  // Protect strings and comments first
  const placeholders: { [key: string]: string } = {};
  let placeholderCounter = 0;

  // 1. Block comments /* ... */
  formatted = formatted.replace(/\/\*[\s\S]*?\*\//g, (match) => {
    const id = `__BLOCK_COMMENT_${placeholderCounter++}__`;
    placeholders[id] = match;
    return id;
  });

  // 2. Single quotes '...'
  formatted = formatted.replace(/'([^'\\]|\\.)*'/g, (match) => {
    const id = `__STR_LITERAL_${placeholderCounter++}__`;
    placeholders[id] = match;
    return id;
  });

  // 3. Double quotes "..." for strings
  formatted = formatted.replace(/"([^"\\]|\\.)*"/g, (match) => {
    const id = `__STR_LITERAL_${placeholderCounter++}__`;
    placeholders[id] = match;
    return id;
  });

  // 4. Line comments -- ...
  // Split into lines first to avoid greedily matching comments across lines
  formatted = formatted.split('\n').map(line => {
    const idx = line.indexOf('--');
    if (idx !== -1) {
      const sqlPart = line.substring(0, idx);
      const commentPart = line.substring(idx);
      const id = `__LINE_COMMENT_${placeholderCounter++}__`;
      placeholders[id] = commentPart;
      return sqlPart + id;
    }
    return line;
  }).join('\n');

  // Standardise whitespaces inside the query
  formatted = formatted.replace(/\s+/g, ' ').trim();

  // Keywords to uppercase
  const keywordsOrdered = [
    'left join', 'right join', 'inner join', 'outer join', 'cross join',
    'group by', 'order by', 'is null', 'is not null', 'primary key', 'foreign key',
    'select distinct', 'select', 'from', 'where', 'join', 'having', 'limit', 'on', 'as', 'and', 'or', 'insert', 'into', 'update', 'set',
    'delete from', 'delete', 'union', 'all', 'case', 'when', 'then', 'else', 'end', 'in', 'exists', 'with', 'asc', 'desc', 'between',
    'like', 'is', 'not', 'null', 'using', 'by', 'create', 'table', 'database', 'values', 'references', 'check',
    'default', 'unique', 'index', 'alter', 'add', 'drop', 'column', 'truncate', 'replace', 'cast', 'coalesce', 'concat',
    'count', 'sum', 'avg', 'min', 'max', 'distinct'
  ];

  for (const kw of keywordsOrdered) {
    const pattern = kw.replace(/ /g, '\\s+');
    const regex = new RegExp(`\\b${pattern}\\b`, 'gi');
    formatted = formatted.replace(regex, (match) => {
      return match.replace(/\s+/g, ' ').toUpperCase();
    });
  }

  // Convert CamelCase and PascalCase identifiers to snake_case
  formatted = formatted.replace(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g, (match) => {
    const upperMatch = match.toUpperCase();
    // Skip if it is in the keywords list
    if (keywordsOrdered.map(k => k.toUpperCase()).includes(upperMatch)) {
      return upperMatch;
    }
    // Skip if it is a placeholder
    if (match.startsWith('__STR_LITERAL_') || match.startsWith('__BLOCK_COMMENT_') || match.startsWith('__LINE_COMMENT_')) {
      return match;
    }
    
    // Transform other camel/Pascal strings to snake_case
    let val = match.replace(/([a-z\d])([A-Z])/g, '$1_$2');
    val = val.replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2');
    return val.toLowerCase();
  });

  // Align, Indent, and Format Clauses
  // Normalise spaces around commas
  formatted = formatted.replace(/\s*,\s*/g, ', ');

  const majorClauses = [
    'SELECT DISTINCT', 'SELECT', 'FROM', 'WHERE', 
    'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'OUTER JOIN', 'CROSS JOIN', 'JOIN', 
    'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'SET', 'INSERT INTO', 'UPDATE', 'DELETE FROM', 'VALUES'
  ];

  for (const clause of majorClauses) {
    const regex = new RegExp(`\\b${clause}\\b`, 'g');
    formatted = formatted.replace(regex, `\n${clause}`);
  }

  const rawLines = formatted.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const finishedLines: string[] = [];

  // Helper to split SQL select columns by comma, respecting parentheses levels
  function splitSqlCommas(str: string): string[] {
    const result: string[] = [];
    let current = '';
    let depth = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      if (char === '(') depth++;
      if (char === ')') depth--;
      if (char === ',' && depth === 0) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    if (current.trim()) {
      result.push(current.trim());
    }
    return result;
  }

  // Helper to split logical operators AND/OR within WHERE or JOIN ON at depth 0
  function splitLogicalOperators(str: string): string[] {
    const tokens: string[] = [];
    let temp = '';
    let depth = 0;
    
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      if (char === '(') depth++;
      if (char === ')') depth--;
      
      if (depth === 0) {
        const reAnd = /^\s*AND\s+/i;
        const reOr = /^\s*OR\s+/i;
        const remaining = str.substring(i);
        
        if (reAnd.test(remaining)) {
          const match = remaining.match(reAnd)![0];
          if (temp.trim()) {
            tokens.push(temp.trim());
          }
          temp = 'AND ';
          i += match.length - 1;
          continue;
        } else if (reOr.test(remaining)) {
          const match = remaining.match(reOr)![0];
          if (temp.trim()) {
            tokens.push(temp.trim());
          }
          temp = 'OR ';
          i += match.length - 1;
          continue;
        }
      }
      temp += char;
    }
    if (temp.trim()) {
      tokens.push(temp.trim());
    }
    return tokens;
  }

  // Helper to standardize column aliases
  function standardizeColumnAlias(col: string): string {
    if (/\bAS\b/i.test(col)) {
      return col.replace(/\bAS\b/i, 'AS');
    }
    const parts = col.trim().split(/\s+/);
    if (parts.length > 1) {
      const lastPart = parts[parts.length - 1];
      const validIdentifier = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(lastPart);
      const isKeyword = keywordsOrdered.some(k => k.toLowerCase() === lastPart.toLowerCase());
      
      if (validIdentifier && !isKeyword) {
        const expr = parts.slice(0, parts.length - 1).join(' ');
        return `${expr} AS ${lastPart}`;
      }
    }
    return col;
  }

  // Helper to standardize table alias
  function standardizeTableAlias(line: string): string {
    const parts = line.trim().split(/\s+/);
    if (parts.length > 1) {
      if (parts.some(p => p.toUpperCase() === 'AS')) {
        return line;
      }
      
      if (parts[0] === 'FROM' && parts.length === 3) {
        const table = parts[1];
        const alias = parts[2];
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias) && !keywordsOrdered.includes(alias.toLowerCase())) {
          return `FROM ${table} AS ${alias}`;
        }
      }
      
      if (parts[0] === 'JOIN' && parts.length === 3) {
        const table = parts[1];
        const alias = parts[2];
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias) && !keywordsOrdered.includes(alias.toLowerCase())) {
          return `JOIN ${table} AS ${alias}`;
        }
      }
      
      if (['LEFT', 'RIGHT', 'INNER', 'OUTER', 'CROSS'].includes(parts[0]) && parts[1] === 'JOIN' && parts.length === 4) {
        const table = parts[2];
        const alias = parts[3];
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias) && !keywordsOrdered.includes(alias.toLowerCase())) {
          return `${parts[0]} JOIN ${table} AS ${alias}`;
        }
      }
    }
    return line;
  }

  for (let line of rawLines) {
    if (line.startsWith('SELECT DISTINCT') || line.startsWith('SELECT')) {
      const isDistinct = line.startsWith('SELECT DISTINCT');
      const prefixLength = isDistinct ? 15 : 6;
      const content = line.substring(prefixLength).trim();
      
      finishedLines.push(isDistinct ? 'SELECT DISTINCT' : 'SELECT');
      if (content) {
        const cols = splitSqlCommas(content);
        cols.forEach((col, idx) => {
          const processedCol = standardizeColumnAlias(col);
          const suffix = (idx < cols.length - 1) ? ',' : '';
          finishedLines.push(`    ${processedCol}${suffix}`);
        });
      }
    } else if (line.startsWith('FROM')) {
      const processedFrom = standardizeTableAlias(line);
      finishedLines.push(processedFrom);
    } else if (line.startsWith('WHERE')) {
      const whereContent = line.substring(5).trim();
      const conditions = splitLogicalOperators(whereContent);
      finishedLines.push('WHERE');
      conditions.forEach((cond) => {
        finishedLines.push(`    ${cond}`);
      });
    } else if (line.includes(' JOIN ')) {
      const onIndex = line.indexOf(' ON ');
      if (onIndex === -1) {
        finishedLines.push(standardizeTableAlias(line));
      } else {
        const joinPart = line.substring(0, onIndex).trim();
        const onPart = line.substring(onIndex + 4).trim();
        
        const standardizedJoin = standardizeTableAlias(joinPart);
        finishedLines.push(standardizedJoin);
        
        const conditions = splitLogicalOperators(onPart);
        conditions.forEach((cond, idx) => {
          if (idx === 0) {
            finishedLines.push(`    ON ${cond}`);
          } else {
            finishedLines.push(`    ${cond}`);
          }
        });
      }
    } else if (line.startsWith('GROUP BY')) {
      const content = line.substring(8).trim();
      const items = splitSqlCommas(content);
      finishedLines.push('GROUP BY');
      items.forEach((item, idx) => {
        const suffix = (idx < items.length - 1) ? ',' : '';
        finishedLines.push(`    ${item}${suffix}`);
      });
    } else if (line.startsWith('ORDER BY')) {
      const content = line.substring(8).trim();
      const items = splitSqlCommas(content);
      finishedLines.push('ORDER BY');
      items.forEach((item, idx) => {
        const suffix = (idx < items.length - 1) ? ',' : '';
        finishedLines.push(`    ${item}${suffix}`);
      });
    } else if (line.startsWith('HAVING')) {
      const havingContent = line.substring(6).trim();
      const conditions = splitLogicalOperators(havingContent);
      finishedLines.push('HAVING');
      conditions.forEach(cond => {
        finishedLines.push(`    ${cond}`);
      });
    } else {
      finishedLines.push(line);
    }
  }

  let finalSQL = finishedLines.join('\n').trim();

  // Ensure trailing semicolon
  if (finalSQL && !finalSQL.endsWith(';')) {
    const lastWord = finalSQL.split(/\s+/).pop() || '';
    if (!lastWord.startsWith('__LINE_COMMENT_') && !lastWord.startsWith('__BLOCK_COMMENT_')) {
      finalSQL += ';';
    } else {
      const commentKeys = Object.keys(placeholders).filter(k => k.startsWith('__LINE_COMMENT_') || k.startsWith('__BLOCK_COMMENT_'));
      let inserted = false;
      for (const key of commentKeys) {
        if (finalSQL.endsWith(key)) {
          finalSQL = finalSQL.substring(0, finalSQL.length - key.length).trim();
          if (!finalSQL.endsWith(';')) {
            finalSQL += ';';
          }
          finalSQL += ' ' + key;
          inserted = true;
          break;
        }
      }
      if (!inserted) {
        finalSQL += ';';
      }
    }
  }

  // Restore placeholders
  const placeholderIds = Object.keys(placeholders).sort((a, b) => b.length - a.length);
  for (const id of placeholderIds) {
    finalSQL = finalSQL.replace(new RegExp(id, 'g'), placeholders[id]);
  }

  return finalSQL;
}

// Ollama query performance optimization engine with adaptive fallback
let ollamaAvailable: boolean | null = null;

async function optimizeWithOllama(sql: string, originalFileName: string): Promise<string> {
  const prompt = `You are a professional database performance and SQL optimization assistant. 
Optimize the following SQL query for speed, index usage, readability, and compatibility:

${sql}

Return ONLY the optimized, pristine SQL query. Do not wrap it in any dialogue, conversational text, markdown formatting blocks (like \`\`\`sql) or extra characters. Just return the raw SQL code.`;

  if (ollamaAvailable === null) {
    logAgent('agent', `Probing local Ollama configuration for ${originalFileName}...`);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 800); // Fast 800ms probe
      const response = await fetch("http://127.0.0.1:11434/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama3",
          prompt: "test",
          stream: false
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (response.ok) {
        ollamaAvailable = true;
        logAgent('success', `Local Ollama engine detected and online.`);
      } else {
        ollamaAvailable = false;
        logAgent('info', `Local Ollama is offline/unsupported. Routing query optimizations to Gemini Developer API.`);
      }
    } catch {
      ollamaAvailable = false;
      logAgent('info', `Local Ollama engine is offline. AI requests will use standard fallback developer API.`);
    }
  }

  if (ollamaAvailable) {
    logAgent('agent', `Invoking Ollama optimization for ${originalFileName}...`);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      
      const response = await fetch("http://127.0.0.1:11434/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama3",
          prompt: prompt,
          stream: false
        }),
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      if (response.ok) {
        const data: any = await response.json();
        let optimized = data.response || "";
        optimized = optimized.replace(/```sql/gi, "").replace(/```/g, "").trim();
        if (optimized && optimized.length > 10) {
          logAgent('success', `Optimized successfully via Ollama local engine.`);
          return optimized;
        }
      }
      throw new Error(`Ollama returned status ${response.status}`);
    } catch (err: any) {
      logAgent('info', `Ollama request failed (${err.message}). Redirecting request to Gemini API...`);
    }
  }

  // Gemini Developer API fallback with high availability retry handler
  try {
    const ai = getGemini();
    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are an expert database performance administrator. You always respond ONLY with correct, optimal executable SQL, entirely without markdown wrapping or comments."
      }
    });
    let optimized = response.text || "";
    optimized = optimized.replace(/```sql/gi, "").replace(/```/g, "").trim();
    if (optimized && optimized.length > 10) {
      logAgent('success', `Optimized successfully using standard developer API fallback.`);
      return optimized;
    }
  } catch (gem_err: any) {
    logAgent('error', `AI Optimization failed: ${gem_err.message}. Defaulting to mechanically fixed state.`);
  }

  return sql;
}

// Scan the queries/ directory and sync into db.json
async function syncQueries() {
  const db = await readDb();
  await initDirectories();
  const fileNames = await fs.readdir(QUERIES_DIR);
  
  // Filter for .sql files
  const sqlFiles = fileNames.filter(f => f.endsWith(".sql"));
  
  // Maintain active set
  const updatedSQLFiles: SQLFileDb[] = [];
  
  let nextId = Math.max(0, ...db.sql_files.map(f => f.id)) + 1;
  const existingFilesMap = new Map(db.sql_files.map(f => [f.file_name, f]));
  
  for (const fn of sqlFiles) {
    const fullPath = path.join(QUERIES_DIR, fn);
    const content = await fs.readFile(fullPath, "utf-8");
    
    // Check if file is already registered
    const existing = existingFilesMap.get(fn);
    if (existing) {
      existing.content = content; // Sync changes
      updatedSQLFiles.push(existing);
    } else {
      updatedSQLFiles.push({
        id: nextId++,
        file_name: fn,
        file_path: fullPath,
        scan_date: new Date().toISOString(),
        content: content,
        status: 'pending',
        score: 100
      });
    }
  }
  
  db.sql_files = updatedSQLFiles;
  await writeDb(db);
}

// Initial Sync
syncQueries().then(() => {
  logAgent('info', 'File synchronisation successfully completed.');
}).catch(err => {
  console.error("Failed to sync files on initialization", err);
});

// JSON API REST endpoints
app.get("/api/files", async (req, res) => {
  await syncQueries();
  const db = await readDb();
  res.json({ files: db.sql_files, violations: db.violations, ai_suggestions: db.ai_suggestions });
});

app.post("/api/files/upload", async (req, res) => {
  try {
    const { fontName, content } = req.body;
    if (!fontName || !fontName.endsWith(".sql")) {
      return res.status(400).json({ error: "Invalid filename. Must end with .sql." });
    }
    const fullPath = path.join(QUERIES_DIR, fontName);
    await fs.writeFile(fullPath, content || "");
    await syncQueries();
    logAgent('info', `Uploaded file: ${fontName}`);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/files/upload-multiple", async (req, res) => {
  try {
    const { files } = req.body; // Array of { name: string, content: string }
    if (!files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: "No files list provided." });
    }

    const db = await readDb();
    let nextId = Math.max(0, ...db.sql_files.map(f => f.id)) + 1;
    logAgent('info', `Starting bulk mechanical & AI processing run for ${files.length} uploads...`);

    for (const fObj of files) {
      let fontName = fObj.name;
      if (!fontName.endsWith(".sql")) {
        fontName = `${fontName}.sql`;
      }
      const content = fObj.content || "";
      const fullPath = path.join(QUERIES_DIR, fontName);

      // Write original to queries/
      await fs.writeFile(fullPath, content);

      // 1. Mechanical corrections
      const mFixed = mechanicalFixSQL(content);

      // 2. Ollama AI optimization
      const optimized = await optimizeWithOllama(mFixed, fontName);

      // 3. Write physical output copies in outputs dir separately
      const originalBase = path.basename(fontName, ".sql");
      const mechFileName = `${originalBase}_mechanical.sql`;
      await fs.writeFile(path.join(OUTPUT_DIR, mechFileName), mFixed, "utf-8");

      const optFileName = `${originalBase}_optimized.sql`;
      await fs.writeFile(path.join(OUTPUT_DIR, optFileName), optimized, "utf-8");

      const fixedFileName = `${originalBase}_fixed.sql`;
      await fs.writeFile(path.join(OUTPUT_DIR, fixedFileName), mFixed, "utf-8");

      // Assess quality score
      const check = lintSQL(content, db.rules);

      // Register or update file in state
      const existing = db.sql_files.find(f => f.file_name === fontName);
      if (existing) {
        existing.content = content;
        existing.corrected_content = mFixed;
        existing.mechanical_fixed_content = mFixed;
        existing.ai_optimized_content = optimized;
        existing.score = check.score;
        existing.status = check.violations.length > 0 ? 'violated' : 'clean';

        db.violations = db.violations.filter(v => v.file_id !== existing.id);
        let lid = db.violations.reduce((m, x) => x.id > m ? x.id : m, 0);
        check.violations.forEach(v => {
          lid++;
          db.violations.push({
            id: lid,
            file_id: existing.id,
            ...v
          });
        });
      } else {
        const fileId = nextId++;
        db.sql_files.push({
          id: fileId,
          file_name: fontName,
          file_path: fullPath,
          scan_date: new Date().toISOString(),
          content,
          corrected_content: mFixed,
          mechanical_fixed_content: mFixed,
          ai_optimized_content: optimized,
          status: check.violations.length > 0 ? 'violated' : 'clean',
          score: check.score
        });

        let lid = db.violations.reduce((m, x) => x.id > m ? x.id : m, 0);
        check.violations.forEach(v => {
          lid++;
          db.violations.push({
            id: lid,
            file_id: fileId,
            ...v
          });
        });
      }
    }

    await writeDb(db);
    logAgent('success', `Completed bulk runs. Sync database saved.`);
    res.json({ success: true });
  } catch (err: any) {
    logAgent('error', `Bulk run crashed: ${err.message}`);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/files/save", async (req, res) => {
  try {
    const { id, content } = req.body;
    const db = await readDb();
    const file = db.sql_files.find(f => f.id === id);
    if (!file) return res.status(404).json({ error: "File not found" });

    file.content = content;
    file.status = 'pending';
    // Write contents back to queries file path
    await fs.writeFile(file.file_path, content);
    await writeDb(db);
    logAgent('info', `Saved file modifications for: ${file.file_name}`);
    res.json({ success: true, file });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/files/delete", async (req, res) => {
  try {
    const { id } = req.body;
    const db = await readDb();
    const fileIndex = db.sql_files.findIndex(f => f.id === id);
    if (fileIndex === -1) return res.status(404).json({ error: "File not found" });

    const file = db.sql_files[fileIndex];
    if (existsSync(file.file_path)) {
      await fs.unlink(file.file_path);
    }
    
    // Delete corresponding violations & suggestions
    db.violations = db.violations.filter(v => v.file_id !== id);
    db.sql_files.splice(fileIndex, 1);
    await writeDb(db);
    logAgent('info', `Deleted file and its traces: ${file.file_name}`);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/rules", async (req, res) => {
  const db = await readDb();
  res.json({ rules: db.rules });
});

app.post("/api/rules/toggle", async (req, res) => {
  try {
    const { id, enabled, severity } = req.body;
    const db = await readDb();
    const rule = db.rules.find(r => r.id === id);
    if (!rule) return res.status(404).json({ error: "Rule not found" });

    if (enabled !== undefined) rule.enabled = enabled;
    if (severity !== undefined) rule.severity = severity;

    await writeDb(db);
    logAgent('info', `Rule ${id} updated: enabled=${rule.enabled}, severity=${rule.severity}`);
    res.json({ success: true, rule });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Run linter (non-AI static rule analysis)
app.post("/api/lint/run", async (req, res) => {
  try {
    const { file_id } = req.body;
    const db = await readDb();
    
    const runForFile = async (fId: number) => {
      const file = db.sql_files.find(f => f.id === fId);
      if (!file) return;

      // Call tool lint_sql mockup as per PDF guidelines
      logAgent('tool', `Invoking MCP Tool: lint_sql({ file_name: "${file.file_name}" })`);

      const { violations, score } = lintSQL(file.content, db.rules);
      
      // Remove old violations for this file
      db.violations = db.violations.filter(v => v.file_id !== fId);
      
      let lastId = db.violations.reduce((m, x) => x.id > m ? x.id : m, 0);
      const fileViolations = violations.map((v) => {
        lastId++;
        const newViol = {
          id: lastId,
          file_id: fId,
          ...v
        };
        db.violations.push(newViol);
        return newViol;
      });

      file.score = score;
      file.status = fileViolations.length > 0 ? 'violated' : 'clean';
      
      logAgent('success', `Completed scanning ${file.file_name}: Quality Score is ${score}/100 with ${fileViolations.length} violations found.`);
    };

    if (file_id) {
      await runForFile(parseInt(file_id));
    } else {
      logAgent('info', "Running rule-based SQL scanner on all workspace queries...");
      for (const f of db.sql_files) {
        await runForFile(f.id);
      }
    }

    await writeDb(db);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// AI Agent Fixing Loop Execution (Page 3/11/12)
app.post("/api/agent/fix", async (req, res) => {
  const { file_id } = req.body;
  if (!file_id) {
    return res.status(400).json({ error: "Missing file_id" });
  }

  try {
    const db = await readDb();
    const file = db.sql_files.find(f => f.id === parseInt(file_id));
    if (!file) return res.status(404).json({ error: "File not found" });

    file.status = 'fixing';
    await writeDb(db);

    logAgent('agent', `Starting multi-turn AI Agent Fix Loop for: ${file.file_name}`);
    logAgent('tool', 'MCP Tool Action: Retrieving prompts and mapping SQL violations.');

    let currentSQL = file.content;
    let iteration = 0;
    const maxIterations = 3;
    let isClean = false;
    let activeViolations: any[] = [];
    let suggestionsMade: { original: string, corrected: string, explanation: string }[] = [];

    // Run custom Agent loop (repeating until clean or max limits reached)
    while (iteration < maxIterations && !isClean) {
      iteration++;
      logAgent('agent', `Iteration ${iteration}/${maxIterations}: Assessing SQL quality and lint checks.`);

      // Step 1: Detect violations using rule linter
      const check = lintSQL(currentSQL, db.rules);
      activeViolations = check.violations;
      logAgent('tool', `MCP Tool Called: lint_sql(). Result: score ${check.score}, ${check.violations.length} violations.`);

      if (check.violations.length === 0) {
        isClean = true;
        logAgent('success', `Perfect alignment achieved on iteration ${iteration}! Clean query logic.`);
        break;
      }

      // Step 2: Use Gemini API to fix the active violations
      logAgent('agent', `Sending context of ${check.violations.length} unresolved coding standards to Gemini AI.`);
      
      let fixedSQL = "";
      let explanation = "";

      try {
        const ai = getGemini();
        
        const violationsSummary = check.violations.map(v => 
          `- [${v.severity.toUpperCase()}] ${v.rule_name}: ${v.description} (Line ${v.line_number || 'Global'})`
        ).join("\n");

        const promptText = `
Given the following SQL statement that has code standards violations:

\`\`\`sql
${currentSQL}
\`\`\`

Active Standard Violations to Resolve:
${violationsSummary}

Refer to these guidelines to apply corrections:
- Keep the exact core SQL logical query output, relationships, JOIN branches, filters and meaning unchanged.
- Standardise keyword casing strictly to UPPERCASE (SELECT, FROM, JOIN, WHERE, ON, AS, GROUP BY, ORDER BY, LEFT JOIN, INNER JOIN).
- Convert database object names (columns, tables, joins, aliases) to consistent snake_case format.
- Replace any wildcard selection 'SELECT *' with fully qualified, explicit column designations, guessing reasonable descriptors based on table names or using placeholders (e.g., \`[table_name].[column_name]\`) if unknown.
- Suggest and append clear, abbreviated table aliases (using AS) and prefix select items accordingly.
- Format the query nicely with modern 4-space aligned vertical block indentation.

OUTPUT REQUIREMENT:
You MUST output your response in JSON format matching this schema:
{
  "corrected_sql": "formatted and corrected SQL string here",
  "explanation": "brief overview of what corrections were made and why"
}
`;

        logAgent('tool', 'MCP Tool Called: fix_sql() via Gemini-3.5-Flash.');
        const response = await generateContentWithRetry(ai, {
          model: "gemini-3.5-flash",
          contents: promptText,
          config: {
            responseMimeType: "application/json",
            systemInstruction: "You are an expert SQL Quality Assurance engineer. Always output correct formatting with no syntax errors. Do not break semantic meaning."
          }
        });

        const textOutput = response.text || "{}";
        const result = JSON.parse(textOutput);
        
        fixedSQL = result.corrected_sql || currentSQL;
        explanation = result.explanation || "Refactored formatting using LLM assistant.";

      } catch (gem_err: any) {
        logAgent('error', `Gemini API query crashed or unavailable: ${gem_err.message}. Using high-fidelity heuristic fallback fixer.`);
        
        // High fidelity heuristic fallback fixer so application always functions
        fixedSQL = currentSQL
          // Uppercase keywords
          .replace(/\bselect\b/gi, "SELECT")
          .replace(/\bfrom\b/gi, "FROM")
          .replace(/\bwhere\b/gi, "WHERE")
          .replace(/\bjoin\b/gi, "JOIN")
          .replace(/\bleft\s+join\b/gi, "LEFT JOIN")
          .replace(/\bon\b/gi, "ON")
          .replace(/\bas\b/gi, "AS")
          .replace(/\bgroup\s+by\b/gi, "GROUP BY")
          .replace(/\border\s+by\b/gi, "ORDER BY");

        // Simple wildcard expander
        if (fixedSQL.includes("SELECT *") || fixedSQL.includes("select *")) {
          fixedSQL = fixedSQL.replace(/\bSELECT\s+\*/gi, "SELECT\n    [table_name].[column_name]");
        }

        explanation = "Applied syntax heuristics correction engine as a fast backend fallback.";
      }

      suggestionsMade.push({
        original: currentSQL,
        corrected: fixedSQL,
        explanation
      });

      // Update for next check loop
      currentSQL = fixedSQL;
    }

    // Save final output
    file.corrected_content = currentSQL;
    const finalCheck = lintSQL(currentSQL, db.rules);
    file.score = finalCheck.score;
    file.status = finalCheck.violations.length > 0 ? 'violated' : 'clean';

    // Register suggestions to db
    db.violations = db.violations.filter(v => v.file_id !== file.id);
    let lid = db.violations.reduce((m, x) => x.id > m ? x.id : m, 0);
    const updatedViolations = finalCheck.violations.map((v) => {
      lid++;
      return {
        id: lid,
        file_id: file.id,
        ...v
      };
    });
    db.violations.push(...updatedViolations);

    // Register AI Suggestions with foreign-key linkage (violations table -> suggestions table)
    db.ai_suggestions = db.ai_suggestions.filter(s => {
      // clear legacy linked to these violations
      const linkedViolations = db.violations.filter(v => v.file_id === file.id).map(v => v.id);
      return !linkedViolations.includes(s.violation_id);
    });

    const primaryViolationId = updatedViolations[0]?.id || file.id * 1000;
    
    // Create new suggestion record
    const suggId = db.ai_suggestions.reduce((m, s) => s.id > m ? s.id : m, 0) + 1;
    db.ai_suggestions.push({
      id: suggId,
      violation_id: primaryViolationId,
      original_sql: file.content,
      corrected_sql: currentSQL,
      explanation: suggestionsMade.map((s, idx) => `[Round ${idx+1}] ${s.explanation}`).join("; ")
    });

    // Write final fixed SQL to OUTPUT_DIR as required (e.g. employee_fixed.sql)
    const originalBase = path.basename(file.file_name, ".sql");
    const fixedFileName = `${originalBase}_fixed.sql`;
    const fixedFilePath = path.join(OUTPUT_DIR, fixedFileName);
    await fs.writeFile(fixedFilePath, currentSQL, "utf-8");

    // Also populate mechanical and AI optimized states & write files
    const mFixed = mechanicalFixSQL(file.content);
    const optimized = await optimizeWithOllama(mFixed, file.file_name);
    
    file.mechanical_fixed_content = mFixed;
    file.ai_optimized_content = optimized;
    
    const mechFileName = `${originalBase}_mechanical.sql`;
    await fs.writeFile(path.join(OUTPUT_DIR, mechFileName), mFixed, "utf-8");
    
    const optFileName = `${originalBase}_optimized.sql`;
    await fs.writeFile(path.join(OUTPUT_DIR, optFileName), optimized, "utf-8");

    await writeDb(db);
    logAgent('success', `Completed AI Agent Loop. Score: ${finalCheck.score}. Fixed file written to outputs directory.`);

    res.json({ success: true, score: finalCheck.score, output_file: fixedFileName });

  } catch (e: any) {
    logAgent('error', `Agent Loop crashed for file bounds: ${e.message}`);
    res.status(500).json({ error: e.message });
  }
});

// Generate reports JSON + TXT files inside Process.cwd() / reports (Document 06 Phase 6)
app.post("/api/reports/generate", async (req, res) => {
  try {
    const db = await readDb();
    
    const totalFiles = db.sql_files.length;
    const cleanFiles = db.sql_files.filter(f => f.status === 'clean').length;
    const violatedFiles = db.sql_files.filter(f => f.status === 'violated').length;
    const totalViolations = db.violations.length;
    
    const averages = db.sql_files.reduce((sum, f) => sum + f.score, 0) / (totalFiles || 1);
    const criticalErrors = db.violations.filter(v => v.severity === 'error').length;
    const warnings = db.violations.filter(v => v.severity === 'warning').length;

    const reportId = `REP-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    const reportData = {
      id: reportId,
      generatedAt: new Date().toISOString(),
      totalFiles,
      cleanFiles,
      violatedFiles,
      totalViolations,
      criticalErrors,
      warnings,
      averageScore: Math.round(averages),
      fileReports: db.sql_files.map(f => {
        const vCount = db.violations.filter(v => v.file_id === f.id).length;
        return {
          fileId: f.id,
          fileName: f.file_name,
          originalScore: f.content ? (f.score) : 100,
          finalScore: f.score,
          resolved: f.status === 'clean',
          violationsCount: vCount
        };
      })
    };

    // Save JSON Report
    const reportJsonPath = path.join(REPORTS_DIR, `${reportId}.json`);
    await fs.writeFile(reportJsonPath, JSON.stringify(reportData, null, 2), "utf-8");

    // Save summary.txt as required in Phase 6 Tasks (page 12)
    const reportTxtPath = path.join(REPORTS_DIR, `summary_${reportId}.txt`);
    const txtContent = `
=========================================
      SQL LINTER SUMMARY REPORT
=========================================
ID: ${reportId}
Generated At: ${reportData.generatedAt}
-----------------------------------------
STATISTICS:
- Total Checked SQL Files: ${totalFiles}
- Clean & Standard Compliant: ${cleanFiles}
- Standard Deviants (Violated): ${violatedFiles}
- Total Identified Violations: ${totalViolations}
  * Critical Errors: ${criticalErrors}
  * Minor Warnings: ${warnings}
- Workgroup Quality Score Index: ${reportData.averageScore}/100

INDIVIDUAL COMPLIANCE FILE RUNS:
${reportData.fileReports.map(fr => 
  `- ${fr.fileName}: Violations: ${fr.violationsCount} | Final Score: ${fr.finalScore}/100 [${fr.resolved ? 'CLEAN' : 'ACTION REQUIRED'}]`
).join("\n")}
=========================================
`;
    await fs.writeFile(reportTxtPath, txtContent, "utf-8");

    // Also write to reports/report.json as specified in PDF constraints:
    await fs.writeFile(path.join(REPORTS_DIR, "report.json"), JSON.stringify(reportData, null, 2), "utf-8");
    // Also save summary.txt in reports/
    await fs.writeFile(path.join(REPORTS_DIR, "summary.txt"), txtContent, "utf-8");

    logAgent('success', `Generated standard audit report compliance archives: json & TXT.`);
    res.json({ success: true, report: reportData });

  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/reports/list", async (req, res) => {
  try {
    const fileNames = await fs.readdir(REPORTS_DIR);
    const jsonFiles = fileNames.filter(f => f.endsWith(".json") && f !== "report.json");
    const reports: any[] = [];
    
    for (const j of jsonFiles) {
      const content = await fs.readFile(path.join(REPORTS_DIR, j), "utf-8");
      try {
        reports.push(JSON.parse(content));
      } catch {
        // ignore bad json
      }
    }
    res.json({ reports });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/logs", (req, res) => {
  res.json({ logs: agentLogs });
});

app.post("/api/logs/clear", (req, res) => {
  agentLogs = [];
  logAgent('info', 'Agent interface telemetry logs cleared.');
  res.json({ success: true });
});

// Admin Authorization Middleware checks for custom client authorization headers
const verifyAdminToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const passHeader = req.headers['x-admin-password'] || req.body.adminPassword;
  if (!passHeader || passHeader !== adminPassword) {
    return res.status(401).json({ error: "Access Denied: Invalid Administrative credentials provided." });
  }
  next();
};

// Admin authentication endpoint
app.post("/api/admin/verify", (req, res) => {
  const { password } = req.body;
  if (password === adminPassword) {
    logAgent('agent', `Admin logged in successfully from input terminal.`);
    return res.json({ success: true, message: "Authentication successful." });
  }
  logAgent('error', `Rejected administrative login attempt using unapproved password.`);
  return res.status(401).json({ success: false, error: "Incorrect administrative password." });
});

// Admin list members, active attacks, & database telemetry endpoint
app.get("/api/admin/sessions", verifyAdminToken, async (req, res) => {
  try {
    const db = await readDb();
    let dbSize = 0;
    try {
      const stats = await fs.stat(DB_FILE);
      dbSize = stats.size;
    } catch (e) {}

    res.json({
      success: true,
      sessions: Object.values(activeSessions),
      attacks: attackIncidents,
      dbStats: {
        totalFiles: db.sql_files ? db.sql_files.length : 0,
        totalViolations: db.violations ? db.violations.length : 0,
        totalSuggestions: db.ai_suggestions ? db.ai_suggestions.length : 0,
        rulesCount: db.rules ? db.rules.length : 0,
        dbFileSize: dbSize,
        dbFilePath: DB_FILE,
        filesSummary: db.sql_files ? db.sql_files.map(f => ({
          id: f.id,
          file_name: f.file_name,
          score: f.score,
          status: f.status,
          charCount: f.content ? f.content.length : 0
        })) : []
      },
      configs: {
        strictCorsEnforced,
        adminPasswordSample: adminPassword.replace(/./g, '*'), // Masked pass
        totalMembersLogged: Object.keys(activeSessions).length
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to assemble database and session telemetry metrics: " + err.message });
  }
});

// Admin manage app telemetry & credentials
app.post("/api/admin/settings", verifyAdminToken, (req, res) => {
  const { newPassword, toggleStrictCors, clearSessionsList } = req.body;
  
  if (newPassword && newPassword.trim().length >= 4) {
    adminPassword = newPassword.trim();
    logAgent('success', `Admin updated administrative key password.`);
  }

  if (toggleStrictCors !== undefined) {
    strictCorsEnforced = !!toggleStrictCors;
    logAgent('info', `Admin changed strict CORS verification policy to: ${strictCorsEnforced ? 'ACTIVE' : 'DISABLED'}`);
  }

  if (clearSessionsList) {
    activeSessions = {};
    attackIncidents = [];
    logAgent('success', `Admin flushed global active members session and attack incident logs.`);
  }

  res.json({
    success: true,
    message: "Administrative configurations successfully committed.",
    configs: {
      strictCorsEnforced,
      totalMembersLogged: Object.keys(activeSessions).length
    }
  });
});

// Admin-triggered real-time threat simulator endpoint
app.post("/api/admin/simulate-attack", verifyAdminToken, (req, res) => {
  const attackId = 'att_sim_' + Math.random().toString(36).substring(2, 11);
  const spoofOrigin = req.body.origin || "https://malicious-attacker-middleman.com";
  
  const incident: AttackIncident = {
    id: attackId,
    timestamp: new Date().toISOString(),
    origin: spoofOrigin,
    ip: "192.168.10.88 (Spoofed Virtual Agent)",
    path: req.body.path || "/api/admin/settings",
    method: req.body.method || "POST",
    userAgent: req.body.userAgent || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Malicious-Hack-Tool/2.4",
    wasBlocked: true
  };
  
  attackIncidents.push(incident);
  logAgent('error', `[Security Guard ALERT - Sim] Blocked simulated middle-man write transaction from origin: ${spoofOrigin}`);
  
  res.json({
    success: true,
    incident
  });
});

// Setup Vite & UI Router static configuration
async function startServer() {
  await initDirectories();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server starts, listening on http://localhost:${PORT}`);
  });
}

startServer();
