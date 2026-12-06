/**
 * Visualizer Engine
 * Bridges backend POST /api/aura/visualizer with deterministic client-side algorithms
 * for Person 1 (Ada)'s Graphical Learning UI.
 */

import { apiUrl } from '../../../utils/realtimeConfig';

// --------------------------------------------------------------------------
// 1. BACKEND INTEGRATION
// --------------------------------------------------------------------------
export async function fetchBackendVisualTree(query, inputData = null, target = null) {
  try {
    const res = await fetch(apiUrl('/api/aura/visualizer'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, inputData, target })
    });

    if (!res.ok) {
      throw new Error(`Backend visualizer error (HTTP ${res.status})`);
    }

    const data = await res.json();
    return {
      ...data,
      source: 'backend'
    };
  } catch (err) {
    console.warn('[VisualizerEngine] Backend fetch failed, falling back to client-side:', err.message);
    return null;
  }
}

// --------------------------------------------------------------------------
// 2. SORTING VISUALIZERS (Bubble, Merge, Quick)
// --------------------------------------------------------------------------
export function generateBubbleSortSteps(initialArray) {
  const arr = [...initialArray];
  const n = arr.length;
  const steps = [];

  steps.push({
    stepIndex: 0,
    description: `Initial unsorted array of ${n} elements.`,
    array: [...arr],
    comparedIndices: [],
    swappedIndices: [],
    sortedIndices: []
  });

  const sorted = [];

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - i - 1; j++) {
      steps.push({
        stepIndex: steps.length,
        description: `Comparing elements at index ${j} (${arr[j]}) and ${j + 1} (${arr[j + 1]}).`,
        array: [...arr],
        comparedIndices: [j, j + 1],
        swappedIndices: [],
        sortedIndices: [...sorted]
      });

      if (arr[j] > arr[j + 1]) {
        const temp = arr[j];
        arr[j] = arr[j + 1];
        arr[j + 1] = temp;

        steps.push({
          stepIndex: steps.length,
          description: `${arr[j + 1]} > ${arr[j]}: Swapped indices ${j} and ${j + 1}.`,
          array: [...arr],
          comparedIndices: [j, j + 1],
          swappedIndices: [j, j + 1],
          sortedIndices: [...sorted]
        });
      }
    }
    sorted.push(n - i - 1);
  }
  sorted.push(0);

  steps.push({
    stepIndex: steps.length,
    description: 'Bubble Sort complete! All elements in non-decreasing order.',
    array: [...arr],
    comparedIndices: [],
    swappedIndices: [],
    sortedIndices: Array.from({ length: n }, (_, i) => i)
  });

  return {
    algorithm: 'Bubble Sort',
    category: 'sorting',
    source: 'client',
    steps
  };
}

export function generateQuickSortSteps(initialArray) {
  const arr = [...initialArray];
  const steps = [];

  steps.push({
    stepIndex: 0,
    description: `Initial array ready for Quick Sort partitioning.`,
    array: [...arr],
    pivotIndex: null,
    range: [0, arr.length - 1],
    comparedIndices: [],
    sortedIndices: []
  });

  const sortedSet = new Set();

  function quickSort(low, high) {
    if (low >= high) {
      if (low === high) sortedSet.add(low);
      return;
    }

    const pivotVal = arr[high];
    let i = low;

    steps.push({
      stepIndex: steps.length,
      description: `Partition range [${low}..${high}]. Selected pivot ${pivotVal} at index ${high}.`,
      array: [...arr],
      pivotIndex: high,
      range: [low, high],
      comparedIndices: [],
      sortedIndices: Array.from(sortedSet)
    });

    for (let j = low; j < high; j++) {
      steps.push({
        stepIndex: steps.length,
        description: `Compare arr[${j}] (${arr[j]}) with pivot (${pivotVal}).`,
        array: [...arr],
        pivotIndex: high,
        range: [low, high],
        comparedIndices: [j, high],
        sortedIndices: Array.from(sortedSet)
      });

      if (arr[j] < pivotVal) {
        if (i !== j) {
          const temp = arr[i];
          arr[i] = arr[j];
          arr[j] = temp;
          steps.push({
            stepIndex: steps.length,
            description: `arr[${j}] < pivot: Swapped arr[${i}] and arr[${j}].`,
            array: [...arr],
            pivotIndex: high,
            range: [low, high],
            comparedIndices: [i, j],
            sortedIndices: Array.from(sortedSet)
          });
        }
        i++;
      }
    }

    // Place pivot in correct position
    const temp = arr[i];
    arr[i] = arr[high];
    arr[high] = temp;
    sortedSet.add(i);

    steps.push({
      stepIndex: steps.length,
      description: `Placed pivot ${pivotVal} at its final sorted position index ${i}.`,
      array: [...arr],
      pivotIndex: i,
      range: [low, high],
      comparedIndices: [],
      sortedIndices: Array.from(sortedSet)
    });

    quickSort(low, i - 1);
    quickSort(i + 1, high);
  }

  quickSort(0, arr.length - 1);

  steps.push({
    stepIndex: steps.length,
    description: 'Quick Sort complete! Array fully partitioned and sorted.',
    array: [...arr],
    pivotIndex: null,
    range: [0, arr.length - 1],
    comparedIndices: [],
    sortedIndices: Array.from({ length: arr.length }, (_, i) => i)
  });

  return {
    algorithm: 'Quick Sort',
    category: 'sorting',
    source: 'client',
    steps
  };
}

