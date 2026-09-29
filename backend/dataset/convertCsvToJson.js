const fs = require('fs');
const path = require('path');

const CSV_FILE = path.join(__dirname, 'questions_dataset.csv');
const JSON_FILE = path.join(__dirname, 'problems.json');

/**
 * Simple robust CSV parser handling quoted fields containing commas & newlines
 */
function parseCSV(content) {
  const lines = [];
  let currentLine = [];
  let currentToken = '';
  let insideQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentToken += '"';
        i++; // skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentLine.push(currentToken);
      currentToken = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentLine.push(currentToken);
      if (currentLine.some(cell => cell.trim().length > 0)) {
        lines.push(currentLine);
      }
      currentLine = [];
      currentToken = '';
    } else {
      currentToken += char;
    }
  }

  if (currentToken || currentLine.length > 0) {
    currentLine.push(currentToken);
    if (currentLine.some(cell => cell.trim().length > 0)) {
      lines.push(currentLine);
    }
  }

  return lines;
}

function convertCsvToProblemsJson() {
  if (!fs.existsSync(CSV_FILE)) {
    console.error(`CSV file not found at ${CSV_FILE}`);
    return;
  }

  console.log('Reading CSV dataset file...');
  const csvText = fs.readFileSync(CSV_FILE, 'utf-8');
  const rows = parseCSV(csvText);

  if (rows.length < 2) {
    console.error('CSV dataset empty or header only.');
    return;
  }

  const header = rows[0].map(h => h.trim());
  console.log('Header columns:', header);

  const problems = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 4) continue;

    const [id, title, description, difficulty_level, created_at, updated_at, examplesRaw, constraintsRaw, testCasesRaw] = row;

    if (!title || !description) continue;

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    // Parse JSON fields safely
    let sampleTestCases = [];
    let secretTestCases = [];
    let constraintsStr = constraintsRaw || '';

    try {
      if (examplesRaw) {
        const parsedEx = JSON.parse(examplesRaw);
        sampleTestCases = parsedEx.map((ex, idx) => ({
          testCaseIndex: idx + 1,
          input: typeof ex.input === 'object' ? JSON.stringify(ex.input) : String(ex.input || ''),
          expectedOutput: typeof ex.output === 'object' ? JSON.stringify(ex.output) : String(ex.output ?? '')
        }));
      }
    } catch (e) {
      sampleTestCases = [];
    }

    try {
      if (testCasesRaw) {
        const parsedTc = JSON.parse(testCasesRaw);
        secretTestCases = parsedTc.map((tc, idx) => ({
          testCaseIndex: idx + 1,
          input: typeof tc.input === 'object' ? JSON.stringify(tc.input) : String(tc.input || ''),
          expectedOutput: typeof tc.expected_output === 'object' ? JSON.stringify(tc.expected_output) : String(tc.expected_output ?? '')
        }));
      }
    } catch (e) {
      secretTestCases = sampleTestCases;
    }

    try {
      if (constraintsRaw && constraintsRaw.startsWith('[')) {
        const parsedCons = JSON.parse(constraintsRaw);
        constraintsStr = parsedCons.join('\n');
      }
    } catch (e) {
      constraintsStr = constraintsRaw || '';
    }

    // Fallback if secret test cases empty
    if (secretTestCases.length === 0) {
      secretTestCases = sampleTestCases;
    }

    problems.push({
      id: `prob_${id || i}`,
      title,
      slug,
      difficulty: difficulty_level || 'Medium',
      category: 'Algorithms',
      description,
      constraints: constraintsStr,
      inputFormat: 'JSON / Standard format as specified in problem description.',
      outputFormat: 'Standard format matching expected output.',
      sampleTestCases,
      secretTestCases
    });
  }

  console.log(`Successfully parsed ${problems.length} problems from CSV!`);

  fs.writeFileSync(JSON_FILE, JSON.stringify(problems, null, 2), 'utf-8');
  console.log(`Updated ${JSON_FILE} with ${problems.length} problems.`);
}

convertCsvToProblemsJson();
