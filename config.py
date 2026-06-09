# config.py
# Confidential - SQL Query Linter & Style Fixer Configuration

import os
from pathlib import Path

# Base Paths
PROJECT_ROOT = Path(__file__).parent.resolve()
QUERIES_DIR = PROJECT_ROOT / "queries"
OUTPUT_DIR = PROJECT_ROOT / "output"
REPORTS_DIR = PROJECT_ROOT / "reports"

# Ensure dirs exist
for directory in [QUERIES_DIR, OUTPUT_DIR, REPORTS_DIR]:
    directory.mkdir(parents=True, exist_ok=True)

# API Keys
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

# Standard Lint Rules Definition
LINT_RULES = {
    "SEL_ALL": {
        "name": "Avoid SELECT *",
        "severity": "error",
        "description": "Wildcard select queries require explicit column qualification list."
    },
    "KEY_CASE": {
        "name": "Keyword Capitalisation",
        "severity": "warning",
        "description": "SQL reserved keywords (SELECT, FROM, WHERE, etc.) must be in UPPERCASE."
    },
    "OBJ_CASE": {
        "name": "snake_case Identifier Names",
        "severity": "warning",
        "description": "Standard column and table names must be lowercase snake_case."
    },
    "TAB_ALIAS": {
        "name": "Explicit Table Aliasing",
        "severity": "warning",
        "description": "Multi-table or joining queries require AS abbreviation table labels."
    },
    "IND_FORM": {
        "name": "Indentation Formatting Alignment",
        "severity": "warning",
        "description": "Clauses should be broke vertically on separate lines and aligned neatly."
    }
}