// --------------------------------------------------------------------------
// 3. BINARY SEARCH TREE (BST)
// --------------------------------------------------------------------------
export function generateBstSteps(keys = [50, 30, 70, 20, 40, 60, 80], action = 'insert', targetValue = 45) {
  let root = null;
  const steps = [];

  class BSTNode {
    constructor(val) {
      this.val = val;
      this.left = null;
      this.right = null;
      this.id = `node_${val}`;
    }
  }

  function insert(node, val, path = []) {
    if (!node) {
      return new BSTNode(val);
    }
    path.push(node.val);
    if (val < node.val) {
      node.left = insert(node.left, val, path);
    } else if (val > node.val) {
      node.right = insert(node.right, val, path);
    }
    return node;
  }

  // Build initial tree
  for (const k of keys) {
    root = insert(root, k);
  }

  function getLayout(node, x = 300, y = 50, dx = 120, dy = 65) {
    if (!node) return { nodes: [], edges: [] };
    const current = { id: node.id, val: node.val, x, y };
    const leftRes = node.left ? getLayout(node.left, x - dx, y + dy, dx * 0.55, dy) : { nodes: [], edges: [] };
    const rightRes = node.right ? getLayout(node.right, x + dx, y + dy, dx * 0.55, dy) : { nodes: [], edges: [] };

    const edges = [];
    if (node.left) {
      edges.push({ from: node.id, to: node.left.id, fromX: x, fromY: y, toX: x - dx, toY: y + dy });
    }
    if (node.right) {
      edges.push({ from: node.id, to: node.right.id, fromX: x, fromY: y, toX: x + dx, toY: y + dy });
    }

    return {
      nodes: [current, ...leftRes.nodes, ...rightRes.nodes],
      edges: [...edges, ...leftRes.edges, ...rightRes.edges]
    };
  }

  const initialLayout = getLayout(root);

  steps.push({
    stepIndex: 0,
    description: `Binary Search Tree initialized with ${keys.length} keys. Ready to ${action} ${targetValue}.`,
    tree: initialLayout,
    activeNodeId: null,
    path: [],
    found: false
  });

  if (action === 'insert') {
    let curr = root;
    const pathNodes = [];

    while (curr) {
      pathNodes.push(curr.id);
      steps.push({
        stepIndex: steps.length,
        description: `Comparing target ${targetValue} with current node ${curr.val}: ${targetValue} ${targetValue < curr.val ? '<' : '>'} ${curr.val}, go ${targetValue < curr.val ? 'Left' : 'Right'}.`,
        tree: initialLayout,
        activeNodeId: curr.id,
        path: [...pathNodes],
        found: false
      });

      if (targetValue < curr.val) {
        if (!curr.left) {
          curr.left = new BSTNode(targetValue);
          const updatedLayout = getLayout(root);
          steps.push({
            stepIndex: steps.length,
            description: `Inserted new leaf node with value ${targetValue} as left child of ${curr.val}.`,
            tree: updatedLayout,
            activeNodeId: `node_${targetValue}`,
            path: [...pathNodes, `node_${targetValue}`],
            found: true
          });
          break;
        }
        curr = curr.left;
      } else if (targetValue > curr.val) {
        if (!curr.right) {
          curr.right = new BSTNode(targetValue);
          const updatedLayout = getLayout(root);
          steps.push({
            stepIndex: steps.length,
            description: `Inserted new leaf node with value ${targetValue} as right child of ${curr.val}.`,
            tree: updatedLayout,
            activeNodeId: `node_${targetValue}`,
            path: [...pathNodes, `node_${targetValue}`],
            found: true
          });
          break;
        }
        curr = curr.right;
      } else {
        steps.push({
          stepIndex: steps.length,
          description: `Key ${targetValue} already exists in BST (no duplicate insert).`,
          tree: initialLayout,
          activeNodeId: curr.id,
          path: [...pathNodes],
          found: true
        });
        break;
      }
    }
  } else if (action === 'search') {
    let curr = root;
    const pathNodes = [];
    let found = false;

    while (curr) {
      pathNodes.push(curr.id);
      if (curr.val === targetValue) {
        found = true;
        steps.push({
          stepIndex: steps.length,
          description: `Found target ${targetValue} at node ${curr.id}! Search successful.`,
          tree: initialLayout,
          activeNodeId: curr.id,
          path: [...pathNodes],
          found: true
        });
        break;
      }

      steps.push({
        stepIndex: steps.length,
        description: `Inspecting node ${curr.val}: ${targetValue} ${targetValue < curr.val ? '<' : '>'} ${curr.val}, branching ${targetValue < curr.val ? 'left' : 'right'}.`,
        tree: initialLayout,
        activeNodeId: curr.id,
        path: [...pathNodes],
        found: false
      });

      curr = targetValue < curr.val ? curr.left : curr.right;
    }

    if (!found) {
      steps.push({
        stepIndex: steps.length,
        description: `Target ${targetValue} was not found in the BST (reached null pointer).`,
        tree: initialLayout,
        activeNodeId: null,
        path: [...pathNodes],
        found: false
      });
    }
  }

  return {
    algorithm: `BST ${action === 'insert' ? 'Insertion' : 'Search'}`,
    category: 'bst',
    source: 'client',
    steps
  };
}

