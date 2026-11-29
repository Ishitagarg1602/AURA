const aiService = require('./aiService');

class GraphicalEngine {
  /**
   * Translates an algorithm query into a deterministic step-by-step visual state tree
   * ({ algorithm, type, nodes, edges, steps }) for Person 1's visualizer.
   */
  async generateVisualTree({ query = '', inputData = null, target = null }) {
    const q = String(query || '').toLowerCase().trim();

    if (q.includes('binary search')) {
      return this._buildBinarySearch(inputData, target);
    }
    if (q.includes('bfs') || q.includes('breadth')) {
      return this._buildGraphTraversal('BFS', inputData);
    }
    if (q.includes('dfs') || q.includes('depth')) {
      return this._buildGraphTraversal('DFS', inputData);
    }
    if (q.includes('two pointer') || q.includes('2 pointer')) {
      return this._buildTwoPointers(inputData, target);
    }
    if (q.includes('hash') || q.includes('two sum')) {
      return this._buildHashMapTwoSum(inputData, target);
    }
    if (q.includes('sort') || q.includes('merge')) {
      return this._buildMergeSort(inputData);
    }

    // Attempt AI-generated deterministic JSON state tree if API key is present
    const aiResult = await this._tryAiVisualTree(query);
    if (aiResult) return aiResult;

    // Default deterministic fallback (Binary Search)
    return this._buildBinarySearch(inputData, target, query || 'Algorithm Trace');
  }

  _buildBinarySearch(inputData, target, customTitle = 'Binary Search') {
    const arr = Array.isArray(inputData) && inputData.length > 0 ? inputData : [2, 5, 8, 12, 16, 23, 38, 56];
    const tgt = typeof target === 'number' ? target : 23;

    const nodes = arr.map((val, idx) => ({
      id: `n${idx}`,
      index: idx,
      label: String(val),
      value: val,
      state: 'default'
    }));

    const edges = arr.slice(0, -1).map((_, idx) => ({
      id: `e${idx}`,
      from: `n${idx}`,
      to: `n${idx + 1}`,
      state: 'default'
    }));

    const steps = [];
    let left = 0;
    let right = arr.length - 1;
    let stepIndex = 0;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const found = arr[mid] === tgt;

      steps.push({
        stepIndex: stepIndex++,
        description: found
          ? `Found target ${tgt} at index ${mid} (arr[${mid}] == ${tgt}).`
          : arr[mid] < tgt
            ? `arr[${mid}] = ${arr[mid]} < ${tgt}; move left pointer to ${mid + 1}.`
            : `arr[${mid}] = ${arr[mid]} > ${tgt}; move right pointer to ${mid - 1}.`,
        activeNodes: [`n${mid}`],
        rangeNodes: arr.slice(left, right + 1).map((_, i) => `n${left + i}`),
        pointers: { left, mid, right, target: tgt },
        found
      });

      if (found) break;
      if (arr[mid] < tgt) left = mid + 1;
      else right = mid - 1;
    }

