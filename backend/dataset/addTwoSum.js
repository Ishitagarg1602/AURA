const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'problems.json');
let problems = JSON.parse(fs.readFileSync(file, 'utf-8'));

if (!problems.some(p => p.slug === 'two-sum')) {
  const twoSum = {
    id: 'prob_arr_001',
    title: 'Two Sum',
    slug: 'two-sum',
    difficulty: 'EASY',
    category: 'Arrays',
    description: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.',
    inputFormat: 'First line contains integer N. Second line contains N space-separated integers. Third line contains target.',
    outputFormat: 'Two space-separated integers representing 0-based indices.',
    constraints: '2 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9',
    sampleTestCases: [
      { testCaseIndex: 1, input: '4\n2 7 11 15\n9', expectedOutput: '0 1' }
    ],
    secretTestCases: [
      { testCaseIndex: 1, input: '4\n2 7 11 15\n9', expectedOutput: '0 1' },
      { testCaseIndex: 2, input: '3\n3 2 4\n6', expectedOutput: '1 2' }
    ]
  };
  problems.unshift(twoSum);
  fs.writeFileSync(file, JSON.stringify(problems, null, 2), 'utf-8');
  console.log('[Dataset] Added two-sum problem successfully!');
} else {
  console.log('[Dataset] two-sum already exists.');
}