// --------------------------------------------------------------------------
// 4. DIJKSTRA SHORTEST PATH
// --------------------------------------------------------------------------
export function generateDijkstraSteps(startNode = 'A') {
  const nodes = [
    { id: 'A', label: 'A', x: 80, y: 150 },
    { id: 'B', label: 'B', x: 220, y: 60 },
    { id: 'C', label: 'C', x: 220, y: 240 },
    { id: 'D', label: 'D', x: 380, y: 60 },
    { id: 'E', label: 'E', x: 380, y: 240 },
    { id: 'F', label: 'F', x: 500, y: 150 }
  ];

  const edges = [
    { from: 'A', to: 'B', weight: 4 },
    { from: 'A', to: 'C', weight: 2 },
    { from: 'B', to: 'C', weight: 1 },
    { from: 'B', to: 'D', weight: 5 },
    { from: 'C', to: 'D', weight: 8 },
    { from: 'C', to: 'E', weight: 10 },
    { from: 'D', to: 'E', weight: 2 },
    { from: 'D', to: 'F', weight: 6 },
    { from: 'E', to: 'F', weight: 3 }
  ];

  const graph = {};
  nodes.forEach((n) => (graph[n.id] = []));
  edges.forEach((e) => {
    graph[e.from].push({ to: e.to, weight: e.weight });
    graph[e.to].push({ to: e.from, weight: e.weight });
  });

  const distances = {};
  const previous = {};
  nodes.forEach((n) => {
    distances[n.id] = Infinity;
    previous[n.id] = null;
  });
  distances[startNode] = 0;

  const visited = new Set();
  const unvisited = new Set(nodes.map((n) => n.id));
  const steps = [];

  steps.push({
    stepIndex: 0,
    description: `Initialize distances: dist[${startNode}]=0, all other nodes=∞.`,
    activeNode: startNode,
    visitedNodes: [],
    distances: { ...distances },
    activeEdges: []
  });

  while (unvisited.size > 0) {
    let curr = null;
    let minDist = Infinity;

    for (const u of unvisited) {
      if (distances[u] < minDist) {
        minDist = distances[u];
        curr = u;
      }
    }

    if (!curr || distances[curr] === Infinity) break;

    unvisited.delete(curr);
    visited.add(curr);

    steps.push({
      stepIndex: steps.length,
      description: `Selected unvisited vertex ${curr} with minimum distance dist[${curr}]=${distances[curr]}.`,
      activeNode: curr,
      visitedNodes: Array.from(visited),
      distances: { ...distances },
      activeEdges: []
    });

    for (const edge of graph[curr]) {
      const neighbor = edge.to;
      if (!visited.has(neighbor)) {
        const alt = distances[curr] + edge.weight;
        const edgeId = `${curr}-${neighbor}`;

        if (alt < distances[neighbor]) {
          distances[neighbor] = alt;
          previous[neighbor] = curr;

          steps.push({
            stepIndex: steps.length,
            description: `Relax edge (${curr} ➔ ${neighbor}, wt=${edge.weight}): dist[${neighbor}] updated to ${alt}.`,
            activeNode: curr,
            visitedNodes: Array.from(visited),
            distances: { ...distances },
            activeEdges: [edgeId]
          });
        }
      }
    }
  }

  steps.push({
    stepIndex: steps.length,
    description: `Dijkstra complete! Shortest paths from source ${startNode} resolved for all reachable vertices.`,
    activeNode: null,
    visitedNodes: Array.from(visited),
    distances: { ...distances },
    activeEdges: []
  });

  return {
    algorithm: "Dijkstra's Shortest Path",
    category: 'dijkstra',
    source: 'client',
    nodes,
    edges,
    steps
  };
}