    return {
      success: true,
      deterministic: true,
      algorithm: customTitle,
      type: 'array_pointer',
      nodes,
      edges,
      steps
    };
  }

  _buildGraphTraversal(mode = 'BFS', inputData) {
    const nodes = [
      { id: 'A', label: 'A', state: 'default' },
      { id: 'B', label: 'B', state: 'default' },
      { id: 'C', label: 'C', state: 'default' },
      { id: 'D', label: 'D', state: 'default' },
      { id: 'E', label: 'E', state: 'default' },
      { id: 'F', label: 'F', state: 'default' }
    ];
    const adj = {
      A: ['B', 'C'],
      B: ['D', 'E'],
      C: ['F'],
      D: [],
      E: ['F'],
      F: []
    };
    const edges = [
      { id: 'e_ab', from: 'A', to: 'B', state: 'default' },
      { id: 'e_ac', from: 'A', to: 'C', state: 'default' },
      { id: 'e_bd', from: 'B', to: 'D', state: 'default' },
      { id: 'e_be', from: 'B', to: 'E', state: 'default' },
      { id: 'e_cf', from: 'C', to: 'F', state: 'default' },
      { id: 'e_ef', from: 'E', to: 'F', state: 'default' }
    ];

    const visited = new Set();
    const steps = [];
    let stepIndex = 0;

    if (mode === 'BFS') {
      const queue = ['A'];
      visited.add('A');
      while (queue.length > 0) {
        const curr = queue.shift();
        const neighbors = adj[curr] || [];
        for (const nxt of neighbors) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
        steps.push({
          stepIndex: stepIndex++,
          description: `Dequeue ${curr}; visited={${Array.from(visited).join(', ')}}, queue=[${queue.join(', ')}]`,
          activeNodes: [curr],
          visitedNodes: Array.from(visited),
          frontier: [...queue]
        });
      }
    } else {
      const dfs = (u) => {
        visited.add(u);
        steps.push({
          stepIndex: stepIndex++,
          description: `Visit node ${u}; visited={${Array.from(visited).join(', ')}}`,
          activeNodes: [u],
          visitedNodes: Array.from(visited),
          frontier: adj[u] || []
        });
        for (const v of (adj[u] || [])) {
          if (!visited.has(v)) dfs(v);
        }
      };
      dfs('A');
    }

    return {
      success: true,
      deterministic: true,
      algorithm: mode === 'BFS' ? 'Breadth-First Search (BFS)' : 'Depth-First Search (DFS)',
      type: 'graph',
      nodes,
      edges,
      steps
    };
  }

  _buildTwoPointers(inputData, target) {
    const arr = Array.isArray(inputData) && inputData.length > 0 ? inputData : [1, 3, 4, 6, 8, 11];
    const tgt = typeof target === 'number' ? target : 10;

    const nodes = arr.map((val, idx) => ({ id: `n${idx}`, index: idx, label: String(val), value: val, state: 'default' }));
    const edges = arr.slice(0, -1).map((_, idx) => ({ id: `e${idx}`, from: `n${idx}`, to: `n${idx + 1}`, state: 'default' }));

    const steps = [];
    let l = 0;
    let r = arr.length - 1;
    let stepIndex = 0;

    while (l < r) {
      const sum = arr[l] + arr[r];
      const found = sum === tgt;
      steps.push({
        stepIndex: stepIndex++,
        description: found
          ? `Found pair (${arr[l]}, ${arr[r]}) summing to ${tgt} at indices [${l}, ${r}].`
          : sum < tgt
            ? `${arr[l]} + ${arr[r]} = ${sum} < ${tgt}; increment left pointer.`
            : `${arr[l]} + ${arr[r]} = ${sum} > ${tgt}; decrement right pointer.`,
        activeNodes: [`n${l}`, `n${r}`],
        pointers: { left: l, right: r, sum, target: tgt },
        found
      });
      if (found) break;
      if (sum < tgt) l++;
      else r--;
    }

    return {
      success: true,
      deterministic: true,
      algorithm: 'Two Pointers Pair Sum',
      type: 'array_pointer',
      nodes,
      edges,
      steps
    };
  }

  _buildHashMapTwoSum(inputData, target) {
    const arr = Array.isArray(inputData) && inputData.length > 0 ? inputData : [2, 7, 11, 15];
    const tgt = typeof target === 'number' ? target : 9;

    const nodes = arr.map((val, idx) => ({ id: `n${idx}`, index: idx, label: String(val), value: val, state: 'default' }));
    const edges = [];
    const seen = new Map();
    const steps = [];

    for (let i = 0; i < arr.length; i++) {
      const comp = tgt - arr[i];
      if (seen.has(comp)) {
        const j = seen.get(comp);
        edges.push({ id: `match_${j}_${i}`, from: `n${j}`, to: `n${i}`, state: 'traversed' });
        steps.push({
          stepIndex: i,
          description: `At index ${i} (${arr[i]}), complement ${comp} found in HashMap at index ${j}!`,
          activeNodes: [`n${j}`, `n${i}`],
          hashMapSnapshot: Object.fromEntries(seen),
          found: true
        });
        break;
      }
      seen.set(arr[i], i);
      steps.push({
        stepIndex: i,
        description: `At index ${i} (${arr[i]}), complement ${comp} not in HashMap. Insert ${arr[i]} -> ${i}.`,
        activeNodes: [`n${i}`],
        hashMapSnapshot: Object.fromEntries(seen),
        found: false
      });
    }

    return {
      success: true,
      deterministic: true,
      algorithm: 'HashMap Two Sum',
      type: 'array_pointer',
      nodes,
      edges,
      steps
    };
  }

  _buildMergeSort(inputData) {
    const arr = Array.isArray(inputData) && inputData.length > 0 ? [...inputData] : [38, 27, 43, 3, 9, 82, 10];
    const nodes = arr.map((v, i) => ({ id: `n${i}`, index: i, label: String(v), value: v, state: 'default' }));
    const edges = [];
    const steps = [];
    let stepIndex = 0;

    const mergeSort = (left, right) => {
      if (left >= right) return;
      const mid = Math.floor((left + right) / 2);
      steps.push({
        stepIndex: stepIndex++,
        description: `Divide range [${left}..${right}] at mid=${mid}`,
        activeNodes: arr.slice(left, right + 1).map((_, idx) => `n${left + idx}`),
        arraySnapshot: [...arr]
      });
      mergeSort(left, mid);
      mergeSort(mid + 1, right);

      const merged = [];
      let i = left;
      let j = mid + 1;
      while (i <= mid && j <= right) {
        if (arr[i] <= arr[j]) merged.push(arr[i++]);
        else merged.push(arr[j++]);
      }
      while (i <= mid) merged.push(arr[i++]);
      while (j <= right) merged.push(arr[j++]);
      for (let k = 0; k < merged.length; k++) {
        arr[left + k] = merged[k];
      }

      steps.push({
        stepIndex: stepIndex++,
        description: `Merged range [${left}..${right}] -> [${merged.join(', ')}]`,
        activeNodes: merged.map((_, idx) => `n${left + idx}`),
        arraySnapshot: [...arr]
      });
    };

    mergeSort(0, arr.length - 1);

    return {
      success: true,
      deterministic: true,
      algorithm: 'Merge Sort',
      type: 'tree',
      nodes,
      edges,
      steps
    };
  }

  async _tryAiVisualTree(query) {
    const key = aiService.getGroqKey();
    if (!key) return null;

    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.1,
          max_tokens: 700,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'Output ONLY valid JSON with keys: algorithm (string), type ("graph"|"tree"|"array_pointer"), nodes (array of {id, label, state}), edges (array of {id, from, to, state}), steps (array of {stepIndex, description, activeNodes}). Keep under 6 nodes and 5 steps.'
            },
            {
              role: 'user',
              content: `Generate a deterministic step-by-step visual state tree for: ${query}`
            }
          ]
        })
      });

      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.steps)) {
        return {
          success: true,
          deterministic: false,
          algorithm: parsed.algorithm || query,
          type: parsed.type || 'graph',
          nodes: parsed.nodes,
          edges: Array.isArray(parsed.edges) ? parsed.edges : [],
          steps: parsed.steps
        };
      }
    } catch {
      return null;
    }
    return null;
  }
}

module.exports = new GraphicalEngine();
