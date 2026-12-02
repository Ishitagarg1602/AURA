const path = require('path');
const Parser = require('web-tree-sitter');

class IIAAstEngine {
  constructor() {
    this.initialized = false;
    this.initPromise = null;
    this.javaLang = null;
    this.cppLang = null;
  }

  async init() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await Parser.init();
      const wasmDir = path.join(__dirname, '..', '..', 'node_modules', 'tree-sitter-wasms', 'out');
      this.javaLang = await Parser.Language.load(path.join(wasmDir, 'tree-sitter-java.wasm'));
      this.cppLang = await Parser.Language.load(path.join(wasmDir, 'tree-sitter-cpp.wasm'));
      this.initialized = true;
    })();

    return this.initPromise;
  }

  /**
   * Parses Java or C++ code with Tree-sitter and checks Intention-Implementation Alignment (IIA).
   */
  async analyze({ code = '', language = 'JAVA', statedPlan = '' }) {
    await this.init();

    const normLang = String(language || 'JAVA').toUpperCase() === 'CPP' ? 'CPP' : 'JAVA';
    const parser = new Parser();
    parser.setLanguage(normLang === 'CPP' ? this.cppLang : this.javaLang);

    const tree = parser.parse(code || '');
    const metrics = this._extractAstMetrics(tree.rootNode, normLang, code);
    const mismatches = this._detectPlanMismatches(metrics, statedPlan, normLang);

    let alignmentScore = 100;
    for (const m of mismatches) {
      alignmentScore -= m.severity === 'high' ? 35 : m.severity === 'medium' ? 20 : 10;
    }
    if (metrics.syntaxErrors.length > 0) {
      alignmentScore -= Math.min(30, metrics.syntaxErrors.length * 10);
    }
    alignmentScore = Math.max(0, alignmentScore);

    return {
      language: normLang,
      astParser: 'web-tree-sitter',
      astMetrics: metrics,
      statedPlan: statedPlan || '',
      aligned: mismatches.length === 0 && metrics.syntaxErrors.length === 0,
      alignmentScore,
      mismatches
    };
  }

  _extractAstMetrics(rootNode, normLang, code) {
    let maxLoopDepth = 0;
    let loopCount = 0;
    let pointerOrRefOps = 0;
    let recursionDetected = false;
    const syntaxErrors = [];
    const functionNames = new Set();
    const calledNames = new Set();
    const loopLines = [];

    const LOOP_TYPES = new Set([
      'for_statement',
      'enhanced_for_statement',
      'for_range_loop',
      'while_statement',
      'do_statement'
    ]);

    const walk = (node, currentLoopDepth) => {
      if (!node) return;

      if (node.type === 'ERROR' || node.isMissing) {
        syntaxErrors.push({
          line: node.startPosition.row + 1,
          column: node.startPosition.column + 1,
          type: node.isMissing ? 'MISSING_TOKEN' : 'SYNTAX_ERROR'
        });
      }

      let nextLoopDepth = currentLoopDepth;
      if (LOOP_TYPES.has(node.type)) {
        loopCount++;
        nextLoopDepth = currentLoopDepth + 1;
        if (nextLoopDepth > maxLoopDepth) {
          maxLoopDepth = nextLoopDepth;
        }
        loopLines.push({ type: node.type, depth: nextLoopDepth, line: node.startPosition.row + 1 });
      }

      // Pointer / reference tracking (primarily C++)
      if (
        normLang === 'CPP' &&
        (node.type === 'pointer_declarator' ||
          node.type === 'pointer_expression' ||
          node.type === 'field_expression')
      ) {
        if (node.type !== 'field_expression' || node.text.includes('->')) {
          pointerOrRefOps++;
        }
      }

      // Function / method declarations & calls for recursion check
      if (node.type === 'method_declaration' || node.type === 'function_definition') {
        const nameNode = node.childForFieldName('name') || node.childForFieldName('declarator');
        if (nameNode) {
          const fnName = nameNode.text.split('(')[0].trim();
          if (fnName) functionNames.add(fnName);
        }
      }

      if (node.type === 'method_invocation' || node.type === 'call_expression') {
        const fnNode = node.childForFieldName('name') || node.childForFieldName('function');
        if (fnNode) {
          calledNames.add(fnNode.text.trim());
        }
      }

      for (let i = 0; i < node.childCount; i++) {
        walk(node.child(i), nextLoopDepth);
      }
    };

    walk(rootNode, 0);

    for (const fn of functionNames) {
      if (calledNames.has(fn)) {
        recursionDetected = true;
        break;
      }
    }

    const dataStructuresDetected = [];
    const dsPatterns = [
      'HashMap', 'HashSet', 'TreeMap', 'PriorityQueue', 'Stack', 'Queue', 'ArrayDeque',
      'unordered_map', 'unordered_set', 'vector', 'priority_queue', 'deque', 'map', 'set'
    ];
    for (const ds of dsPatterns) {
      if (new RegExp(`\\b${ds}\\b`).test(code)) {
        dataStructuresDetected.push(ds);
      }
    }

    const estimatedComplexity =
      maxLoopDepth >= 3 ? 'O(N^3) or higher'
        : maxLoopDepth === 2 ? 'O(N^2)'
          : maxLoopDepth === 1 ? 'O(N)'
            : recursionDetected ? 'Recursive' : 'O(1)';

    return {
      maxLoopDepth,
      loopCount,
      loopLines,
      pointerOrRefOps,
      recursionDetected,
      dataStructuresDetected,
      estimatedComplexity,
      syntaxErrors
    };
  }

  _detectPlanMismatches(metrics, statedPlan = '', normLang) {
    const mismatches = [];
    const plan = String(statedPlan || '').toLowerCase();

    if (metrics.maxLoopDepth >= 3) {
      mismatches.push({
        type: 'EXCESSIVE_LOOP_NESTING',
        severity: 'high',
        message: `AST detected ${metrics.maxLoopDepth} levels of nested loops (${metrics.estimatedComplexity}). This will likely TLE on large inputs.`,
        lineNumber: (metrics.loopLines.find(l => l.depth >= 3) || {}).line || 1
      });
    }

    if (!plan.trim()) {
      return mismatches;
    }

    // Plan says O(n) / linear / single pass / hash map, but AST has nested loops
    if (
      (plan.includes('o(n)') || plan.includes('linear') || plan.includes('single pass') || plan.includes('hashmap') || plan.includes('hash map')) &&
      metrics.maxLoopDepth >= 2
    ) {
      mismatches.push({
        type: 'COMPLEXITY_INTENT_MISMATCH',
        severity: 'high',
        message: `Your stated plan targets linear $O(N)$ time, but your AST has nested loops (depth ${metrics.maxLoopDepth}, ${metrics.estimatedComplexity}).`,
        lineNumber: (metrics.loopLines.find(l => l.depth >= 2) || {}).line || 1
      });
    }

    // Plan says recursion / DFS / backtracking, but no recursive call detected
    if (
      (plan.includes('recursion') || plan.includes('recursive') || plan.includes('dfs') || plan.includes('backtrack')) &&
      !metrics.recursionDetected
    ) {
      mismatches.push({
        type: 'RECURSION_INTENT_MISMATCH',
        severity: 'medium',
        message: 'Your plan mentions recursion/DFS, but no self-recursive function call was found in the AST.',
        lineNumber: 1
      });
    }

    // Plan mentions Stack / Queue / Heap, but none detected
    if (
      (plan.includes('stack') || plan.includes('queue') || plan.includes('heap') || plan.includes('priority_queue')) &&
      !metrics.dataStructuresDetected.some(ds => /stack|queue|deque|heap/i.test(ds))
    ) {
      mismatches.push({
        type: 'DATA_STRUCTURE_MISMATCH',
        severity: 'medium',
        message: 'Your stated plan mentions a Stack/Queue/Heap, but none is declared in your code yet.',
        lineNumber: 1
      });
    }

    // Plan mentions HashMap/Set, but none detected
    if (
      (plan.includes('hashmap') || plan.includes('hash map') || plan.includes('unordered_map') || plan.includes('hashset')) &&
      !metrics.dataStructuresDetected.some(ds => /map|set/i.test(ds))
    ) {
      mismatches.push({
        type: 'DATA_STRUCTURE_MISMATCH',
        severity: 'medium',
        message: 'Your stated plan mentions a hash-based lookup structure, but none is declared in your code yet.',
        lineNumber: 1
      });
    }

    // Plan mentions pointers in C++
    if (
      normLang === 'CPP' &&
      (plan.includes('pointer') || plan.includes('linked list') || plan.includes('tree node')) &&
      metrics.pointerOrRefOps === 0
    ) {
      mismatches.push({
        type: 'POINTER_INTENT_MISMATCH',
        severity: 'low',
        message: 'Your C++ plan mentions pointers/nodes, but no pointer dereference or pointer declarator was detected.',
        lineNumber: 1
      });
    }

    return mismatches;
  }
}

module.exports = new IIAAstEngine();
