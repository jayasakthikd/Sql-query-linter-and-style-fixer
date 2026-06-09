# AI Prompt Documentation

This file documents the core prompts used by the AI-powered SQL Quality Assurance agent to detect violations, refactor queries, and standardise formatting.

## Prompt 1: Identify SQL Coding Standard Violations
Identify coding standard violations in any SQL query. Scan for:
- Use of `SELECT *` without explicit column names.
- Incorrect keyword casing (non-capitalized SQL keywords like `select`, `from`, `where`).
- Non-standard indentation and alignment.
- Missing explicit table/join aliases.
- Non-snake_case object names (e.g. camelCase or PascalCase).

## Prompt 2: Refactor SQL Query while Preserving Functional Logic
Refactor complex SQL queries to modern standard formatting, ensuring that semantic logic, joins, filtering constraints, and query meaning are fully preserved.

## Prompt 3: Replace SELECT * with Explicit Column Names
Identify the tables and joins in the query and suggest replacement of the wildcards (`SELECT *`) with explicit, qualified column name listings. If accurate schema is not known, suggest standard placeholder columns or clearly indicate placeholders like `[table_name].[column_name]`.

## Prompt 4: Convert SQL Object Names to snake_case
Find all database object names (tables, columns, views, indexes) in the given query formatted in PascalCase, camelCase, or kebab-case, and translate them to consistent lowercase `snake_case`.

## Prompt 5: Suggest Meaningful Aliases for Tables and Joins
Examine the table names and joins in the query; generate high-context, single-character or short-abbreviated aliases (e.g. `users AS u`, `order_items AS oi`), and rewrite all projection and condition column references to use these new aliases.

## Prompt 6: Fix Indentation and Formatting Issues
Reformat the SQL queries according to pristine industry standard code styles:
- One main keyword per line (SELECT, FROM, JOIN, WHERE, GROUP BY, ORDER BY).
- 4-space aligned indents.
- Commas prefixed or post-fixed cleanly.
- Consistent line breaks.