// --------------------------------------------------------------------------
// 5. DYNAMIC PROGRAMMING TABLES (0/1 Knapsack, Grid Paths)
// --------------------------------------------------------------------------
export function generateKnapsackDpSteps(
  items = [
    { name: 'Item 1', weight: 2, value: 3 },
    { name: 'Item 2', weight: 3, value: 4 },
    { name: 'Item 3', weight: 4, value: 5 },
    { name: 'Item 4', weight: 5, value: 8 }
  ],
  capacity = 5
) {
  const n = items.length;
  const dp = Array.from({ length: n + 1 }, () => Array(capacity + 1).fill(0));
  const steps = [];

  steps.push({
    stepIndex: 0,
    description: `Initialize (${n + 1} × ${capacity + 1}) DP table with zeros for capacity ${capacity}.`,
    dp: dp.map((row) => [...row]),
    activeCell: null,
    dependentCells: [],
    currentItem: null
  });

  for (let i = 1; i <= n; i++) {
    const item = items[i - 1];
    for (let w = 1; w <= capacity; w++) {
      const excludeVal = dp[i - 1][w];
      const dependents = [[i - 1, w]];

      if (item.weight <= w) {
        const includeVal = dp[i - 1][w - item.weight] + item.value;
        dependents.push([i - 1, w - item.weight]);
        dp[i][w] = Math.max(excludeVal, includeVal);

        steps.push({
          stepIndex: steps.length,
          description: `Cell [${i}, ${w}] (${item.name}, wt=${item.weight}, val=${item.value}): max(exclude=${excludeVal}, include=${includeVal}) = ${dp[i][w]}.`,
          dp: dp.map((row) => [...row]),
          activeCell: [i, w],
          dependentCells: dependents,
          currentItem: item
        });
      } else {
        dp[i][w] = excludeVal;
        steps.push({
          stepIndex: steps.length,
          description: `Cell [${i}, ${w}]: ${item.name} weight (${item.weight}) > current capacity ${w}. Carry forward ${excludeVal}.`,
          dp: dp.map((row) => [...row]),
          activeCell: [i, w],
          dependentCells: dependents,
          currentItem: item
        });
      }
    }
  }

  steps.push({
    stepIndex: steps.length,
    description: `Knapsack DP complete! Optimal maximum value is ${dp[n][capacity]} at dp[${n}][${capacity}].`,
    dp: dp.map((row) => [...row]),
    activeCell: [n, capacity],
    dependentCells: [],
    currentItem: null
  });

  return {
    algorithm: '0/1 Knapsack DP Table',
    category: 'dp',
    source: 'client',
    items,
    capacity,
    steps
  };
}

export function generateGridUniquePathsSteps(rows = 3, cols = 4) {
  const dp = Array.from({ length: rows }, () => Array(cols).fill(0));
  const steps = [];

  // Base case: first col and first row are 1
  for (let r = 0; r < rows; r++) dp[r][0] = 1;
  for (let c = 0; c < cols; c++) dp[0][c] = 1;

  steps.push({
    stepIndex: 0,
    description: `Initialize ${rows} × ${cols} grid. First row and first column set to 1 (only one path).`,
    dp: dp.map((row) => [...row]),
    activeCell: [0, 0],
    dependentCells: []
  });

  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const fromTop = dp[r - 1][c];
      const fromLeft = dp[r][c - 1];
      dp[r][c] = fromTop + fromLeft;

      steps.push({
        stepIndex: steps.length,
        description: `dp[${r}][${c}] = dp[${r - 1}][${c}] (from top: ${fromTop}) + dp[${r}][${c - 1}] (from left: ${fromLeft}) = ${dp[r][c]}.`,
        dp: dp.map((row) => [...row]),
        activeCell: [r, c],
        dependentCells: [[r - 1, c], [r, c - 1]]
      });
    }
  }

  steps.push({
    stepIndex: steps.length,
    description: `Grid paths evaluated! Total unique paths to bottom-right cell is ${dp[rows - 1][cols - 1]}.`,
    dp: dp.map((row) => [...row]),
    activeCell: [rows - 1, cols - 1],
    dependentCells: []
  });

  return {
    algorithm: 'Grid Unique Paths DP',
    category: 'dp',
    source: 'client',
    rows,
    cols,
    steps
  };
}

// --------------------------------------------------------------------------
// 6. RECURSION CALL TREE (Fibonacci)
// --------------------------------------------------------------------------
export function generateFibonacciTreeSteps(n = 4) {
  let callId = 1;
  const nodes = [];
  const edges = [];
  const steps = [];

  function buildTree(val, depth = 0, x = 300, y = 50, dx = 140) {
    const id = `call_${callId++}`;
    const node = { id, val, depth, x, y, status: 'pending', result: null };
    nodes.push(node);

    if (val <= 1) {
      node.result = val;
      return node;
    }

    const leftChild = buildTree(val - 1, depth + 1, x - dx, y + 70, dx * 0.52);
    const rightChild = buildTree(val - 2, depth + 1, x + dx, y + 70, dx * 0.52);

    edges.push({ from: id, to: leftChild.id });
    edges.push({ from: id, to: rightChild.id });

    node.result = leftChild.result + rightChild.result;
    return node;
  }

  buildTree(n);

  // Simulate recursive execution order
  steps.push({
    stepIndex: 0,
    description: `Call tree constructed for fib(${n}). Root call dispatched onto call stack.`,
    activeCallId: 'call_1',
    completedCallIds: [],
    stack: [`fib(${n})`]
  });

  const completed = new Set();
  const stack = [];

  function traverseCalls(nodeId) {
    const node = nodes.find((nd) => nd.id === nodeId);
    if (!node) return;

    stack.push(`fib(${node.val})`);
    steps.push({
      stepIndex: steps.length,
      description: `Push frame fib(${node.val}) onto call stack. Depth = ${node.depth}.`,
      activeCallId: node.id,
      completedCallIds: Array.from(completed),
      stack: [...stack]
    });

    const childEdges = edges.filter((e) => e.from === nodeId);
    for (const e of childEdges) {
      traverseCalls(e.to);
    }

    completed.add(node.id);
    stack.pop();

    steps.push({
      stepIndex: steps.length,
      description: `Frame fib(${node.val}) evaluated: returns ${node.result}. Popped from stack.`,
      activeCallId: node.id,
      completedCallIds: Array.from(completed),
      stack: [...stack]
    });
  }

  traverseCalls('call_1');

  steps.push({
    stepIndex: steps.length,
    description: `Recursion complete! fib(${n}) resolved to ${nodes[0].result}.`,
    activeCallId: null,
    completedCallIds: Array.from(completed),
    stack: []
  });

  return {
    algorithm: `Fibonacci Recursion Tree: Fib(${n})`,
    category: 'recursion',
    source: 'client',
    nodes,
    edges,
    steps
  };
}
